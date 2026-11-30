import { Routes } from '@angular/router';
import { publicRoutes } from './routes/public.routes';
import { privateRoutes } from './routes/private.routes';
import { adminRoutes } from './routes/admin.routes';
import { legacyRoutes } from './routes/legacy.routes';

export const routes: Routes = [
  ...publicRoutes,
  ...privateRoutes,
  ...adminRoutes,
  ...legacyRoutes,
  { path: '**', title: 'Página no encontrada | By Jers', loadComponent: () => import('./pages/public/not-found/not-found').then((m) => m.NotFound) },
];
