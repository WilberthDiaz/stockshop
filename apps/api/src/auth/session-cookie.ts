import { CookieOptions } from 'express';

export const SESSION_COOKIE = 'session';
export const SESSION_HOURS = 8;

// maxAgeMs: lo que dura la sesión según el rol (AuthService.issueSession)
export function sessionCookieOptions(
  maxAgeMs = SESSION_HOURS * 60 * 60 * 1000,
): CookieOptions {
  return {
    // JavaScript del navegador no puede leerla: un script malicioso no la roba
    httpOnly: true,
    // No viaja en peticiones que otro sitio dispare (protege contra CSRF)
    sameSite: 'lax',
    // En producción solo por HTTPS
    secure: process.env.NODE_ENV === 'production',
    // "/" y no "/auth": Vite reescribe /api/auth/... a /auth/..., y la cookie
    // tiene que viajar también en /api/admin/...
    path: '/',
    maxAge: maxAgeMs,
  };
}
