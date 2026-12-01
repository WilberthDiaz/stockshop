import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { hashPassword } from '../auth/password';
import { normalizeEmail, SessionUser } from '../auth/session-user';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

// Lo que se devuelve de un usuario: nunca passwordHash
const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  findAll() {
    return this.prisma.user.findMany({
      // Los eliminados no aparecen (siguen en la base por la auditoría)
      where: { deletedAt: null },
      select: publicUserSelect,
      orderBy: { name: 'asc' },
    });
  }

  async create(actor: SessionUser, dto: CreateUserDto) {
    // Un admin solo da de alta admins: crear un superusuario sería darse más poder
    if (actor.role !== 'SUPERADMIN' && dto.role === 'SUPERADMIN') {
      throw new ForbiddenException(
        'Solo un superusuario puede crear superusuarios',
      );
    }
    const email = normalizeEmail(dto.email);
    const passwordHash = await hashPassword(dto.password);

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: dto.name.trim(),
          email,
          passwordHash,
          role: dto.role ?? 'ADMIN',
        },
        select: publicUserSelect,
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'USER_CREATED',
        entityType: 'user',
        entityId: user.id,
        summary: `Creó al usuario ${user.name} (${user.email})`,
      });
      return user;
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
      const onlyPassword =
        dto.password !== undefined &&
        dto.name === undefined &&
        dto.role === undefined &&
        dto.isActive === undefined;
      if (!onlyPassword) {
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

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: {
          name,
          role: dto.role,
          isActive: dto.isActive,
          passwordHash,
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
      return updated;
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
          // Libera el correo para poder registrar a alguien más con él
          email: `eliminado-${id}-${Date.now()}@eliminado.invalid`,
        },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'USER_DELETED',
        entityType: 'user',
        entityId: id,
        summary: `Eliminó a ${user.name} (${user.email})`,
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
}
