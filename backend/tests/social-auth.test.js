import { beforeEach, afterEach, expect, it, jest } from '@jest/globals';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { User } from '../src/models/index.js';
import SmsChallenge from '../src/models/SmsChallenge.js';

const verificarFirebase = jest.fn();
jest.unstable_mockModule('../src/services/firebaseAdmin.js', () => ({ verifyFirebaseIdToken: verificarFirebase }));
const { default: auth } = await import('../src/routes/auth.js');
const { errorHandler } = await import('../src/middleware/errorHandler.js');
const app = express();
app.use(express.json(), cookieParser());
app.use('/api/auth', auth);
app.use(errorHandler);

const consentimiento = { aceptoTerminos: true, aceptoPrivacidad: true };
const telefono = '+573000000000';
const solicitar = () => request(app).post('/api/auth/sms/request').send({ telefono, ...consentimiento });
let transporte;
let codigo;
beforeEach(() => {
  transporte = jest.spyOn(globalThis, 'fetch').mockImplementation(async (destino, opciones) => {
    expect(destino).toBe('https://textbelt.com/text');
    expect(opciones.body.get('key')).toBe('textbelt');
    expect(opciones.body.get('phone')).toBe(telefono);
    codigo = opciones.body.get('message').match(/\b\d{6}\b/)[0];
    return Response.json({ success: true, textId: 'prueba' });
  });
});
afterEach(() => jest.restoreAllMocks());

it('reserva un solo envío para toda la tienda y abre una sesión con el código recibido', async () => {
  await User.create({ nombre: 'Otra', apellido: 'Persona', email: 'contacto@example.test', telefono, ...consentimiento });
  const respuestas = await Promise.all([solicitar(), solicitar()]);
  expect(respuestas.map(r => r.status).sort()).toEqual([202, 429]);
  expect(transporte).toHaveBeenCalledTimes(1);
  const { reto } = respuestas.find(r => r.status === 202).body;
  const datos = { telefono, reto, codigo, ...consentimiento };
  const agente = request.agent(app);
  const acceso = await agente.post('/api/auth/sms/verify').send(datos).expect(200);
  expect(acceso.body.user.email).toBeUndefined();
  expect((await agente.get('/api/auth/me')).body.user.id).toBe(acceso.body.user.id);
  await request(app).post('/api/auth/sms/verify').send(datos).expect(400);
  expect(await User.countDocuments({ telefonoAcceso: telefono })).toBe(1);
});

it('permite reintentar si el proveedor rechazó el SMS y limita las comprobaciones del código', async () => {
  transporte.mockResolvedValueOnce(Response.json({ success: false }));
  await solicitar().expect(503);
  const { body: { reto } } = await solicitar().expect(202);
  const incorrecto = codigo === '111111' ? '222222' : '111111';
  for (let i = 0; i < 5; i++) await request(app).post('/api/auth/sms/verify').send({ telefono, reto, codigo: incorrecto, ...consentimiento }).expect(400);
  await request(app).post('/api/auth/sms/verify').send({ telefono, reto, codigo, ...consentimiento }).expect(400);
  expect(await User.countDocuments()).toBe(0);
});

it('un código vencido no crea una cuenta', async () => {
  const { body: { reto } } = await solicitar().expect(202);
  await SmsChallenge.updateOne({ reto }, { $set: { vence: new Date(0) } });
  await request(app).post('/api/auth/sms/verify').send({ telefono, reto, codigo, ...consentimiento }).expect(400);
});

it('crea una cuenta Google de un solo nombre con la identidad confirmada por Firebase', async () => {
  verificarFirebase.mockResolvedValue({ uid: 'google-demo', name: 'Cliente', email: 'google@example.test', email_verified: true, firebase: { sign_in_provider: 'google.com' } });
  const agente = request.agent(app);
  const credenciales = { idToken: 'fixture-de-prueba-de-google', ...consentimiento };
  const alta = await agente.post('/api/auth/firebase').send(credenciales).expect(200);
  expect(alta.body.user.emailVerificado).toBe(true);
  const ingreso = await agente.post('/api/auth/firebase').send(credenciales).expect(200);
  expect(ingreso.body.user.id).toBe(alta.body.user.id);
  await agente.get('/api/auth/me').expect(200);
});

it('vincula una cuenta local existente cuando Google confirma el mismo correo', async () => {
  const local = await User.create({
    nombre: 'Cuenta', apellido: 'Local', email: 'google-vinculo@example.test',
    emailVerificado: false, password: 'ClaveLocal123!', ...consentimiento,
  });
  verificarFirebase.mockResolvedValue({
    uid: 'google-vinculo', name: 'Cuenta Local', email: 'google-vinculo@example.test',
    email_verified: true, firebase: { sign_in_provider: 'google.com' },
  });
  const acceso = await request(app).post('/api/auth/firebase')
    .send({ idToken: 'fixture-de-prueba-de-google', ...consentimiento }).expect(200);
  expect(acceso.body.user.id).toBe(local.id);
  expect(acceso.body.user.emailVerificado).toBe(true);

  const vinculada = await User.findById(local.id).select('+password');
  expect(vinculada.firebaseUid).toBe('google-vinculo');
  expect(vinculada.password).toBeFalsy();
  expect(vinculada.tokenVersion).toBe(local.tokenVersion + 1);
  // La contraseña que existía sin correo verificado deja de servir.
  await request(app).post('/api/auth/login')
    .send({ email: local.email, password: 'ClaveLocal123!' }).expect(401);
});
