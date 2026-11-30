import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ApiService } from '../services/api.service';

// The API remains responsible for authorization on every protected endpoint.
export const sessionGuard: CanActivateFn = async (_route, state) => {
  const api = inject(ApiService);
  const router = inject(Router);
  if (!api.estaLogueado()) await api.getMe();
  return api.estaLogueado() || router.createUrlTree(['/login'], { queryParams: { redirect: state.url } });
};

export const adminGuard: CanActivateFn = async (_route, state) => {
  const api = inject(ApiService);
  const router = inject(Router);
  if (!api.estaLogueado()) await api.getMe();
  if (!api.estaLogueado()) return router.createUrlTree(['/login'], { queryParams: { redirect: state.url } });
  return api.esAdmin() || router.createUrlTree(['/tienda']);
};
