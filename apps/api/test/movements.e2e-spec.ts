// Pruebas contra la base de datos real (la del .env). Crean sus propios datos
// con prefijo TEST-MOV y los borran al terminar.
import 'dotenv/config';
import { ConfigService } from '@nestjs/config';
import { AuditService } from '../src/audit/audit.service';
import { SessionUser } from '../src/auth/session-user';
import { MovementsService } from '../src/movements/movements.service';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Movimientos contra la base real', () => {
  const stamp = Date.now();
  const prisma = new PrismaService(new ConfigService(process.env));
  const service = new MovementsService(prisma, new AuditService());
  let actor: SessionUser;
  let productId: number;

  beforeAll(async () => {
    await prisma.$connect();
    const user = await prisma.user.create({
      data: {
        name: 'Test movimientos',
        email: `test-mov-${stamp}@elgallo.test`,
        passwordHash: 'scrypt$00$00',
        role: 'ADMIN',
      },
    });
    actor = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: null,
      role: user.role,
    };
  });

  beforeEach(async () => {
    const product = await prisma.product.create({
      data: {
        sku: `TEST-MOV-${stamp}-${Math.round(Math.random() * 1e6)}`,
        name: 'Pieza de prueba',
        slug: `pieza-prueba-${stamp}-${Math.round(Math.random() * 1e6)}`,
        cost: 1,
        price: 2,
        stock: 1,
      },
    });
    productId = product.id;
  });

  afterAll(async () => {
    const products = await prisma.product.findMany({
      where: { sku: { startsWith: `TEST-MOV-${stamp}` } },
      select: { id: true },
    });
    const ids = products.map((p) => p.id);
    await prisma.stockMovement.deleteMany({
      where: { productId: { in: ids } },
    });
    await prisma.auditLog.deleteMany({ where: { userId: actor.id } });
    await prisma.product.deleteMany({ where: { id: { in: ids } } });
    await prisma.user.delete({ where: { id: actor.id } });
    await prisma.$disconnect();
  });

  it('dos salidas simultáneas sobre existencia 1: una pasa, la otra recibe 409', async () => {
    const salida = () =>
      service.register(actor, productId, {
        type: 'SALIDA',
        reason: 'VENTA',
        quantity: 1,
      });

    const results = await Promise.allSettled([salida(), salida()]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected');
    expect((rejected as PromiseRejectedResult).reason.message).toBe(
      'Solo hay 0 piezas',
    );
    const product = await prisma.product.findUnique({
      where: { id: productId },
    });
    expect(product?.stock).toBe(0);
    expect(
      await prisma.stockMovement.count({
        where: { productId, type: 'SALIDA' },
      }),
    ).toBe(1);
  });

  it('lector: si una salida del lote no alcanza, no se registra ninguna', async () => {
    const other = await prisma.product.create({
      data: {
        sku: `TEST-MOV-${stamp}-B${Math.round(Math.random() * 1e6)}`,
        name: 'Otra pieza de prueba',
        slug: `otra-pieza-${stamp}-${Math.round(Math.random() * 1e6)}`,
        cost: 1,
        price: 2,
        stock: 5,
      },
    });

    await expect(
      service.registerBatch(actor, {
        type: 'SALIDA',
        reason: 'VENTA',
        items: [
          { productId: other.id, quantity: 2 },
          { productId, quantity: 3 },
        ],
      }),
    ).rejects.toThrow('Solo hay 1 pieza de Pieza de prueba');

    const after = await prisma.product.findUnique({ where: { id: other.id } });
    expect(after?.stock).toBe(5);
    expect(
      await prisma.stockMovement.count({ where: { productId: other.id } }),
    ).toBe(0);
  });

  it('si la auditoría falla, no queda movimiento ni cambia la existencia', async () => {
    const failingAudit = {
      record: () => Promise.reject(new Error('falla la auditoría')),
    } as unknown as AuditService;
    const broken = new MovementsService(prisma, failingAudit);

    await expect(
      broken.register(actor, productId, {
        type: 'ENTRADA',
        reason: 'COMPRA',
        quantity: 5,
      }),
    ).rejects.toThrow('falla la auditoría');

    const product = await prisma.product.findUnique({
      where: { id: productId },
    });
    expect(product?.stock).toBe(1);
    expect(await prisma.stockMovement.count({ where: { productId } })).toBe(0);
  });
});
