import { Role } from '../generated/prisma/client';

// Lo que la API sabe del usuario que hace la petición (y lo que devuelve /auth/me).
// Nunca incluye passwordHash.
export interface SessionUser {
  id: number;
  name: string;
  // Puede faltar uno de los dos: los clientes suelen entrar solo con teléfono
  email: string | null;
  phone: string | null;
  role: Role;
}

export const sessionUserSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
} as const;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// Para DTOs: @Transform(toNormalizedEmail) limpia el correo ANTES de validarlo,
// así " Maria@Taller.com " pasa @IsEmail y llega como "maria@taller.com".
export const toNormalizedEmail = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? normalizeEmail(value) : value;

// "923 555-0192", "(923) 555 01 92" o "+52 923 555 0192" → "9235550192".
// Lo que no quede en 10 dígitos no es un teléfono válido → null.
export function normalizePhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('52')) digits = digits.slice(2);
  return digits.length === 10 ? digits : null;
}

// El cliente revisa su servicio de vez en cuando: no debe volver a escribir
// su contraseña cada día. El personal, como hasta ahora, 8 horas.
export function sessionHours(role: Role): number {
  return role === 'CUSTOMER' ? 720 : 8;
}
