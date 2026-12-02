import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { normalizePhone, SessionUser } from '../auth/session-user';
import { pageArgs, paginate } from '../common/pagination';
import { Prisma, ServiceStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CLOSED_STATUSES } from '../services/services.service';
import {
  AdminOrdersQueryDto,
  AssignOrderDto,
  CancelOrderDto,
  CreateShopOrderDto,
  OrderNoteDto,
} from './dto/admin-orders.dto';
import {
  customerMessage,
  folio,
  isOpen,
  nextStatus,
  shortDate,
  windowLabel,
} from './service-order-rules';

const STATUS_LABEL: Record<ServiceStatus, string> = {
  RECIBIDO: 'Recibido',
  ASIGNADO: 'Asignado',
  EN_CAMINO: 'En camino',
  EN_REPARACION: 'En reparación',
  LISTO: 'Listo',
  ENTREGADO: 'Entregado',
  CANCELADO: 'Cancelado',
};

const person = { select: { id: true, name: true } } as const;

// Todo lo que ve la oficina de una orden (también sirve para imprimir la hoja 1)
const adminOrderInclude = {
  service: { select: { id: true, name: true, icon: true } },
  customer: { select: { id: true, name: true, phone: true, email: true } },
  technician: {
    select: { id: true, name: true, phone: true, vehicle: true, plates: true },
  },
  cancelledBy: person,
  events: {
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      status: true,
      message: true,
      createdAt: true,
      user: person,
    },
  },
} as const;

const dateOnly = (d: string) => new Date(`${d}T00:00:00Z`);

