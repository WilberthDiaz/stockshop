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
      phone: null,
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
      new UnauthorizedException('Teléfono, correo o contraseña incorrectos'),
    );
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('al entrar guarda lastLoginAt, registra LOGIN y no devuelve el hash', async () => {
    const result = await service.login('maria@taller.com', 'secreta123');

    expect(result).toEqual({
      token: 'tok',
      maxAgeMs: 8 * 60 * 60 * 1000,
      user: {
        id: 2,
        name: 'María',
        email: 'maria@taller.com',
        phone: null,
        role: 'ADMIN',
      },
    });
    expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 2 }, { expiresIn: '8h' });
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

  it('sin "@" busca por teléfono, sin espacios ni guiones', async () => {
    await service.login('923 555-0192', 'secreta123').catch(() => {});
    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { phone: '9235550192' } }),
    );
  });

  it('un texto que no es correo ni teléfono responde el mismo 401 sin consultar', async () => {
    await expect(service.login('hola', 'secreta123')).rejects.toThrow(
      new UnauthorizedException('Teléfono, correo o contraseña incorrectos'),
    );
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('un cliente recibe una sesión de 30 días', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...maria,
      email: null,
      phone: '9235550192',
      role: 'CUSTOMER',
    });
    const result = await service.login('9235550192', 'secreta123');
    expect(result.maxAgeMs).toBe(720 * 60 * 60 * 1000);
    expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 2 }, { expiresIn: '720h' });
  });
});
