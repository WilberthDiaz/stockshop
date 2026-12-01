import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

function ctx(role: string) {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user: { id: 1, role } }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const reflector = { getAllAndOverride: jest.fn() };
  const guard = new RolesGuard(reflector as unknown as Reflector);

  it('pasa si la ruta no pide rol', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    expect(guard.canActivate(ctx('ADMIN'))).toBe(true);
  });

  it('403 para ADMIN en una ruta solo de SUPERADMIN', () => {
    reflector.getAllAndOverride.mockReturnValue(['SUPERADMIN']);
    expect(() => guard.canActivate(ctx('ADMIN'))).toThrow(
      new ForbiddenException('No tienes permiso para esto'),
    );
  });

  it('deja pasar a SUPERADMIN en una ruta de ADMIN o SUPERADMIN', () => {
    reflector.getAllAndOverride.mockReturnValue(['ADMIN', 'SUPERADMIN']);
    expect(guard.canActivate(ctx('SUPERADMIN'))).toBe(true);
  });
});