@Injectable()
export class AdminOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // Las nuevas (RECIBIDO) primero: el orden del enum sigue las etapas
  async list(query: Partial<AdminOrdersQueryDto>) {
    const page = { page: query.page ?? 1, limit: query.limit ?? 12 };
    const where: Prisma.ServiceOrderWhereInput = {
      ...(query.status && { status: query.status }),
      ...(query.technicianId && { technicianId: query.technicianId }),
      ...(query.q && { OR: this.searchFor(query.q) }),
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.serviceOrder.findMany({
        where,
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        include: {
          service: { select: { name: true, icon: true } },
          technician: { select: { id: true, name: true } },
        },
        ...pageArgs(page),
      }),
      this.prisma.serviceOrder.count({ where }),
    ]);
    return paginate(
      data.map((o) => ({ ...o, folio: folio(o.id) })),
      total,
      page,
    );
  }

  // Para el contador del menú "Servicios"
  async countNew() {
    return {
      count: await this.prisma.serviceOrder.count({
        where: { status: 'RECIBIDO' },
      }),
    };
  }

  async findOne(id: number) {
    const order = await this.prisma.serviceOrder.findUnique({
      where: { id },
      include: adminOrderInclude,
    });
    if (!order) throw new NotFoundException(`La orden ${folio(id)} no existe`);
    return { ...order, folio: folio(order.id) };
  }

  // "Nueva orden de servicio" en el taller (cliente en mostrador o por teléfono)
  async createShopOrder(actor: SessionUser, dto: CreateShopOrderDto) {
    const service = await this.prisma.service.findUnique({
      where: { id: dto.serviceId },
      select: { id: true, name: true },
    });
    if (!service) throw new BadRequestException('Elige un servicio');

    const phone = dto.contactPhone?.trim()
      ? normalizePhone(dto.contactPhone)
      : null;
    if (dto.contactPhone?.trim() && !phone) {
      throw new BadRequestException('Escribe un teléfono de 10 dígitos');
    }
    // Si ya es cliente registrado, la orden aparece en su "Mis servicios"
    const customer = phone
      ? await this.prisma.user.findFirst({
          where: { phone, role: 'CUSTOMER', deletedAt: null },
          select: { id: true, name: true },
        })
      : null;
    const technician = dto.technicianId
      ? await this.findTechnician(dto.technicianId)
      : null;

    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.serviceOrder.create({
        data: {
          origin: 'TALLER',
          customerId: customer?.id ?? null,
          contactName: dto.contactName || customer?.name || '',
          contactPhone: phone,
          serviceId: service.id,
          appliance: dto.appliance ?? null,
          applianceDetail: dto.applianceDetail || null,
          brand: dto.brand || null,
          model: dto.model || null,
          faults: (dto.faults ?? []).map((f) => f.trim()).filter(Boolean),
          description: dto.description?.trim() || null,
          street: dto.street || null,
          colonia: dto.colonia || null,
          references: dto.references || null,
          events: {
            create: {
              status: 'RECIBIDO',
              message: customerMessage('RECIBIDO', { origin: 'TALLER' }),
              userId: actor.id,
            },
          },
        },
        select: { id: true },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'SERVICE_ORDER_CREATED',
        entityType: 'service_order',
        entityId: created.id,
        summary: `Levantó la orden ${folio(created.id)} en el taller (${service.name})`,
      });
      return created;
    });

    if (technician) {
      await this.assign(actor, order.id, {
        technicianId: technician.id,
        visitDate: dto.visitDate ?? new Date().toISOString().slice(0, 10),
        visitWindow: dto.visitWindow ?? 'MANANA',
      });
    }
    return { id: order.id, folio: folio(order.id) };
  }

  // Asigna (RECIBIDO → ASIGNADO) o reasigna (sigue ASIGNADO) técnico y visita
  async assign(actor: SessionUser, id: number, dto: AssignOrderDto) {
    const order = await this.findOne(id);
    if (order.status !== 'RECIBIDO' && order.status !== 'ASIGNADO') {
      throw new ConflictException(
        'Esta orden ya avanzó; ya no se puede reasignar',
      );
    }
    const technician = await this.findTechnician(dto.technicianId);
    const visitDate = dateOnly(dto.visitDate);
    const message = customerMessage('ASIGNADO', {
      technicianName: technician.name,
      visitDate,
      visitWindow: dto.visitWindow,
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.serviceOrder.update({
        where: { id },
        data: {
          status: 'ASIGNADO',
          technicianId: technician.id,
          visitDate,
          visitWindow: dto.visitWindow,
          events: {
            create: { status: 'ASIGNADO', message, userId: actor.id },
          },
        },
      });
      const verb = order.status === 'ASIGNADO' ? 'Reasignó' : 'Asignó';
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'SERVICE_ORDER_ASSIGNED',
        entityType: 'service_order',
        entityId: id,
        summary: `${verb} ${order.folio} a ${technician.name} (${shortDate(visitDate)}, ${windowLabel(dto.visitWindow)})`,
        changes: {
          technician: {
            from: order.technician?.name ?? null,
            to: technician.name,
          },
        },
      });
    });
    return this.findOne(id);
  }

  // A la siguiente etapa: Asignado → En camino → En reparación → Listo → Entregado
  async advance(actor: SessionUser, id: number) {
    const order = await this.findOne(id);
    if (order.status === 'RECIBIDO') {
      throw new ConflictException('Primero asigna un técnico');
    }
    const next = nextStatus(order.status);
    if (!next) {
      throw new ConflictException(
        `La orden ya está ${STATUS_LABEL[order.status].toLowerCase()}`,
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.serviceOrder.update({
        where: { id },
        data: {
          status: next,
          events: {
            create: {
              status: next,
              message: customerMessage(next, {
                technicianName: order.technician?.name,
              }),
              userId: actor.id,
            },
          },
        },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'SERVICE_ORDER_ADVANCED',
        entityType: 'service_order',
        entityId: id,
        summary: `${order.folio}: ${STATUS_LABEL[order.status]} → ${STATUS_LABEL[next]}`,
        changes: { status: { from: order.status, to: next } },
      });
    });
    return this.findOne(id);
  }

  // Cancelar en cualquier etapa antes de entregar. El folio no se pierde:
  // queda quién, cuándo y por qué (sale en el corte mensual).
  async cancel(actor: SessionUser, id: number, dto: CancelOrderDto) {
    const reason = dto.reason.trim();
    if (!reason) {
      throw new BadRequestException('Escribe el motivo de la cancelación');
    }
    const order = await this.findOne(id);
    if (!isOpen(order.status)) {
      throw new ConflictException(
        `La orden ya está ${STATUS_LABEL[order.status].toLowerCase()}`,
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.serviceOrder.update({
        where: { id },
        data: {
          status: 'CANCELADO',
          cancelReason: reason,
          cancelledAt: new Date(),
          cancelledById: actor.id,
          events: {
            create: {
              status: 'CANCELADO',
              message: customerMessage('CANCELADO', { cancelReason: reason }),
              userId: actor.id,
            },
          },
        },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'SERVICE_ORDER_CANCELLED',
        entityType: 'service_order',
        entityId: id,
        summary: `Canceló la orden ${order.folio} (${reason})`,
        changes: { status: { from: order.status, to: 'CANCELADO' } },
      });
    });
    return this.findOne(id);
  }

  async setNote(actor: SessionUser, id: number, dto: OrderNoteDto) {
    const order = await this.findOne(id);
    const internalNote = dto.internalNote.trim() || null;
    await this.prisma.$transaction(async (tx) => {
      await tx.serviceOrder.update({ where: { id }, data: { internalNote } });
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'SERVICE_ORDER_NOTE',
        entityType: 'service_order',
        entityId: id,
        summary: `Editó la nota interna de ${order.folio}`,
        changes: {
          internalNote: { from: order.internalNote, to: internalNote },
        },
      });
    });
    return this.findOne(id);
  }

  // Técnicos activos: primero los que atienden ese servicio y, entre ellos,
  // los que tienen menos órdenes abiertas
  async technicians(serviceId?: number) {
    const techs = await this.prisma.user.findMany({
      where: { role: 'TECHNICIAN', isActive: true, deletedAt: null },
      select: {
        id: true,
        name: true,
        phone: true,
        vehicle: true,
        plates: true,
        technicianServices: { select: { serviceId: true } },
        _count: {
          select: {
            technicianOrders: { where: { status: { notIn: CLOSED_STATUSES } } },
          },
        },
      },
    });
    return techs
      .map(({ technicianServices, _count, ...t }) => {
        const serviceIds = technicianServices.map((s) => s.serviceId);
        return {
          ...t,
          serviceIds,
          openOrders: _count.technicianOrders,
          attendsService:
            serviceId !== undefined && serviceIds.includes(serviceId),
        };
      })
      .sort(
        (a, b) =>
          Number(b.attendsService) - Number(a.attendsService) ||
          a.openOrders - b.openOrders ||
          a.name.localeCompare(b.name, 'es'),
      );
  }

  private async findTechnician(id: number) {
    const technician = await this.prisma.user.findFirst({
      where: { id, role: 'TECHNICIAN', isActive: true, deletedAt: null },
      select: { id: true, name: true },
    });
    if (!technician) throw new BadRequestException('Elige un técnico activo');
    return technician;
  }

  // "OS-000312" o "312" → por folio; si no, por nombre o teléfono
  private searchFor(q: string): Prisma.ServiceOrderWhereInput[] {
    const or: Prisma.ServiceOrderWhereInput[] = [
      { contactName: { contains: q, mode: 'insensitive' } },
    ];
    const digits = q.replace(/\D/g, '');
    if (/^(os-?)?\d+$/i.test(q.replace(/\s/g, ''))) {
      const id = Number(digits);
      if (Number.isSafeInteger(id) && id <= 2_147_483_647) or.push({ id });
    }
    if (digits.length >= 4) {
      or.push({ contactPhone: { contains: digits } });
    }
    return or;
  }
}
