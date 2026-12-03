import { beforeEach, afterEach, expect, it, jest } from '@jest/globals';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { User } from '../src/models/index.js';

const config = await import('../src/config/env.js');
jest.unstable_mockModule('../src/config/env.js', () => ({
  ...config, EMAIL_ENABLED: true, EMAIL_FROM: 'By Jers <sender@example.test>',
  FRONTEND_URL: 'https://tienda.example.test', RESEND_API_KEY: 'test-only',
}));
const { default: authRoutes } = await import('../src/routes/auth.js');
const { errorHandler } = await import('../src/middleware/errorHandler.js');
const cliente = { nombre: 'Cliente', apellido: 'Prueba', email: 'cliente@example.test', password: 'PruebaSegura2026!', aceptoTerminos: true, aceptoPrivacidad: true };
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
  const sesion = await agente.post('/api/auth/login').send(cliente).expect(403);
  expect(sesion.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  expect((await User.findOne({ email: cliente.email })).emailVerificado).toBe(false);
  expect((await User.findOne({ email: cliente.email })).verificacionEnviadaEn).toBeTruthy();
  expect(sesion.headers['set-cookie']).toBeUndefined();
  await agente.get('/api/auth/me').expect(401);

  const confirmar = () => request(app).get('/api/auth/verify-email').query({ token: enlace.searchParams.get('token') });
  const responses = await Promise.all([confirmar(), confirmar()]);
  expect(responses.map(r => r.status).sort()).toEqual([200, 400]);
  expect(proveedor).toHaveBeenCalledTimes(2);
  expect(JSON.parse(proveedor.mock.calls[1][1].body).subject).toContain('Bienvenido');
  await iniciarSesion(agente);
  const perfil = await agente.get('/api/auth/me').expect(200);
  expect(perfil.body.user.emailVerificado).toBe(true);
  await agente.post('/api/auth/resend-verification').send({ email: cliente.email, password: cliente.password }).expect(200);
  expect(proveedor).toHaveBeenCalledTimes(2);
});

it('conserva la cuenta si falla el envío y permite reenviar sin abrir sesión', async () => {
  proveedor.mockResolvedValueOnce(new Response(null, { status: 403 }));
  await crearCuenta();
  const agente = request.agent(app);
  const sesion = await agente.post('/api/auth/login').send(cliente).expect(403);
  expect(sesion.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  expect((await User.findOne({ email: cliente.email })).verificacionEnviadaEn).toBeFalsy();
  await request(app).post('/api/auth/resend-verification').expect(401);
  await agente.post('/api/auth/resend-verification').send({ email: cliente.email, password: cliente.password }).expect(200);
  expect(JSON.parse(proveedor.mock.calls[1][1].body).to).toBe(cliente.email);
  await agente.post('/api/auth/resend-verification').send({ email: cliente.email, password: cliente.password }).expect(429);
  await agente.get('/api/auth/me').expect(401);
  expect((await User.findOne({ email: cliente.email })).verificacionEnviadaEn).toBeTruthy();
});

it('explica el fallo de reenvío al titular y da una salida si el enlace es inválido', async () => {
  proveedor.mockResolvedValue(new Response(null, { status: 503 }));
  await crearCuenta();
  const agente = request.agent(app);
  const reenvio = await agente.post('/api/auth/resend-verification').send({ email: cliente.email, password: cliente.password }).expect(503);
  expect(reenvio.body.error.code).toBe('EMAIL_UNAVAILABLE');
  const enlace = await agente.get('/api/auth/verify-email').expect(400);
  expect(enlace.body.error.message).toContain('inicio de sesión');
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
  const login = await agente.post('/api/auth/login').send(cliente).expect(403);
  expect(JSON.stringify(login.body)).not.toContain(user.emailVerificationToken);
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
  await agente.post('/api/auth/resend-verification').send({ email: cliente.email, password: cliente.password }).expect(200);
  await request(app).get('/api/auth/verify-email').query({ token: viejo }).expect(400);
  await request(app).get('/api/auth/verify-email?token[$ne]=x').expect(400);
  await request(app).get('/api/auth/verify-email').query({ token: tokenDe(1) }).expect(200);
});

it('bloquea cookies antiguas de cuentas sin confirmar y no permite reenviar con clave equivocada', async () => {
  await crearCuenta();
  const user = await User.findOne({ email: cliente.email });
  const token = jwt.sign({ id: user._id, ver: user.tokenVersion }, config.JWT_SECRET, { expiresIn: '1h' });
  const blocked = await request(app).get('/api/auth/me').set('Cookie', `${config.JWT_COOKIE_NAME}=${token}`).expect(403);
  expect(blocked.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  const before = proveedor.mock.calls.length;
  for (const email of [cliente.email, 'ausente@example.test']) {
    const r = await request(app).post('/api/auth/resend-verification').send({ email, password: 'Incorrecta123' }).expect(401);
    expect(r.body.error.code).toBe('INVALID_CREDENTIALS');
  }
  expect(proveedor.mock.calls).toHaveLength(before);
});

it('restablecer la contraseña no evita la verificación ni emite cookie', async () => {
  await crearCuenta();
  const token = crypto.randomBytes(32).toString('hex');
  await User.updateOne({ email: cliente.email }, { $set: { resetPasswordToken: crypto.createHash('sha256').update(token).digest('hex'), resetPasswordExpires: new Date(Date.now() + 60000) } });
  const password = 'Nueva clave ficticia 2026';
  const r = await request(app).post('/api/auth/reset-password').send({ token, password, confirmPassword: password }).expect(200);
  expect(r.body.verificationRequired).toBe(true);
  expect(r.headers['set-cookie']).toBeUndefined();
  await request(app).post('/api/auth/login').send({ email: cliente.email, password }).expect(403);
});

it('el correo incluye imagen absoluta, enlace de ayuda y texto alternativo sin HTML inyectado', async () => {
  await request(app).post('/api/auth/register').send({ ...cliente, nombre: '<img src=x onerror=alert(1)>' }).expect(201);
  const mail = JSON.parse(proveedor.mock.calls[0][1].body);
  expect(mail.html).toContain('https://tienda.example.test/img/email/maquillaje-byjers.jpg');
  expect(mail.html).toContain('https://tienda.example.test/contacto');
  expect(mail.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  expect(mail.html).not.toContain('<img src=x');
  expect(mail.html).toContain('alt="Look de maquillaje');
  expect(mail.text).toContain('24 horas');
  expect(mail.html).not.toMatch(/<script|<form|<iframe/i);
});

it('el reenvío usa las credenciales indicadas aunque exista otra sesión abierta', async () => {
  await crearCuenta();
  await User.updateOne({ email: cliente.email }, { $set: { verificacionSolicitadaEn: new Date(0) } });
  const other = await User.create({ ...cliente, email: 'otra@example.test', emailVerificado: true });
  const token = jwt.sign({ id: other._id, ver: other.tokenVersion }, config.JWT_SECRET, { expiresIn: '1h' });
  await request(app).post('/api/auth/resend-verification').set('Cookie', `${config.JWT_COOKIE_NAME}=${token}`).send({ email: cliente.email, password: cliente.password }).expect(200);
  expect(JSON.parse(proveedor.mock.calls.at(-1)[1].body).to).toBe(cliente.email);
  expect(proveedor.mock.calls).toHaveLength(2);
});
