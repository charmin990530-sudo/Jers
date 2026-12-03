import { beforeEach, afterEach, expect, it, jest } from '@jest/globals';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import crypto from 'node:crypto';
import { User } from '../src/models/index.js';

const config = await import('../src/config/env.js');
jest.unstable_mockModule('../src/config/env.js', () => ({
  ...config, EMAIL_ENABLED: true, EMAIL_FROM: 'By Jers <sender@example.test>',
  FRONTEND_URL: 'https://tienda.example.test', RESEND_API_KEY: 'test-only',
}));
const { default: authRoutes } = await import('../src/routes/auth.js');
const { errorHandler } = await import('../src/middleware/errorHandler.js');
const cliente = { nombre: 'Cliente', apellido: 'Prueba', email: 'cliente@example.test', password: 'PruebaSegura123', aceptoTerminos: true, aceptoPrivacidad: true };
const app = express();
app.use(express.json(), cookieParser());
app.use('/api/auth', authRoutes);
app.use(errorHandler);

let proveedor;
beforeEach(() => {
  proveedor = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ id: 'envio-de-prueba' }));
});
afterEach(() => jest.restoreAllMocks());

const crearCuenta = () => request(app).post('/api/auth/register').send(cliente).expect(201);
const iniciarSesion = agente => agente.post('/api/auth/login').send({ email: cliente.email, password: cliente.password }).expect(200);

it('envía el botón a la dirección registrada y confirma la cuenta una sola vez aunque se abra dos veces', async () => {
  await crearCuenta();
  expect(proveedor).toHaveBeenCalledTimes(1);
  const [destino, opciones] = proveedor.mock.calls[0];
  expect(destino).toBe('https://api.resend.com/emails');
  const correo = JSON.parse(opciones.body);
  expect(correo.to).toBe(cliente.email);
  const enlace = new URL(correo.html.match(/href="([^"]+)"[^>]*>Confirmar mi correo</)[1]);
  expect(enlace.origin + enlace.pathname).toBe('https://tienda.example.test/verificar-correo');
  expect(correo.text).toContain(enlace.href);
  const agente = request.agent(app);
  const sesion = await iniciarSesion(agente);
  expect(sesion.body.user).toMatchObject({ emailVerificado: false, enlaceVerificacionEnviado: true });

  const confirmar = () => request(app).get('/api/auth/verify-email').query({ token: enlace.searchParams.get('token') });
  const responses = await Promise.all([confirmar(), confirmar()]);
  expect(responses.map(r => r.status).sort()).toEqual([200, 400]);
  expect(proveedor).toHaveBeenCalledTimes(2);
  expect(JSON.parse(proveedor.mock.calls[1][1].body).subject).toContain('Bienvenido');
  const perfil = await agente.get('/api/auth/me').expect(200);
  expect(perfil.body.user.emailVerificado).toBe(true);
  await agente.post('/api/auth/resend-verification').expect(200);
  expect(proveedor).toHaveBeenCalledTimes(2);
});

it('conserva la cuenta si el proveedor rechaza el envío y permite recuperarlo desde la sesión', async () => {
  proveedor.mockResolvedValueOnce(new Response(null, { status: 403 }));
  await crearCuenta();
  const agente = request.agent(app);
  const sesion = await iniciarSesion(agente);
  expect(sesion.body.user.enlaceVerificacionEnviado).toBe(false);
  await request(app).post('/api/auth/resend-verification').expect(401);
  await agente.post('/api/auth/resend-verification').expect(200);
  expect(JSON.parse(proveedor.mock.calls[1][1].body).to).toBe(cliente.email);
  await agente.post('/api/auth/resend-verification').expect(429);
  const perfil = await agente.get('/api/auth/me').expect(200);
  expect(perfil.body.user.enlaceVerificacionEnviado).toBe(true);
});

it('explica el fallo de reenvío al titular y da una salida si el enlace es inválido', async () => {
  proveedor.mockResolvedValue(new Response(null, { status: 503 }));
  await crearCuenta();
  const agente = request.agent(app);
  await iniciarSesion(agente);
  const reenvio = await agente.post('/api/auth/resend-verification').expect(503);
  expect(reenvio.body.error.code).toBe('EMAIL_UNAVAILABLE');
  const enlace = await agente.get('/api/auth/verify-email').expect(400);
  expect(enlace.body.error.message).toContain('Mi perfil');
});

it('guarda solo el hash del enlace, rechaza el vencido y no revela el hash en el perfil', async () => {
  await crearCuenta();
  const correo = JSON.parse(proveedor.mock.calls[0][1].body);
  const enlace = new URL(correo.html.match(/href="([^"]+)"[^>]*>Confirmar mi correo</)[1]);
  const token = enlace.searchParams.get('token');
  const user = await User.findOne({ email: cliente.email }).select('+emailVerificationToken');
  expect(token).toMatch(/^[a-f0-9]{64}$/);
  expect(user.emailVerificationToken).toBe(crypto.createHash('sha256').update(token).digest('hex'));
  const agente = request.agent(app);
  await iniciarSesion(agente);
  expect((await agente.get('/api/auth/me')).body.user.emailVerificationToken).toBeUndefined();
  await User.updateOne({ _id: user._id }, { $set: { emailVerificationExpires: new Date(0) } });
  await request(app).get('/api/auth/verify-email').query({ token }).expect(400);
  expect((await User.findById(user._id)).emailVerificado).toBe(false);
});

it('un reenvío invalida el enlace anterior y rechaza tokens con forma de objeto', async () => {
  await crearCuenta();
  const tokenDe = i => new URL(JSON.parse(proveedor.mock.calls[i][1].body).html.match(/href="([^"]+)"[^>]*>Confirmar mi correo</)[1]).searchParams.get('token');
  const viejo = tokenDe(0);
  await User.updateOne({ email: cliente.email }, { $set: { verificacionSolicitadaEn: new Date(0) } });
  const agente = request.agent(app);
  await iniciarSesion(agente);
  await agente.post('/api/auth/resend-verification').expect(200);
  await request(app).get('/api/auth/verify-email').query({ token: viejo }).expect(400);
  await request(app).get('/api/auth/verify-email?token[$ne]=x').expect(400);
  await request(app).get('/api/auth/verify-email').query({ token: tokenDe(1) }).expect(200);
});
