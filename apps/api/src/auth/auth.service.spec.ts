import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import { hashPassword } from './password';

describe('AuthService', () => {
  let service: AuthService;
  let maria: Record<string, unknown>;
  let hashDeOtra: string;
  const prisma: {
    user: { findUnique: jest.Mock; update: jest.Mock };
    $transaction: jest.Mock;
  } = {
    user: { findUnique: jest.fn(), update: jest.fn() },
    // La transacción ejecuta la función con el mismo cliente falso
    $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(prisma)),
  };
  const audit = { record: jest.fn() };
  const jwt = { signAsync: jest.fn() };

  beforeAll(async () => {
    maria = {
      id: 2,
      name: 'María',
      email: 'maria@taller.com',
      role: 'ADMIN',
      isActive: true,
      passwordHash: await hashPassword('secreta123'),
    };
    hashDeOtra = await hashPassword('otra-contraseña');
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.user.findUnique.mockResolvedValue(maria);
    jwt.signAsync.mockResolvedValue('tok');
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: audit },
        { provide: JwtService, useValue: jwt },
      ],
    }).compile();
    service = module.get(AuthService);
  });

  it('busca el correo sin espacios y en minúsculas', async () => {
    await service.login('  Maria@Taller.com ', 'secreta123').catch(() => {});
    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: 'maria@taller.com' } }),
    );
  });

  it.each([
    ['no existe', () => null],
    ['tiene otra contraseña', () => ({ ...maria, passwordHash: hashDeOtra })],
    ['está desactivado', () => ({ ...maria, isActive: false })],
  ])('responde 401 genérico si el usuario %s', async (_caso, user) => {
    prisma.user.findUnique.mockResolvedValue(user());
    await expect(
      service.login('maria@taller.com', 'secreta123'),
    ).rejects.toThrow(
      new UnauthorizedException('Correo o contraseña incorrectos'),
    );
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('al entrar guarda lastLoginAt, registra LOGIN y no devuelve el hash', async () => {
    const result = await service.login('maria@taller.com', 'secreta123');

    expect(result).toEqual({
      token: 'tok',
      user: { id: 2, name: 'María', email: 'maria@taller.com', role: 'ADMIN' },
    });
    expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 2 });
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { lastLoginAt: expect.any(Date) } }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        userId: 2,
        action: 'LOGIN',
        entityType: 'user',
        entityId: 2,
      }),
    );
  });
});
