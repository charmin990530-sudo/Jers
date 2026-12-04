import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ApiService } from '../../../core/services/api.service';
import { AdminUsuarios } from './usuarios';

describe('Gestión de usuarios desde el dashboard', () => {
  let component: AdminUsuarios;
  let api: jasmine.SpyObj<ApiService>;
  const user = { _id: 'u1', nombre: 'Cliente', email: 'cliente@example.com', role: 'user' as const, activo: true, createdAt: '' };
  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getUsers', 'updateUserRole', 'deleteUser', 'toggleUserActive'], { usuario: signal({ id: 'admin' }) });
    api.getUsers.and.resolveTo({ ok: true, msg: '', data: { users: [user], total: 1, page: 1, pages: 1 } });
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
    component = TestBed.runInInjectionContext(() => new AdminUsuarios());
  });
  it('no cambia permisos hasta confirmar explícitamente', async () => {
    component.preparar(user, 'admin');
    expect(api.updateUserRole).not.toHaveBeenCalled();
    api.updateUserRole.and.resolveTo({ ok: true, msg: '', data: {} });
    await component.confirmar();
    expect(api.updateUserRole).toHaveBeenCalledOnceWith('u1', 'admin');
    expect(component.pendiente()).toBeNull();
  });
  it('impide eliminar o degradar la cuenta con la que se opera', async () => {
    component.preparar({ ...user, _id: 'admin' }, 'eliminar');
    await component.confirmar();
    expect(api.deleteUser).not.toHaveBeenCalled();
  });
  it('conserva el mensaje de error y la confirmación si el servidor rechaza el cambio', async () => {
    api.deleteUser.and.resolveTo({ ok: false, msg: 'Debe existir al menos un administrador', data: {} });
    component.preparar(user, 'eliminar'); await component.confirmar();
    expect(component.error()).toContain('administrador');
    expect(component.pendiente()).not.toBeNull();
  });
  it('restaura una cuenta fijando activo=true, sin alternar a ciegas', async () => {
    api.toggleUserActive.and.resolveTo({ ok: true, msg: '', data: {} });
    component.preparar({ ...user, activo: false }, 'activar'); await component.confirmar();
    expect(api.toggleUserActive).toHaveBeenCalledOnceWith('u1', true);
  });
});
