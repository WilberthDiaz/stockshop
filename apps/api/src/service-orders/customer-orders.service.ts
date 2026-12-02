import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { hashPassword } from '../auth/password';
import {
  normalizeEmail,
  normalizePhone,
  SessionUser,
} from '../auth/session-user';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CLOSED_STATUSES } from '../services/services.service';
import { CreateServiceRequestDto } from './dto/create-service-request.dto';
import {
  customerMessage,
  folio,
  preferredDateError,
} from './service-order-rules';

// Máximo de servicios en curso por cliente: frena solicitudes de broma
export const MAX_OPEN_ORDERS = 3;

const PHONE_TAKEN =
  'Ya tienes cuenta con ese teléfono. Entra con tu contraseña.';
const EMAIL_TAKEN =
  'Ya hay una cuenta con ese correo. Entra con tu contraseña.';

// Lo que ve el cliente de su orden: nunca la nota interna ni datos del personal
const customerOrderSelect = {
  id: true,
  status: true,
  origin: true,
  appliance: true,
  applianceDetail: true,
  brand: true,
  model: true,
  faults: true,
  description: true,
  street: true,
  colonia: true,
  references: true,
  preferredDate: true,
  preferredWindow: true,
  visitDate: true,
  visitWindow: true,
  cancelReason: true,
  createdAt: true,
  service: { select: { name: true, icon: true } },
  technician: { select: { name: true, vehicle: true, plates: true } },
  events: {
    select: { status: true, message: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  },
} as const;

@Injectable()
export class CustomerOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
  ) {}

  // Solicitud desde /servicios. Sin sesión, crea la cuenta del cliente en la
  // misma transacción: si algo falla, no queda ni la cuenta ni la orden.
  async create(actor: SessionUser | undefined, dto: CreateServiceRequestDto) {
    if (actor && actor.role !== 'CUSTOMER') {
      throw new ForbiddenException(
        'Las solicitudes en línea son para clientes. En el panel usa "Nueva orden de servicio".',
      );
    }
    const faults = dto.faults.map((f) => f.trim()).filter(Boolean);
    const description = dto.description?.trim() || null;
    if (faults.length === 0 && !description) {
      throw new BadRequestException('Cuéntanos qué le pasa a tu aparato');
    }
    const dateError = preferredDateError(dto.preferredDate);
    if (dateError) throw new BadRequestException(dateError);

    const service = await this.prisma.service.findUnique({
      where: { id: dto.serviceId },
      select: { id: true, name: true, visible: true },
    });
    if (!service?.visible) {
      throw new BadRequestException('Ese servicio ya no está disponible');
    }

    const newAccount = actor ? null : await this.checkNewAccount(dto);
    if (actor) await this.ensureRoomForAnother(actor.id);

    try {
      const { order, customer } = await this.prisma.$transaction(async (tx) => {
        const customer = actor
          ? { id: actor.id, name: actor.name, phone: actor.phone }
          : await tx.user.create({
              data: { ...newAccount!, role: 'CUSTOMER' },
              select: { id: true, name: true, phone: true, email: true },
            });
        if (!actor) {
          await this.audit.record(tx, {
            userId: customer.id,
            action: 'CUSTOMER_REGISTERED',
            entityType: 'user',
            entityId: customer.id,
            summary: `Se registró como cliente al pedir un servicio`,
          });
        }

        const order = await tx.serviceOrder.create({
          data: {
            origin: 'EN_LINEA',
            customerId: customer.id,
            contactName: customer.name,
            contactPhone: customer.phone,
            serviceId: service.id,
            appliance: dto.appliance,
            applianceDetail: dto.applianceDetail || null,
            brand: dto.brand || null,
            model: dto.model || null,
            faults,
            description,
            street: dto.street,
            colonia: dto.colonia,
            references: dto.references || null,
            preferredDate: new Date(`${dto.preferredDate}T00:00:00Z`),
            preferredWindow: dto.preferredWindow,
            events: {
              create: {
                status: 'RECIBIDO',
                message: customerMessage('RECIBIDO', { origin: 'EN_LINEA' }),
                userId: customer.id,
              },
            },
          },
          select: { id: true },
        });
        await this.audit.record(tx, {
          userId: customer.id,
          action: 'SERVICE_ORDER_CREATED',
          entityType: 'service_order',
          entityId: order.id,
          summary: `Solicitó ${service.name} en línea (${folio(order.id)})`,
        });
        return { order, customer };
      });

      const session = actor
        ? undefined
        : await this.auth.issueSession({ id: customer.id, role: 'CUSTOMER' });
      return { id: order.id, folio: folio(order.id), session };
    } catch (error) {
      // Dos clics casi al mismo tiempo: el segundo choca con el teléfono único
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          JSON.stringify(error.meta?.target ?? '').includes('email')
            ? EMAIL_TAKEN
            : PHONE_TAKEN,
        );
      }
      throw error;
    }
  }

  listMine(actor: SessionUser) {
    return this.prisma.serviceOrder
      .findMany({
        where: { customerId: actor.id },
        orderBy: { createdAt: 'desc' },
        select: customerOrderSelect,
      })
      .then((orders) => orders.map((o) => ({ ...o, folio: folio(o.id) })));
  }

  // La orden de otro cliente responde 404, igual que si no existiera
  async findMine(actor: SessionUser, id: number) {
    const order = await this.prisma.serviceOrder.findFirst({
      where: { id, customerId: actor.id },
      select: customerOrderSelect,
    });
    if (!order) throw new NotFoundException('Ese servicio no existe');
    return { ...order, folio: folio(order.id) };
  }

  // El cliente solo cancela mientras nadie la ha tomado
  async cancelMine(actor: SessionUser, id: number) {
    const order = await this.findMine(actor, id);
    if (order.status !== 'RECIBIDO') {
      throw new ConflictException(
        'Tu servicio ya fue asignado. Para cancelarlo llámanos o escríbenos por WhatsApp.',
      );
    }
    const reason = 'Cancelado por el cliente';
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
        summary: `Canceló su solicitud ${order.folio}`,
      });
    });
    return this.findMine(actor, id);
  }

  // Para llenar el domicilio de la siguiente solicitud
  async lastAddress(actor: SessionUser) {
    const last = await this.prisma.serviceOrder.findFirst({
      where: { customerId: actor.id, street: { not: null } },
      orderBy: { createdAt: 'desc' },
      select: { street: true, colonia: true, references: true },
    });
    return last ?? null;
  }

  private async checkNewAccount(dto: CreateServiceRequestDto) {
    const account = dto.account;
    if (!account) {
      throw new BadRequestException('Escribe tus datos para crear tu cuenta');
    }
    const phone = normalizePhone(account.phone);
    if (!phone) {
      throw new BadRequestException('Escribe un teléfono de 10 dígitos');
    }
    const email = account.email ? normalizeEmail(account.email) : null;
    const taken = await this.prisma.user.findFirst({
      where: { OR: [{ phone }, ...(email ? [{ email }] : [])] },
      select: { phone: true },
    });
    if (taken) {
      throw new ConflictException(
        taken.phone === phone ? PHONE_TAKEN : EMAIL_TAKEN,
      );
    }
    return {
      name: account.name,
      phone,
      email,
      passwordHash: await hashPassword(account.password),
    };
  }

  private async ensureRoomForAnother(customerId: number) {
    const open = await this.prisma.serviceOrder.count({
      where: { customerId, status: { notIn: CLOSED_STATUSES } },
    });
    if (open >= MAX_OPEN_ORDERS) {
      throw new ConflictException(
        `Ya tienes ${MAX_OPEN_ORDERS} servicios en curso. Espera a que terminen o escríbenos por WhatsApp.`,
      );
    }
  }
}
