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
    api = jasmine.createSpyObj('ApiService', ['forgotPassword', 'resetPassword', 'getMe', 'login', 'register', 'solicitarSms', 'confirmarSms']);
    api.getMe.and.resolveTo({ ok: true, msg: '', data: {} });
  });

  it('muestra el campo del código solo después de solicitar el SMS con consentimiento', async () => {
    api.solicitarSms.and.resolveTo({ ok: true, msg: 'Código solicitado', data: { reto: 'reto-de-prueba' } });
    const auth = crear('registro');
    auth.telefonoSms = '+573000000000';
    await auth.enviarCodigoSms();
    expect(api.solicitarSms).not.toHaveBeenCalled();
    auth.aceptaAccesoAlternativo = true;
    await auth.enviarCodigoSms();
    expect(api.solicitarSms).toHaveBeenCalledWith('+573000000000', true);
    expect(auth.retoSms()).toBe('reto-de-prueba');
  });

  it('muestra la cuota agotada sin pedir un código que no se envió', async () => {
    api.solicitarSms.and.resolveTo({ ok: false, msg: 'El SMS gratuito de hoy ya se solicitó.', data: {} });
    const auth = crear('login');
    auth.telefonoSms = '+573000000000';
    auth.aceptaAccesoAlternativo = true;
    await auth.enviarCodigoSms();
    expect(auth.retoSms()).toBeNull();
    expect(auth.error()).toContain('hoy');
  });

  for (const enviado of [true, false]) {
    it(`muestra el estado real del correo al terminar el registro (enviado: ${enviado})`, async () => {
      api.register.and.resolveTo({ ok: true, msg: '', data: {} });
      api.login.and.resolveTo({ ok: true, msg: '', data: { user: { emailVerificado: false, enlaceVerificacionEnviado: enviado } } });
      const auth = crear('registro');
      Object.assign(auth, { nombre: 'Cliente', apellido: 'Prueba', email: 'cliente@example.test', password: 'ClaveSegura123', aceptoTerminos: true, aceptoPrivacidad: true });
      await auth.enviar();
      expect(auth.exito()).toBeTrue();
      expect(auth.aviso()).toContain(enviado ? 'Confirmar mi correo' : 'pendiente de envío');
    });
  }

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
    auth.password = 'NuevaClave2026';
    auth.confirmarPassword = 'NuevaClave2026';

    await auth.enviar();

    expect(api.resetPassword).toHaveBeenCalledWith({
      token: 'abc123',
      password: 'NuevaClave2026',
      confirmPassword: 'NuevaClave2026',
    });
    expect(auth.error()).toBeNull();
  });

  it('avisa cuando las dos contraseñas no coinciden', async () => {
    const auth = crear('reset-password', { token: 'abc123' });
    auth.password = 'NuevaClave2026';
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
    auth.password = 'NuevaClave2026';
    auth.confirmarPassword = 'NuevaClave2026';

    await auth.enviar();

    expect(auth.error()).toContain('expirado');
    expect(auth.aviso()).toBeNull();
  });
});
