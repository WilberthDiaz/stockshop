// Pruebas contra la base de datos real (la del .env): órdenes desde el panel,
// técnicos y su asignación. Los usuarios de prueba usan teléfonos 99901xxxxx
// o correos @elgallo.test y se borran al terminar, con sus órdenes.
import 'dotenv/config';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditService } from '../src/audit/audit.service';
import { SessionUser } from '../src/auth/session-user';
import { PrismaService } from '../src/prisma/prisma.service';
import { AdminOrdersService } from '../src/service-orders/admin-orders.service';
import { UsersService } from '../src/users/users.service';

const PHONE_PREFIX = '99901';

describe('Órdenes de servicio en el panel (base real)', () => {
  const prisma = new PrismaService(new ConfigService(process.env));
  const audit = new AuditService();
  const orders = new AdminOrdersService(prisma, audit);
  const users = new UsersService(prisma, audit);
  const block = 10_000 + Math.floor(Math.random() * 80_000);
  let n = 0;
  const newPhone = () => `${PHONE_PREFIX}${block + n++}`;
  const stamp = Date.now();

  let admin: SessionUser;
  let superadmin: SessionUser;
  let reparacion: number;
  let mantenimiento: number;
  const techs: Record<string, number> = {};

  const makeTech = async (name: string, serviceIds: number[]) =>
    (
      await users.create(superadmin, {
        name,
        phone: newPhone(),
        password: 'secreta123',
        role: 'TECHNICIAN',
        vehicle: 'Chevrolet Tornado blanca',
        plates: 'XYZ-123-A',
        serviceIds,
      })
    ).id;

  beforeAll(async () => {
    await prisma.$connect();
    const mk = async (role: 'ADMIN' | 'SUPERADMIN') => {
      const u = await prisma.user.create({
        data: {
          name: `Test ${role}`,
          email: `test-os-${role.toLowerCase()}-${stamp}@elgallo.test`,
          passwordHash: 'scrypt$00$00',
          role,
        },
      });
      return { id: u.id, name: u.name, email: u.email, phone: null, role };
    };
    admin = await mk('ADMIN');
    superadmin = await mk('SUPERADMIN');
    reparacion = (
      await prisma.service.findFirstOrThrow({ where: { slug: 'reparacion' } })
    ).id;
    mantenimiento = (
      await prisma.service.findFirstOrThrow({
        where: { slug: 'mantenimiento' },
      })
    ).id;
    techs.amador = await makeTech('Amador Prueba', [reparacion]);
  });

  afterAll(async () => {
    const testUsers = await prisma.user.findMany({
      where: {
        OR: [
          { phone: { startsWith: PHONE_PREFIX } },
          { email: { endsWith: `${stamp}@elgallo.test` } },
        ],
      },
      select: { id: true },
    });
    const ids = testUsers.map((u) => u.id);
    await prisma.serviceOrder.deleteMany({
      where: {
        OR: [
          { contactName: { startsWith: 'TEST-OS' } },
          { customerId: { in: ids } },
          { technicianId: { in: ids } },
        ],
      },
    });
    await prisma.auditLog.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it('nueva orden con solo el servicio: folio, RECIBIDO, de TALLER', async () => {
    const r = await orders.createShopOrder(admin, {
      serviceId: reparacion,
      contactName: 'TEST-OS mostrador',
    });
    expect(r.folio).toMatch(/^OS-\d{6,}$/);
    const o = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: r.id },
      include: { events: true },
    });
    expect(o.status).toBe('RECIBIDO');
    expect(o.origin).toBe('TALLER');
    expect(o.events.map((e) => e.message)).toEqual([
      'Orden levantada en el taller',
    ]);
  });

  it('si el teléfono es de un cliente registrado, la orden se liga a su cuenta', async () => {
    const phone = newPhone();
    const customer = await prisma.user.create({
      data: {
        name: 'TEST-OS Cliente',
        phone,
        passwordHash: 'scrypt$00$00',
        role: 'CUSTOMER',
      },
    });
    const r = await orders.createShopOrder(admin, {
      serviceId: reparacion,
      contactName: 'TEST-OS Cliente',
      // Escrito con guion, como lo capturaría la oficina
      contactPhone: `${phone.slice(0, 3)}-${phone.slice(3)}`,
    });
    const o = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: r.id },
    });
    expect(o.customerId).toBe(customer.id);
  });

  it('con técnico desde el inicio queda ASIGNADO', async () => {
    const r = await orders.createShopOrder(admin, {
      serviceId: reparacion,
      contactName: 'TEST-OS con técnico',
      technicianId: techs.amador,
      visitDate: '2026-12-04',
      visitWindow: 'MANANA',
    });
    const o = await orders.findOne(r.id);
    expect(o.status).toBe('ASIGNADO');
    expect(o.events.map((e) => e.message)).toEqual([
      'Orden levantada en el taller',
      'Técnico: Amador Prueba · visita el vie 4 dic, por la mañana',
    ]);
  });

  it('asignar a alguien que no es técnico → 400', async () => {
    const r = await orders.createShopOrder(admin, {
      serviceId: reparacion,
      contactName: 'TEST-OS',
    });
    await expect(
      orders.assign(admin, r.id, {
        technicianId: admin.id,
        visitDate: '2026-12-04',
        visitWindow: 'TARDE',
      }),
    ).rejects.toThrow(new BadRequestException('Elige un técnico activo'));
  });

  it('avanzar sin técnico → 409; con técnico avanza hasta Entregado y ahí se detiene', async () => {
    const r = await orders.createShopOrder(admin, {
      serviceId: reparacion,
      contactName: 'TEST-OS flujo',
    });
    await expect(orders.advance(admin, r.id)).rejects.toThrow(
      new ConflictException('Primero asigna un técnico'),
    );
    await orders.assign(admin, r.id, {
      technicianId: techs.amador,
      visitDate: '2026-12-05',
      visitWindow: 'TARDE',
    });
    for (const expected of [
      'EN_CAMINO',
      'EN_REPARACION',
      'LISTO',
      'ENTREGADO',
    ]) {
      expect((await orders.advance(admin, r.id)).status).toBe(expected);
    }
    await expect(orders.advance(admin, r.id)).rejects.toThrow(
      ConflictException,
    );
    await expect(
      orders.cancel(admin, r.id, { reason: 'Ya no' }),
    ).rejects.toThrow(ConflictException);
    const o = await orders.findOne(r.id);
    expect(o.events.find((e) => e.status === 'EN_CAMINO')?.message).toBe(
      'Amador Prueba va en camino',
    );
    const logs = await prisma.auditLog.findMany({
      where: { entityType: 'service_order', entityId: r.id },
      select: { action: true },
    });
    expect(logs.map((l) => l.action)).toEqual(
      expect.arrayContaining([
        'SERVICE_ORDER_CREATED',
        'SERVICE_ORDER_ASSIGNED',
        'SERVICE_ORDER_ADVANCED',
      ]),
    );
  });

  it('cancelar a media reparación queda registrado: quién, cuándo y por qué', async () => {
    const r = await orders.createShopOrder(admin, {
      serviceId: reparacion,
      contactName: 'TEST-OS cancelada',
      technicianId: techs.amador,
      visitDate: '2026-12-05',
      visitWindow: 'MANANA',
    });
    await orders.advance(admin, r.id);
    await orders.advance(admin, r.id);
    await expect(orders.cancel(admin, r.id, { reason: '  ' })).rejects.toThrow(
      new BadRequestException('Escribe el motivo de la cancelación'),
    );
    await orders.cancel(admin, r.id, { reason: 'El cliente compró otro' });
    const o = await orders.findOne(r.id);
    expect(o.status).toBe('CANCELADO');
    expect(o.cancelledBy?.name).toBe(admin.name);
    expect(o.cancelledAt).not.toBeNull();
    expect(o.cancelReason).toBe('El cliente compró otro');
    const log = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'SERVICE_ORDER_CANCELLED', entityId: r.id },
    });
    expect(log.summary).toBe(
      `Canceló la orden ${r.folio} (El cliente compró otro)`,
    );
  });

  it('técnicos: primero los que atienden el servicio y, entre ellos, los de menos órdenes', async () => {
    const libre = await makeTech('Beto Prueba', [reparacion]);
    const otro = await makeTech('Ciro Prueba', [mantenimiento]);
    const list = await orders.technicians(reparacion);
    const mine = list.filter((t) => [techs.amador, libre, otro].includes(t.id));
    expect(mine.map((t) => t.id)).toEqual([libre, techs.amador, otro]);
    expect(mine[0]).toMatchObject({ attendsService: true, openOrders: 0 });
    expect(mine[2]).toMatchObject({ attendsService: false });
    expect(mine[1].openOrders).toBeGreaterThan(0);
  });

  it('buscar por folio o teléfono, y contar las nuevas', async () => {
    const phone = newPhone();
    const r = await orders.createShopOrder(admin, {
      serviceId: reparacion,
      contactName: 'TEST-OS buscar',
      contactPhone: phone,
    });
    const byFolio = await orders.list({ q: r.folio });
    expect(byFolio.data.map((o) => o.id)).toEqual([r.id]);
    const byPhone = await orders.list({ q: phone });
    expect(byPhone.data.map((o) => o.id)).toEqual([r.id]);
    expect((await orders.countNew()).count).toBeGreaterThan(0);
  });

  it('un técnico sin teléfono no se puede crear', async () => {
    await expect(
      users.create(superadmin, {
        name: 'Sin tel',
        email: `sin-tel-${stamp}@elgallo.test`,
        password: 'secreta123',
        role: 'TECHNICIAN',
      }),
    ).rejects.toThrow(
      new BadRequestException('El técnico necesita su teléfono'),
    );
  });

  it('un ADMIN puede cambiar el vehículo y los servicios de un técnico', async () => {
    const updated = await users.update(admin, techs.amador, {
      vehicle: 'Nissan NP300 roja',
      serviceIds: [reparacion, mantenimiento],
    });
    expect(updated.vehicle).toBe('Nissan NP300 roja');
    expect([...updated.serviceIds].sort((a, b) => a - b)).toEqual(
      [reparacion, mantenimiento].sort((a, b) => a - b),
    );
  });
});
