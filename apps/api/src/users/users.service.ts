import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { hashPassword } from '../auth/password';
import {
  normalizeEmail,
  normalizePhone,
  SessionUser,
} from '../auth/session-user';
import { Prisma, Role } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

// Lo que se devuelve de un usuario: nunca passwordHash
const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  vehicle: true,
  plates: true,
  technicianServices: { select: { serviceId: true } },
} as const;

type UserRow = Prisma.UserGetPayload<{ select: typeof publicUserSelect }>;

// technicianServices → serviceIds (lo que usa la pantalla de Usuarios)
function toPublic({ technicianServices, ...user }: UserRow) {
  return {
    ...user,
    serviceIds: (technicianServices ?? []).map((t) => t.serviceId),
  };
}

// Lo que un ADMIN puede cambiarle a un técnico (lo demás, solo el superusuario)
const TECHNICIAN_FIELDS = [
  'phone',
  'vehicle',
  'plates',
  'serviceIds',
  'password',
] as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // Sin rol: el personal y los técnicos. Los clientes, con ?role=CUSTOMER
  // (para ponerle contraseña nueva al que la olvidó).
  async findAll(role?: Role) {
    const users = await this.prisma.user.findMany({
      // Los eliminados no aparecen (siguen en la base por la auditoría)
      where: {
        deletedAt: null,
        role: role ?? { not: 'CUSTOMER' },
      },
      select: publicUserSelect,
      orderBy: { name: 'asc' },
    });
    return users.map(toPublic);
  }

  async create(actor: SessionUser, dto: CreateUserDto) {
    // Un admin solo da de alta admins: crear un superusuario sería darse más poder
    if (actor.role !== 'SUPERADMIN' && dto.role === 'SUPERADMIN') {
      throw new ForbiddenException(
        'Solo un superusuario puede crear superusuarios',
      );
    }
    const role = dto.role ?? 'ADMIN';
    const email = dto.email ? normalizeEmail(dto.email) : null;
    const phone = this.cleanPhone(dto.phone);
    if (role === 'TECHNICIAN' && !phone) {
      throw new BadRequestException('El técnico necesita su teléfono');
    }
    if (role !== 'TECHNICIAN' && !email) {
      throw new BadRequestException('Escribe el correo');
    }
    const passwordHash = await hashPassword(dto.password);
    const isTech = role === 'TECHNICIAN';

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: dto.name.trim(),
          email,
          phone,
          passwordHash,
          role,
          vehicle: isTech ? dto.vehicle || null : null,
          plates: isTech ? dto.plates || null : null,
          technicianServices:
            isTech && dto.serviceIds?.length
              ? {
                  create: dto.serviceIds.map((serviceId) => ({ serviceId })),
                }
              : undefined,
        },
        select: publicUserSelect,
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'USER_CREATED',
        entityType: 'user',
        entityId: user.id,
        summary: `Creó al usuario ${user.name} (${user.email ?? user.phone})`,
      });
      return toPublic(user);
    });
  }

  async update(actor: SessionUser, id: number, dto: UpdateUserDto) {
    const user = await this.findExisting(id);

    // Un admin solo puede restablecer la contraseña de otro admin. Tocar a un
    // superusuario le permitiría quedarse con su cuenta.
    if (actor.role !== 'SUPERADMIN') {
      if (user.role === 'SUPERADMIN') {
        throw new ForbiddenException('No puedes modificar a un superusuario');
      }
      const sent = Object.keys(dto).filter(
        (k) => dto[k as keyof UpdateUserDto] !== undefined,
      );
      const onlyPassword = sent.length === 1 && sent[0] === 'password';
      // Los datos de trabajo de un técnico (vehículo, servicios…) los lleva la oficina
      const onlyTechnicianData =
        user.role === 'TECHNICIAN' &&
        sent.length > 0 &&
        sent.every((k) => (TECHNICIAN_FIELDS as readonly string[]).includes(k));
      if (!onlyPassword && !onlyTechnicianData) {
        throw new ForbiddenException(
          'Solo el superusuario puede hacer este cambio',
        );
      }
    }

    const deactivating = dto.isActive === false && user.isActive;
    if (dto.isActive === false && id === actor.id) {
      throw new ConflictException('No puedes desactivarte a ti mismo');
    }

    // Si este es un superusuario activo y deja de serlo (rol o desactivado),
    // tiene que quedar al menos otro.
    const losesSuperadmin =
      user.role === 'SUPERADMIN' &&
      user.isActive &&
      (deactivating || (dto.role !== undefined && dto.role !== 'SUPERADMIN'));
    if (losesSuperadmin) await this.ensureAnotherSuperadmin();

    const passwordHash = dto.password
      ? await hashPassword(dto.password)
      : undefined;
    const name = dto.name?.trim();

    // Solo lo que de verdad cambia (sin contraseñas: esas van aparte)
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    if (name !== undefined && name !== user.name) {
      changes.name = { from: user.name, to: name };
    }
    if (dto.role !== undefined && dto.role !== user.role) {
      changes.role = { from: user.role, to: dto.role };
    }
    if (dto.isActive === true && !user.isActive) {
      changes.isActive = { from: false, to: true };
    }
    const phone =
      dto.phone === undefined ? undefined : this.cleanPhone(dto.phone);
    if (phone !== undefined && phone !== user.phone) {
      changes.phone = { from: user.phone, to: phone };
    }
    for (const field of ['vehicle', 'plates'] as const) {
      const value = dto[field] === undefined ? undefined : dto[field] || null;
      if (value !== undefined && value !== user[field]) {
        changes[field] = { from: user[field], to: value };
      }
    }
    const becomesTech = (dto.role ?? user.role) === 'TECHNICIAN';
    const finalPhone = phone === undefined ? user.phone : phone;
    if (becomesTech && !finalPhone) {
      throw new BadRequestException('El técnico necesita su teléfono');
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.serviceIds !== undefined) {
        const before = (
          await tx.technicianService.findMany({
            where: { userId: id },
            select: { serviceId: true },
          })
        ).map((t) => t.serviceId);
        const after = [...new Set(dto.serviceIds)];
        if (
          before.length !== after.length ||
          before.some((sid) => !after.includes(sid))
        ) {
          changes.serviceIds = { from: before, to: after };
        }
        await tx.technicianService.deleteMany({ where: { userId: id } });
        await tx.technicianService.createMany({
          data: after.map((serviceId) => ({ userId: id, serviceId })),
        });
      }
      const updated = await tx.user.update({
        where: { id },
        data: {
          name,
          role: dto.role,
          isActive: dto.isActive,
          passwordHash,
          phone,
          vehicle: dto.vehicle === undefined ? undefined : dto.vehicle || null,
          plates: dto.plates === undefined ? undefined : dto.plates || null,
        },
        select: publicUserSelect,
      });

      const base = {
        userId: actor.id,
        entityType: 'user' as const,
        entityId: id,
      };
      if (Object.keys(changes).length > 0) {
        await this.audit.record(tx, {
          ...base,
          action: 'USER_UPDATED',
          summary: `Editó a ${updated.name}`,
          changes,
        });
      }
      if (deactivating) {
        await this.audit.record(tx, {
          ...base,
          action: 'USER_DEACTIVATED',
          summary: `Desactivó a ${updated.name}`,
        });
      }
      if (passwordHash) {
        await this.audit.record(tx, {
          ...base,
          action: 'USER_PASSWORD_RESET',
          summary: `Restableció la contraseña de ${updated.name}`,
        });
      }
      return toPublic(updated);
    });
  }

  // Eliminar = sale de la lista y no vuelve a entrar, pero la fila se queda
  // para que la auditoría siga diciendo quién hizo cada cosa.
  async remove(actor: SessionUser, id: number) {
    const user = await this.findExisting(id);
    if (id === actor.id) {
      throw new ConflictException('No puedes eliminarte a ti mismo');
    }
    if (user.role === 'SUPERADMIN' && user.isActive) {
      await this.ensureAnotherSuperadmin();
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          deletedAt: new Date(),
          isActive: false,
          // Libera el teléfono para poder registrar a alguien más con él
          phone: null,
          // Libera el correo para poder registrar a alguien más con él
          email: `eliminado-${id}-${Date.now()}@eliminado.invalid`,
        },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'USER_DELETED',
        entityType: 'user',
        entityId: id,
        summary: `Eliminó a ${user.name} (${user.email ?? user.phone})`,
      });
    });
  }

  // Un eliminado cuenta como inexistente para editarlo o eliminarlo otra vez
  private async findExisting(id: number) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user || user.deletedAt) {
      throw new NotFoundException(`El usuario ${id} no existe`);
    }
    return user;
  }

  private async ensureAnotherSuperadmin() {
    const activeSuperadmins = await this.prisma.user.count({
      where: { role: 'SUPERADMIN', isActive: true },
    });
    if (activeSuperadmins <= 1) {
      throw new ConflictException(
        'Debe quedar al menos un superusuario activo',
      );
    }
  }

  // undefined/vacío → null; si trae algo, debe ser un teléfono de 10 dígitos
  private cleanPhone(raw: string | undefined): string | null {
    if (!raw?.trim()) return null;
    const phone = normalizePhone(raw);
    if (!phone) {
      throw new BadRequestException('Escribe un teléfono de 10 dígitos');
    }
    return phone;
  }
}
