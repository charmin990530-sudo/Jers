import { Routes } from '@angular/router';

export const publicRoutes: Routes = [
  { path: '', pathMatch: 'full', title: 'Bienvenida al universo By Jers', loadComponent: () => import('../pages/public/bienvenida/bienvenida').then((m) => m.Bienvenida) },
  { path: 'tienda', title: 'By Jers | Belleza y cuidado capilar', loadComponent: () => import('../pages/public/home/home').then((m) => m.Home) },
  { path: 'estudio', title: 'Estudio de maquillaje | By Jers', loadComponent: () => import('../pages/public/estudio/estudio').then(m => m.Estudio) },
  { path: 'catalogo/:slug', title: 'Catálogo | By Jers', loadComponent: () => import('../pages/public/catalogo/catalogo').then((m) => m.Catalogo) },
  { path: 'producto/:id', title: 'Producto | By Jers', loadComponent: () => import('../pages/public/producto/producto').then((m) => m.Producto) },
  { path: 'carrito', title: 'Carrito | By Jers', loadComponent: () => import('../pages/public/carrito/carrito').then((m) => m.Carrito) },
  { path: 'login', title: 'Ingresar | By Jers', data: { modo: 'login' }, loadComponent: () => import('../pages/public/auth/auth').then((m) => m.Auth) },
  { path: 'looks', title: 'Lookbook | By Jers', loadComponent: () => import('../pages/public/looks/looks').then((m) => m.Looks) },
  { path: 'contacto', title: 'Contacto | By Jers', loadComponent: () => import('../pages/public/contacto/contacto').then(m => m.Contacto) },
  { path: 'privacidad', title: 'Privacidad y cookies | By Jers', loadComponent: () => import('../pages/public/privacidad/privacidad').then(m => m.Privacidad) },
  { path: 'terminos', title: 'Términos y condiciones | By Jers', loadComponent: () => import('../pages/public/terminos/terminos').then(m => m.Terminos) },
  { path: 'reembolsos', title: 'Política de reembolsos | By Jers', loadComponent: () => import('../pages/public/reembolsos/reembolsos').then(m => m.Reembolsos) },
  { path: 'register', title: 'Crear cuenta | By Jers', data: { modo: 'registro' }, loadComponent: () => import('../pages/public/auth/auth').then((m) => m.Auth) },
  { path: 'recuperar', title: 'Recuperar acceso | By Jers', data: { modo: 'recuperar' }, loadComponent: () => import('../pages/public/auth/auth').then((m) => m.Auth) },
  { path: 'reset-password', title: 'Nueva contraseña | By Jers', data: { modo: 'reset-password' }, loadComponent: () => import('../pages/public/auth/auth').then((m) => m.Auth) },
  { path: 'verificar-correo', title: 'Verificar correo | By Jers', loadComponent: () => import('../pages/public/verificar-correo/verificar-correo').then((m) => m.VerificarCorreo) },
];
