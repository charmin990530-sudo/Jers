import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { signal } from '@angular/core';
import { ApiService } from '../services/api.service';
import { sessionGuard, adminGuard } from './access.guard';

describe('Acceso a páginas privadas', () => {
  const state = { url: '/pedidos' } as RouterStateSnapshot;
  let api: { estaLogueado: ReturnType<typeof signal<boolean>>; esAdmin: ReturnType<typeof signal<boolean>>; getMe: jasmine.Spy };
  beforeEach(() => {
    api = { estaLogueado: signal(false), esAdmin: signal(false), getMe: jasmine.createSpy().and.resolveTo({ ok: false }) };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: ApiService, useValue: api }] });
  });
  it('restaura la sesión antes de permitir una recarga privada', async () => {
    api.getMe.and.callFake(async () => { api.estaLogueado.set(true); });
    expect(await TestBed.runInInjectionContext(() => sessionGuard({} as ActivatedRouteSnapshot, state))).toBeTrue();
  });
  it('redirige al visitante y conserva el destino', async () => {
    const result = await TestBed.runInInjectionContext(() => sessionGuard({} as ActivatedRouteSnapshot, state));
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/login?redirect=%2Fpedidos');
  });
  it('impide que un cliente entre en administración', async () => {
    api.estaLogueado.set(true);
    const result = await TestBed.runInInjectionContext(() => adminGuard({} as ActivatedRouteSnapshot, state));
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/tienda');
  });
  it('permite al administrador', async () => {
    api.estaLogueado.set(true); api.esAdmin.set(true);
    expect(await TestBed.runInInjectionContext(() => adminGuard({} as ActivatedRouteSnapshot, state))).toBeTrue();
  });
});
