import { Routes } from '@angular/router';
import { adminGuard } from '../core/guards/access.guard';

export const adminRoutes: Routes = [
  { path: 'admin', canActivate: [adminGuard], title: 'Administración | By Jers', loadComponent: () => import('../pages/admin/admin').then((m) => m.Admin) },
];
