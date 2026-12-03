import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { Auth } from './auth';
import { ApiService } from '../../../core/services/api.service';

const rutaDe = (modo: string, query: Record<string, string> = {}): ActivatedRoute => ({
  snapshot: {
    data: { modo },
    queryParamMap: convertToParamMap(query),
  },
}) as unknown as ActivatedRoute;

describe('Recuperación de contraseña', () => {
  let api: jasmine.SpyObj<ApiService>;

  const crear = (modo: string, query: Record<string, string> = {}) => {
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: api },
        { provide: ActivatedRoute, useValue: rutaDe(modo, query) },
      ],
    });
    const componente = TestBed.runInInjectionContext(() => new Auth());
    componente.ngOnInit();
    return componente;
  };

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['forgotPassword', 'resetPassword', 'getMe', 'login', 'register', 'reenviarVerificacion']);
    api.getMe.and.resolveTo({ ok: true, msg: '', data: {} });
  });

  it('registra sin abrir sesión ni ofrecer acceso a la tienda', async () => {
    api.register.and.resolveTo({ ok: true, msg: 'Revisa tu correo para confirmar la cuenta.', data: {} });
    const auth = crear('registro');
    Object.assign(auth, { nombre: 'Cliente', apellido: 'Prueba', email: 'cliente@example.test', password: 'ClaveSegura2026!', confirmarPassword: 'ClaveSegura2026!', aceptoTerminos: true, aceptoPrivacidad: true });
    await auth.enviar();
    expect(api.login).not.toHaveBeenCalled();
    expect(auth.exito()).toBeTrue();
    expect(auth.pendienteVerificacion()).toBeTrue();
    expect(auth.aviso()).toContain('confirmar');
  });

  it('ofrece reenvío sin sesión cuando el correo no está verificado', async () => {
    api.login.and.resolveTo({ ok: false, msg: 'Confirma tu correo', data: { code: 'EMAIL_NOT_VERIFIED' } });
    api.reenviarVerificacion.and.resolveTo({ ok: true, msg: 'Enlace enviado.', data: {} });
    const auth = crear('login');
    auth.email = 'cliente@example.test'; auth.password = 'ClaveSegura2026!';
    await auth.enviar();
    expect(auth.exito()).toBeFalse();
    expect(auth.pendienteVerificacion()).toBeTrue();
    await auth.reenviarConfirmacion();
    expect(api.reenviarVerificacion).toHaveBeenCalledWith({ email: auth.email, password: auth.password });
    expect(auth.aviso()).toBe('Enlace enviado.');
  });

  it('no abre sesión al restablecer una contraseña de una cuenta pendiente', async () => {
    api.resetPassword.and.resolveTo({ ok: true, msg: 'Confirma tu correo antes de iniciar sesión.', data: { verificationRequired: true } });
    const auth = crear('reset-password', { token: 'ficticio' });
    auth.password = auth.confirmarPassword = 'ClaveSegura2026!';
    await auth.enviar();
    expect(api.getMe).not.toHaveBeenCalled();
    expect(auth.pendienteVerificacion()).toBeTrue();
    expect(auth.aviso()).toContain('Confirma tu correo');
  });

  it('rechaza contraseñas cortas aunque se invoque enviar directamente', async () => {
    const auth = crear('registro');
    Object.assign(auth, { nombre: 'Cliente', apellido: 'Prueba', email: 'cliente@example.test', password: '12345678901234', confirmarPassword: '12345678901234', aceptoTerminos: true, aceptoPrivacidad: true });
    await auth.enviar();
    expect(api.register).not.toHaveBeenCalled();
    expect(auth.error()).toContain('15 caracteres');
  });

  it('pide el enlace con el correo escrito', async () => {
    api.forgotPassword.and.resolveTo({ ok: true, msg: '', data: {} });
    const auth = crear('recuperar');
    auth.email = 'cliente@ejemplo.com';

    await auth.enviar();

    expect(api.forgotPassword).toHaveBeenCalledWith('cliente@ejemplo.com');
    expect(auth.aviso()).toContain('Si ese correo tiene una cuenta');
    expect(auth.error()).toBeNull();
  });

  it('no pide el enlace con un correo que no es válido', async () => {
    const auth = crear('recuperar');
    auth.email = 'esto-no-es-un-correo';

    await auth.enviar();

    expect(api.forgotPassword).not.toHaveBeenCalled();
    expect(auth.error()).toContain('email válido');
  });

  it('rechaza un enlace sin token antes de llamar al servidor', async () => {
    const auth = crear('reset-password');

    await auth.enviar();

    expect(api.resetPassword).not.toHaveBeenCalled();
    expect(auth.error()).toContain('no es válido');
  });

  it('cambia la contraseña con el token del enlace', async () => {
    api.resetPassword.and.resolveTo({ ok: true, msg: '', data: {} });
    const auth = crear('reset-password', { token: 'abc123' });
    auth.password = 'NuevaClave2026Segura';
    auth.confirmarPassword = 'NuevaClave2026Segura';

    await auth.enviar();

    expect(api.resetPassword).toHaveBeenCalledWith({
      token: 'abc123',
      password: 'NuevaClave2026Segura',
      confirmPassword: 'NuevaClave2026Segura',
    });
    expect(auth.error()).toBeNull();
  });

  it('avisa cuando las dos contraseñas no coinciden', async () => {
    const auth = crear('reset-password', { token: 'abc123' });
    auth.password = 'NuevaClave2026Segura';
    auth.confirmarPassword = 'OtraClave2026';

    await auth.enviar();

    expect(api.resetPassword).not.toHaveBeenCalled();
    expect(auth.error()).toContain('no coinciden');
  });

  it('muestra el error del servidor cuando el token caducó', async () => {
    api.resetPassword.and.resolveTo({
      ok: false,
      msg: 'Token inválido o expirado',
      data: { code: 'INVALID_RESET_TOKEN', status: 400 },
    });
    const auth = crear('reset-password', { token: 'caducado' });
    auth.password = 'NuevaClave2026Segura';
    auth.confirmarPassword = 'NuevaClave2026Segura';

    await auth.enviar();

    expect(auth.error()).toContain('expirado');
    expect(auth.aviso()).toBeNull();
  });
});
