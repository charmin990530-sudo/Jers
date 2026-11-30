import { Routes } from '@angular/router';
import { sessionGuard } from '../core/guards/access.guard';

export const privateRoutes: Routes = [
  { path: 'checkout', canActivate: [sessionGuard], title: 'Checkout | By Jers', loadComponent: () => import('../pages/private/checkout/checkout').then((m) => m.Checkout) },
  { path: 'pedidos', canActivate: [sessionGuard], title: 'Mis pedidos | By Jers', loadComponent: () => import('../pages/private/pedidos/pedidos').then((m) => m.Pedidos) },
  { path: 'perfil', canActivate: [sessionGuard], title: 'Mi perfil | By Jers', data: { modo: 'perfil' }, loadComponent: () => import('../pages/private/cuenta/cuenta').then(m => m.Cuenta) },
  { path: 'mis-datos', canActivate: [sessionGuard], title: 'Mis datos | By Jers', loadComponent: () => import('../pages/private/cuenta/datos').then(m => m.MisDatos) },
  { path: 'direcciones', canActivate: [sessionGuard], title: 'Mis direcciones | By Jers', data: { modo: 'direcciones' }, loadComponent: () => import('../pages/private/cuenta/cuenta').then(m => m.Cuenta) },
];
