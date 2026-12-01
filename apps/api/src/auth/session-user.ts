import { Role } from '../generated/prisma/client';

// Lo que la API sabe del usuario que hace la petición (y lo que devuelve /auth/me).
// Nunca incluye passwordHash.
export interface SessionUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export const sessionUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
} as const;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// Para DTOs: @Transform(toNormalizedEmail) limpia el correo ANTES de validarlo,
// así " Maria@Taller.com " pasa @IsEmail y llega como "maria@taller.com".
export const toNormalizedEmail = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? normalizeEmail(value) : value;
