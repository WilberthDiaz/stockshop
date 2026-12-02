import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AuditService } from '../audit/audit.service';
import { SessionUser } from '../auth/session-user';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  const superadmin: SessionUser = {
    id: 1,
    name: 'Wilber',
    email: 'admin@elgallo.test',
    phone: null,
    role: 'SUPERADMIN',
  };
  const maria = {
    id: 2,
    name: 'María',
    email: 'maria@taller.com',
    phone: null,
    role: 'ADMIN',
    isActive: true,
  };
  const otroSuper = { ...maria, id: 3, name: 'Pedro', role: 'SUPERADMIN' };
  // María como quien hace la acción (rol ADMIN)
  const adminActor: SessionUser = {
    id: 2,
    name: 'María',
    email: 'maria@taller.com',
    phone: null,
    role: 'ADMIN',
  };
  const jose = { ...maria, id: 4, name: 'José', email: 'jose@taller.com' };
  const prisma: {
    user: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      count: jest.Mock;
    };
    $transaction: jest.Mock;
  } = {
    user: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(prisma)),
  };
  const audit = { record: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.user.create.mockImplementation(({ data }) => ({ id: 2, ...data }));
    // Igual que Prisma: los campos undefined no se tocan
    prisma.user.update.mockImplementation(({ data }) => ({
      ...maria,
      ...Object.fromEntries(
        Object.entries(data as object).filter(([, v]) => v !== undefined),
      ),
    }));
    prisma.user.count.mockResolvedValue(2);
    const module = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: audit },
      ],
    }).compile();
    service = module.get(UsersService);
  });

  it('lista sin pedir passwordHash', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    await service.findAll();
    const { select } = prisma.user.findMany.mock.calls[0][0];
    expect(select).not.toHaveProperty('passwordHash');
    expect(select).toHaveProperty('lastLoginAt', true);
  });

  it('crea con correo normalizado, contraseña con hash y rol ADMIN por defecto', async () => {
    await service.create(superadmin, {
      name: 'María',
      email: ' Maria@Taller.com ',
      password: 'secreta123',
    });

    const { data, select } = prisma.user.create.mock.calls[0][0];
    expect(data).toMatchObject({ email: 'maria@taller.com', role: 'ADMIN' });
    expect(data.passwordHash).toMatch(/^scrypt\$/);
    expect(select).not.toHaveProperty('passwordHash');
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        userId: 1,
        action: 'USER_CREATED',
        summary: 'Creó al usuario María (maria@taller.com)',
      }),
    );
  });

  it('404 si el usuario no existe', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.update(superadmin, 99, { name: 'X' })).rejects.toThrow(
      new NotFoundException('El usuario 99 no existe'),
    );
  });

  it('409 si el superusuario intenta desactivarse a sí mismo', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...superadmin, isActive: true });
    await expect(
      service.update(superadmin, superadmin.id, { isActive: false }),
    ).rejects.toThrow(
      new ConflictException('No puedes desactivarte a ti mismo'),
    );
  });

  it.each([[{ role: 'ADMIN' as const }], [{ isActive: false }]])(
    '409 si dejaría sin superusuario activo (%o)',
    async (dto) => {
      prisma.user.findUnique.mockResolvedValue(otroSuper);
      prisma.user.count.mockResolvedValue(1);
      await expect(
        service.update(superadmin, otroSuper.id, dto),
      ).rejects.toThrow(
        new ConflictException('Debe quedar al menos un superusuario activo'),
      );
    },
  );

  it('restablecer contraseña registra USER_PASSWORD_RESET sin la contraseña', async () => {
    prisma.user.findUnique.mockResolvedValue(maria);
    await service.update(superadmin, maria.id, { password: 'nueva12345' });

    const entry = audit.record.mock.calls[0][1];
    expect(entry).toMatchObject({
      action: 'USER_PASSWORD_RESET',
      summary: 'Restableció la contraseña de María',
    });
    expect(JSON.stringify(entry)).not.toContain('nueva12345');
    expect(prisma.user.update.mock.calls[0][0].data.passwordHash).toMatch(
      /^scrypt\$/,
    );
  });

  it('desactivar registra USER_DEACTIVATED', async () => {
    prisma.user.findUnique.mockResolvedValue(maria);
    await service.update(superadmin, maria.id, { isActive: false });
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        action: 'USER_DEACTIVATED',
        summary: 'Desactivó a María',
      }),
    );
  });

  it('editar nombre y rol registra USER_UPDATED con los cambios', async () => {
    prisma.user.findUnique.mockResolvedValue(maria);
    await service.update(superadmin, maria.id, {
      name: 'María López',
      role: 'SUPERADMIN',
    });
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        action: 'USER_UPDATED',
        summary: 'Editó a María López',
        changes: {
          name: { from: 'María', to: 'María López' },
          role: { from: 'ADMIN', to: 'SUPERADMIN' },
        },
      }),
    );
  });

  describe('permisos del ADMIN y eliminar (pedido 2026-11-30)', () => {
    it('la lista no incluye eliminados', async () => {
      prisma.user.findMany.mockResolvedValue([]);
      await service.findAll();
      // Tampoco los clientes: esos se listan aparte con ?role=CUSTOMER
      expect(prisma.user.findMany.mock.calls[0][0].where).toEqual({
        deletedAt: null,
        role: { not: 'CUSTOMER' },
      });
    });

    it('un ADMIN puede crear admins', async () => {
      await service.create(adminActor, {
        name: 'José',
        email: 'jose@taller.com',
        password: 'secreta123',
      });
      expect(prisma.user.create).toHaveBeenCalled();
    });

    it('un ADMIN no puede crear superusuarios', async () => {
      await expect(
        service.create(adminActor, {
          name: 'X',
          email: 'x@taller.com',
          password: 'secreta123',
          role: 'SUPERADMIN',
        }),
      ).rejects.toThrow(
        new ForbiddenException(
          'Solo un superusuario puede crear superusuarios',
        ),
      );
    });

    it('un ADMIN restablece la contraseña de otro admin', async () => {
      prisma.user.findUnique.mockResolvedValue(jose);
      await service.update(adminActor, jose.id, { password: 'nueva12345' });
      expect(audit.record.mock.calls[0][1].action).toBe('USER_PASSWORD_RESET');
    });

    it.each([
      [{ isActive: false }],
      [{ name: 'Otro' }],
      [{ role: 'ADMIN' as const }],
    ])('un ADMIN no puede hacer otros cambios (%o)', async (dto) => {
      prisma.user.findUnique.mockResolvedValue(jose);
      await expect(service.update(adminActor, jose.id, dto)).rejects.toThrow(
        new ForbiddenException('Solo el superusuario puede hacer este cambio'),
      );
    });

    it('un ADMIN no puede tocar a un superusuario', async () => {
      prisma.user.findUnique.mockResolvedValue(otroSuper);
      await expect(
        service.update(adminActor, otroSuper.id, { password: 'nueva12345' }),
      ).rejects.toThrow(
        new ForbiddenException('No puedes modificar a un superusuario'),
      );
    });

    it('un usuario eliminado no se puede editar (404)', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...jose,
        deletedAt: new Date(),
      });
      await expect(
        service.update(superadmin, jose.id, { isActive: true }),
      ).rejects.toThrow(new NotFoundException('El usuario 4 no existe'));
    });

    it('eliminar: lo saca de la lista, lo desactiva, libera el correo y audita', async () => {
      prisma.user.findUnique.mockResolvedValue(jose);
      await service.remove(superadmin, jose.id);

      const { data } = prisma.user.update.mock.calls[0][0];
      expect(data.deletedAt).toEqual(expect.any(Date));
      expect(data.isActive).toBe(false);
      expect(data.email).not.toBe('jose@taller.com');
      expect(audit.record).toHaveBeenCalledWith(
        prisma,
        expect.objectContaining({
          action: 'USER_DELETED',
          entityId: jose.id,
          summary: 'Eliminó a José (jose@taller.com)',
        }),
      );
    });

    it('409 si el superusuario intenta eliminarse a sí mismo', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...superadmin,
        isActive: true,
      });
      await expect(service.remove(superadmin, superadmin.id)).rejects.toThrow(
        new ConflictException('No puedes eliminarte a ti mismo'),
      );
    });

    it('409 si eliminaría al último superusuario activo', async () => {
      prisma.user.findUnique.mockResolvedValue(otroSuper);
      prisma.user.count.mockResolvedValue(1);
      await expect(service.remove(superadmin, otroSuper.id)).rejects.toThrow(
        new ConflictException('Debe quedar al menos un superusuario activo'),
      );
    });
  });
});
