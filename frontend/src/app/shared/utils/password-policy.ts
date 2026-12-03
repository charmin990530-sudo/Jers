export const PASSWORD_MIN_LENGTH = 15;
export const PASSWORD_HINT = 'Mínimo 15 caracteres. Puedes usar una frase de varias palabras.';

export function passwordError(value: string): string | null {
  if ([...value].length < PASSWORD_MIN_LENGTH) return 'La contraseña debe tener al menos 15 caracteres.';
  if (new TextEncoder().encode(value).length > 72) return 'La contraseña es demasiado larga. Usa una frase más corta.';
  return null;
}
