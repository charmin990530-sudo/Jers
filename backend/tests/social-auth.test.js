import { expect, it, jest } from '@jest/globals';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { User } from '../src/models/index.js';

const verificarFirebase = jest.fn();
jest.unstable_mockModule('../src/services/firebaseAdmin.js', () => ({ verifyFirebaseIdToken: verificarFirebase }));
const { default: auth } = await import('../src/routes/auth.js');
const { errorHandler } = await import('../src/middleware/errorHandler.js');
const app = express();
app.use(express.json(), cookieParser());
app.use('/api/auth', auth);
app.use(errorHandler);

const consentimiento = { aceptoTerminos: true, aceptoPrivacidad: true };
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
    emailVerificado: false, password: 'ClaveLocalSegura123!', ...consentimiento,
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
    .send({ email: local.email, password: 'ClaveLocalSegura123!' }).expect(401);
});

it('rechaza acceso por teléfono y conserva la contraseña ausente sin error 500', async () => {
  verificarFirebase.mockResolvedValue({ uid: 'phone-demo', phone_number: '+573000000000', firebase: { sign_in_provider: 'phone' } });
  await request(app).post('/api/auth/firebase').send({ idToken: 'fixture-de-prueba-de-phone', ...consentimiento }).expect(403);
  for (const path of ['/sms/request', '/sms/verify']) {
    await request(app).post('/api/auth' + path).send({}).expect(401);
  }
  verificarFirebase.mockResolvedValue({ uid: 'google-only', email: 'google-only@example.test', email_verified: true, firebase: { sign_in_provider: 'google.com' } });
  const agente = request.agent(app);
  await agente.post('/api/auth/firebase').send({ idToken: 'fixture-de-prueba-de-google', ...consentimiento }).expect(200);
  await agente.patch('/api/auth/password').send({ currentPassword: 'PruebaSegura123!', newPassword: 'NuevaClaveSegura123!', confirmPassword: 'NuevaClaveSegura123!' }).expect(400);
});
