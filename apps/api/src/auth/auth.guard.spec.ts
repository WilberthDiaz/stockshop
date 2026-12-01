import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthGuard } from './auth.guard';

// Un ExecutionContext falso con la petición que trae esas cookies
function ctx(cookies: Record<string, string>) {
  const req: Record<string, unknown> = { cookies };
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('AuthGuard', () => {
  const jwt = { verifyAsync: jest.fn() };
  const prisma = { user: { findUnique: jest.fn() } };
  const maria = {
    id: 2,
    name: 'María',
    email: 'maria@taller.com',
    role: 'ADMIN',
    isActive: true,
  };
  const guard = new AuthGuard(
    jwt as unknown as JwtService,
    prisma as unknown as PrismaService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('401 sin cookie', async () => {
    await expect(guard.canActivate(ctx({}))).rejects.toThrow(
      new UnauthorizedException('Inicia sesión para continuar'),
    );
  });

  it('401 con token inválido o vencido', async () => {
    jwt.verifyAsync.mockRejectedValue(new Error('jwt expired'));
    await expect(guard.canActivate(ctx({ session: 'x' }))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('401 si el usuario fue desactivado aunque el token siga vigente', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: 2 });
    prisma.user.findUnique.mockResolvedValue({ ...maria, isActive: false });
    await expect(guard.canActivate(ctx({ session: 'ok' }))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('pone req.user con el rol de la base, no del token', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: 2, role: 'ADMIN' });
    prisma.user.findUnique.mockResolvedValue({ ...maria, role: 'SUPERADMIN' });
    const c = ctx({ session: 'ok' });

    await expect(guard.canActivate(c)).resolves.toBe(true);
    expect(c.switchToHttp().getRequest().user).toEqual({
      id: 2,
      name: 'María',
      email: 'maria@taller.com',
      role: 'SUPERADMIN',
    });
  });
});
