// Pruebas contra la base de datos real (la del .env). Los clientes de prueba
// usan teléfonos 99900xxxxx y se borran al terminar, con sus órdenes.
import 'dotenv/config';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuditService } from '../src/audit/audit.service';
import { AuthService } from '../src/auth/auth.service';
import { SessionUser } from '../src/auth/session-user';
import { PrismaService } from '../src/prisma/prisma.service';
import { CustomerOrdersService } from '../src/service-orders/customer-orders.service';
import { CreateServiceRequestDto } from '../src/service-orders/dto/create-service-request.dto';
import { mexicoToday } from '../src/service-orders/service-order-rules';

const PHONE_PREFIX = '99900';

describe('Solicitudes de servicio contra la base real', () => {
  const prisma = new PrismaService(new ConfigService(process.env));
  const audit = new AuditService();
  const auth = new AuthService(
    prisma,
    audit,
    new JwtService({ secret: 'prueba' }),
  );
  const service = new CustomerOrdersService(prisma, audit, auth);
  // 99900 + 5 dígitos al azar: cada corrida usa su propio bloque de teléfonos
  const block = 10_000 + Math.floor(Math.random() * 80_000);
  let n = 0;
  const newPhone = () => `${PHONE_PREFIX}${block + n++}`;
  let serviceId: number;
  let hiddenServiceId: number;

  const request = (
    extra: Partial<CreateServiceRequestDto> = {},
  ): CreateServiceRequestDto =>
    ({
      serviceId,
      appliance: 'LAVADORA',
      applianceDetail: '1 tina',
      faults: ['No centrifuga'],
      description: 'Hace ruido al final',
      street: 'Av. Prueba 123',
      colonia: 'Centro',
      preferredDate: mexicoToday(),
      preferredWindow: 'MANANA',
      ...extra,
    }) as CreateServiceRequestDto;

  const account = (name: string) => ({
    name,
    phone: newPhone(),
    password: 'secreta123',
  });

  const customerOf = async (orderId: number): Promise<SessionUser> => {
    const order = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: orderId },
      include: { customer: true },
    });
    const u = order.customer!;
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      role: u.role,
    };
  };

  beforeAll(async () => {
    await prisma.$connect();
    serviceId = (
      await prisma.service.findFirstOrThrow({ where: { slug: 'reparacion' } })
    ).id;
    hiddenServiceId = (
      await prisma.service.create({
        data: {
          name: `TEST-SRV oculto ${block}`,
          slug: `test-srv-oculto-${block}`,
          description: 'x',
          icon: 'llave',
          visible: false,
        },
      })
    ).id;
  });

  afterAll(async () => {
    const users = await prisma.user.findMany({
      where: { phone: { startsWith: PHONE_PREFIX } },
      select: { id: true },
    });
    const ids = users.map((u) => u.id);
    await prisma.serviceOrder.deleteMany({
      where: { customerId: { in: ids } },
    });
    await prisma.auditLog.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.service.delete({ where: { id: hiddenServiceId } });
    await prisma.$disconnect();
  });

  it('sin sesión: crea la cuenta y la orden RECIBIDO, y devuelve la sesión', async () => {
    const phone = newPhone();
    const result = await service.create(
      undefined,
      request({
        account: {
          name: 'Cliente Prueba',
          phone: `+52 ${phone}`,
          password: 'secreta123',
        },
      }),
    );
    expect(result.folio).toMatch(/^OS-\d{6,}$/);
    expect(result.session?.token).toBeTruthy();
    expect(result.session?.maxAgeMs).toBe(720 * 60 * 60 * 1000);

    const order = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: result.id },
      include: { customer: true, events: true },
    });
    expect(order.status).toBe('RECIBIDO');
    expect(order.origin).toBe('EN_LINEA');
    expect(order.customer?.role).toBe('CUSTOMER');
    expect(order.customer?.phone).toBe(phone);
    expect(order.contactName).toBe('Cliente Prueba');
    expect(order.contactPhone).toBe(phone);
    expect(order.events.map((e) => e.message)).toEqual([
      'Recibimos tu solicitud',
    ]);
  });

  it('el mismo teléfono otra vez (doble clic) → 409 claro y no crea otro usuario', async () => {
    const data = account('Doble');
    await service.create(undefined, request({ account: data }));
    await expect(
      service.create(undefined, request({ account: data })),
    ).rejects.toThrow(
      new ConflictException(
        'Ya tienes cuenta con ese teléfono. Entra con tu contraseña.',
      ),
    );
    expect(await prisma.user.count({ where: { phone: data.phone } })).toBe(1);
  });

  it('sin sesión y sin datos de cuenta → 400', async () => {
    await expect(service.create(undefined, request())).rejects.toThrow(
      new BadRequestException('Escribe tus datos para crear tu cuenta'),
    );
  });

  it('un servicio oculto → 400 "ya no está disponible"', async () => {
    await expect(
      service.create(
        undefined,
        request({ serviceId: hiddenServiceId, account: account('X') }),
      ),
    ).rejects.toThrow(
      new BadRequestException('Ese servicio ya no está disponible'),
    );
  });

  it('una fecha de ayer → 400', async () => {
    await expect(
      service.create(
        undefined,
        request({ preferredDate: '2020-01-01', account: account('X') }),
      ),
    ).rejects.toThrow(
      new BadRequestException('Elige una fecha de hoy en adelante'),
    );
  });

  it('sin falla elegida ni descripción → 400', async () => {
    await expect(
      service.create(
        undefined,
        request({ faults: [], description: ' ', account: account('X') }),
      ),
    ).rejects.toThrow(
      new BadRequestException('Cuéntanos qué le pasa a tu aparato'),
    );
  });

  it('con sesión: la cuarta orden abierta → 409', async () => {
    const first = await service.create(
      undefined,
      request({ account: account('Muchas') }),
    );
    const me = await customerOf(first.id);
    await service.create(me, request());
    await service.create(me, request());
    await expect(service.create(me, request())).rejects.toThrow(
      ConflictException,
    );
  });

  it('el personal no usa la solicitud en línea → 403', async () => {
    const staff: SessionUser = {
      id: 1,
      name: 'A',
      email: 'a@a.mx',
      phone: null,
      role: 'ADMIN',
    };
    await expect(service.create(staff, request())).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('otro cliente no ve ni cancela la orden ajena (404)', async () => {
    const mine = await service.create(
      undefined,
      request({ account: account('Dueño') }),
    );
    const other = await service.create(
      undefined,
      request({ account: account('Otro') }),
    );
    const otherUser = await customerOf(other.id);
    await expect(service.findMine(otherUser, mine.id)).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.cancelMine(otherUser, mine.id)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('el cliente ve su orden con su línea de tiempo y la cancela en RECIBIDO', async () => {
    const r = await service.create(
      undefined,
      request({ account: account('Cancela') }),
    );
    const me = await customerOf(r.id);

    const detail = await service.findMine(me, r.id);
    expect(detail.folio).toBe(r.folio);
    expect(detail.events).toHaveLength(1);
    expect(detail).not.toHaveProperty('internalNote');
    expect((await service.listMine(me)).map((o) => o.id)).toContain(r.id);
    expect(await service.lastAddress(me)).toEqual({
      street: 'Av. Prueba 123',
      colonia: 'Centro',
      references: null,
    });

    await service.cancelMine(me, r.id);
    const cancelled = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: r.id },
    });
    expect(cancelled.status).toBe('CANCELADO');
    expect(cancelled.cancelledById).toBe(me.id);
    expect(cancelled.cancelledAt).not.toBeNull();
  });

  it('cancelar una orden ya asignada → 409', async () => {
    const r = await service.create(
      undefined,
      request({ account: account('Asignada') }),
    );
    await prisma.serviceOrder.update({
      where: { id: r.id },
      data: { status: 'ASIGNADO' },
    });
    await expect(
      service.cancelMine(await customerOf(r.id), r.id),
    ).rejects.toThrow(ConflictException);
  });
});
