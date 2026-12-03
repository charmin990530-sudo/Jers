import { describe, it, expect, beforeEach } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import cookieParser from 'cookie-parser';
import { User } from '../src/models/index.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { JWT_SECRET, JWT_COOKIE_NAME } from '../src/config/env.js';
import { routes } from '../src/routes/index.js';
import { notFound, errorHandler } from '../src/middleware/errorHandler.js';

const createTestApp = () => {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/auth', routes.auth);
  app.use(notFound);
  app.use(errorHandler);
  return app;
};

describe('Auth API', () => {
  let app;
  const testUser = {
    nombre: 'Test',
    apellido: 'User',
    email: 'test@example.com',
    password: 'PasswordFicticia123!',
    telefono: '3001234567',
    aceptoTerminos: true,
    aceptoPrivacidad: true
  };

  beforeEach(async () => {
    app = createTestApp();
    await User.deleteMany({});
  });

  describe('POST /api/auth/register', () => {
    // El contrato del registro cambió con B-02: ya no devuelve `user`, ya no manda
    // cookie y ya no dice si el correo existía. Ver register-enumeracion.test.js
    // para por qué las tres cosas hacen falta.
    it('debe registrar un usuario nuevo exitosamente', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send(testUser)
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.message).toContain('iniciar sesión');
      // Ni datos del usuario ni sesión: responder distinto según el caso sería la
      // forma de enumerar los correos de los clientes.
      expect(res.body.user).toBeUndefined();
      expect(res.headers['set-cookie']).toBeUndefined();

      // La cuenta existe de verdad y se puede entrar con la contraseña.
      const guardado = await User.findOne({ email: testUser.email });
      expect(guardado).not.toBeNull();
      expect(guardado.password).not.toBe(testUser.password);

      const bloqueado = await request(app).post('/api/auth/login').send({ email: testUser.email, password: testUser.password }).expect(403);
      expect(bloqueado.body.error.code).toBe('EMAIL_NOT_VERIFIED');
      expect(bloqueado.headers['set-cookie']).toBeUndefined();
      await User.updateOne({ email: testUser.email }, { $set: { emailVerificado: true } });
      const login = await request(app)
        .post('/api/auth/login')
        .send({ email: testUser.email, password: testUser.password })
        .expect(200);
      expect(login.body.user.email).toBe(testUser.email);
      expect(login.body.user.password).toBeUndefined();
      expect(login.headers['set-cookie']).toBeDefined();
    });

    it('responde IGUAL si el email ya existe, y no crea nada', async () => {
      await User.create({
        ...testUser,
        password: await bcrypt.hash(testUser.password, 12)
      });

      const res = await request(app)
        .post('/api/auth/register')
        .send(testUser)
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.message).toContain('iniciar sesión');
      expect(res.body.error).toBeUndefined();
      expect(res.body.user).toBeUndefined();
      expect(res.headers['set-cookie']).toBeUndefined();
      await expect(User.countDocuments({ email: testUser.email })).resolves.toBe(1);
    });

    it('debe fallar con datos inválidos (validación Zod)', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'invalid', password: '123' })
        .expect(400);

      expect(res.body.error).toBeDefined();
      expect(res.body.success).toBeUndefined();
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details).toBeDefined();
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      // Use register + login to create an authenticated user properly (the
      // register endpoint hashes the password but no longer logs you in, B-02)
      await request(app)
        .post('/api/auth/register')
        .send(testUser);
      await User.updateOne({ email: testUser.email }, { $set: { emailVerificado: true } });
    });

    it('debe loguear usuario con credenciales correctas', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: testUser.email, password: testUser.password })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe('Inicio de sesión exitoso');
      expect(res.body.user).toBeDefined();
      expect(res.body.user.email).toBe(testUser.email);
      expect(res.headers['set-cookie']).toBeDefined();
    });

    it('permite entrar al administrador aunque su correo no esté verificado', async () => {
      const admin = { nombre: 'Admin', apellido: 'Prueba', email: 'admin-verif@example.com', password: 'AdminFicticia2026!', aceptoTerminos: true, aceptoPrivacidad: true };
      await User.create({ ...admin, role: 'admin', emailVerificado: false });
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: admin.email, password: admin.password })
        .expect(200);
      expect(res.body.user.role).toBe('admin');
      await request(app).get('/api/auth/me').set('Cookie', res.headers['set-cookie'][0].split(';')[0]).expect(200);
    });

    it('debe fallar con contraseña incorrecta', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: testUser.email, password: 'wrongpassword' })
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(res.body.success).toBeUndefined();
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('debe fallar con email inexistente', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nonexistent@example.com', password: testUser.password })
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(res.body.success).toBeUndefined();
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    });
  });

  describe('GET /api/auth/me', () => {
    let authCookie;

    beforeEach(async () => {
      const hashedPassword = await bcrypt.hash(testUser.password, 12);
      const user = await User.create({ ...testUser, emailVerificado: true, password: hashedPassword });
      
      const token = jwt.sign({ id: user._id }, JWT_SECRET, { expiresIn: '7d' });
      authCookie = `${JWT_COOKIE_NAME}=${token}`;
    });

    it('debe retornar usuario autenticado con cookie válida', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Cookie', authCookie)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.user.email).toBe(testUser.email);
      expect(res.body.user.password).toBeUndefined();
    });

    it('debe fallar sin cookie', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(res.body.success).toBeUndefined();
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('debe fallar con token inválido', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Cookie', `${JWT_COOKIE_NAME}=invalidtoken`)
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(res.body.success).toBeUndefined();
      expect(res.body.error.code).toBe('INVALID_TOKEN');
    });
  });

  describe('POST /api/auth/logout', () => {
    it('debe limpiar la cookie', async () => {
      const res = await request(app)
        .post('/api/auth/logout')
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe('Sesión cerrada correctamente');
      const cookie = res.headers['set-cookie'][0];
      expect(cookie).toContain('Max-Age=0');
    });
  });
});