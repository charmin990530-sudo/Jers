import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { User, Product, Category, Brand } from '../src/models/index.js';
import adminRoutes from '../src/routes/admin.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { JWT_SECRET, JWT_COOKIE_NAME } from '../src/config/env.js';

const app = express();
app.use(express.json(), cookieParser());
app.use('/api/admin', adminRoutes);
app.use(errorHandler);

it('refleja altas confirmadas en otra instancia sin esperar una caché local', async () => {
  const admin = await User.create({ emailVerificado: true, nombre: 'TEST_Admin', apellido: 'Prueba', email: 'admin@example.test', role: 'admin' });
  const cookie = `${JWT_COOKIE_NAME}=${jwt.sign({ id: admin.id, ver: admin.tokenVersion }, JWT_SECRET)}`;
  const read = () => request(app).get('/api/admin/dashboard').set('Cookie', cookie).expect(200);
  const before = (await read()).body.stats;
  const category = await Category.create({ nombre: 'labios' });
  const brand = await Brand.create({ nombre: 'TEST_Marca' });
  await Product.create({ nombre: 'TEST_Producto', descripcion: 'Producto de prueba aislada', precio: 1000, stock: 1,
    categoria: category.id, marca: brand.id, imagenes: [{ url: '/img/placeholder.svg' }] });
  await User.create({ emailVerificado: true, nombre: 'TEST_Cliente', apellido: 'Prueba', email: 'cliente@example.test' });
  const after = (await read()).body.stats;
  expect(after.totalProducts).toBe(before.totalProducts + 1);
  expect(after.totalUsers).toBe(before.totalUsers + 1);
});
