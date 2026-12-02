import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { SessionUser } from '../auth/session-user';
import { slugify } from '../common/slugify';
import { ServiceStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';

// Una orden "abierta" todavía no se entrega ni se cancela
export const CLOSED_STATUSES: ServiceStatus[] = ['ENTREGADO', 'CANCELADO'];
const OPEN_ORDER = { status: { notIn: CLOSED_STATUSES } };
const ORDER = [{ sortOrder: 'asc' }, { name: 'asc' }] as const;

// Lo que ve el público en la página: nunca datos internos
const publicSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  icon: true,
  priceFrom: true,
} as const;

@Injectable()
export class ServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // Panel: todos, también los ocultos, con cuántas órdenes abiertas tiene cada uno
  findAll() {
    return this.prisma.service.findMany({
      orderBy: [...ORDER],
      include: { _count: { select: { orders: { where: OPEN_ORDER } } } },
    });
  }

  // Página pública: solo los visibles
  findVisible() {
    return this.prisma.service.findMany({
      where: { visible: true },
      orderBy: [...ORDER],
      select: publicSelect,
    });
  }

  async create(actor: SessionUser, dto: CreateServiceDto) {
    await this.ensureNameFree(dto.name);
    return this.prisma.$transaction(async (tx) => {
      const service = await tx.service.create({
        data: { ...dto, slug: slugify(dto.name) },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'SERVICE_CREATED',
        entityType: 'service',
        entityId: service.id,
        summary: `Agregó el servicio ${service.name}`,
      });
      return service;
    });
  }

  async update(actor: SessionUser, id: number, dto: UpdateServiceDto) {
    const current = await this.prisma.service.findUnique({ where: { id } });
    if (!current) throw new NotFoundException(`El servicio ${id} no existe`);
    if (dto.name !== undefined && dto.name !== current.name) {
      await this.ensureNameFree(dto.name, id);
    }

    const data = {
      ...dto,
      ...(dto.name !== undefined && { slug: slugify(dto.name) }),
    };
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    for (const field of [
      'name',
      'description',
      'icon',
      'priceFrom',
      'visible',
      'sortOrder',
    ] as const) {
      const before =
        field === 'priceFrom' && current.priceFrom !== null
          ? current.priceFrom.toString()
          : current[field];
      if (data[field] !== undefined && data[field] !== before) {
        changes[field] = { from: before, to: data[field] };
      }
    }

    // "Ocultó" / "Volvió a mostrar" se entienden mejor en la auditoría
    const only = Object.keys(changes);
    const verb =
      only.length === 1 && only[0] === 'visible'
        ? dto.visible
          ? 'Volvió a mostrar'
          : 'Ocultó'
        : 'Editó';

    return this.prisma.$transaction(async (tx) => {
      const service = await tx.service.update({ where: { id }, data });
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'SERVICE_UPDATED',
        entityType: 'service',
        entityId: id,
        summary: `${verb} el servicio ${service.name}`,
        changes,
      });
      return service;
    });
  }

  private async ensureNameFree(name: string, exceptId?: number) {
    const taken = await this.prisma.service.findFirst({
      where: {
        name: { equals: name.trim(), mode: 'insensitive' },
        ...(exceptId !== undefined && { id: { not: exceptId } }),
      },
      select: { id: true },
    });
    if (taken) {
      throw new ConflictException('Ya existe un servicio con ese nombre');
    }
  }
}
