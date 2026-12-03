import { describe, expect, it } from '@jest/globals';
import { schemas } from '../src/middleware/validation.js';

const account = { nombre: 'Cliente', apellido: 'Prueba', email: 'qa@example.test', aceptoTerminos: true, aceptoPrivacidad: true };
describe('Contraseñas nuevas y acceso de cuentas existentes', () => {
  it.each(['12345678901234', '🔒'.repeat(8)])('rechaza menos de 15 caracteres reales en registro, cambio y recuperación', password => {
    expect(schemas.register.safeParse({ ...account, password }).success).toBe(false);
    expect(schemas.changePassword.safeParse({ currentPassword: 'anterior', newPassword: password }).success).toBe(false);
    expect(schemas.resetPassword.safeParse({ token: 'a'.repeat(64), password, confirmPassword: password }).success).toBe(false);
  });
  it.each(['Una frase larga y única', 'a'.repeat(15), 'a'.repeat(72), '🔒'.repeat(15)])('acepta frases y Unicode sin truncar', password => {
    expect(schemas.register.safeParse({ ...account, password }).success).toBe(true);
  });
  it('rechaza más de 72 bytes, incluso con Unicode', () => {
    for (const password of ['a'.repeat(73), '🔒'.repeat(19)]) expect(schemas.register.safeParse({ ...account, password }).success).toBe(false);
  });
  it('permite introducir contraseñas antiguas en login y al solicitar reenvío', () => {
    const credentials = { email: account.email, password: 'anterior8' };
    expect(schemas.login.safeParse(credentials).success).toBe(true);
    expect(schemas.resendVerification.safeParse(credentials).success).toBe(true);
  });
});
