import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AuditService } from '../audit/audit.service';
import { SessionUser } from '../auth/session-user';
import { PrismaService } from '../prisma/prisma.service';
import { MovementsService } from './movements.service';

describe('MovementsService.register', () => {
  let service: MovementsService;
  const maria: SessionUser = {
    id: 2,
    name: 'María',
    email: 'maria@taller.com',
    phone: null,
    role: 'ADMIN',
  };
  // La transacción: $queryRaw es el SELECT … FOR UPDATE que bloquea la fila
  const tx = {
    $queryRaw: jest.fn(),
    product: { update: jest.fn() },
    stockMovement: { create: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const audit = { record: jest.fn() };

  const lockedProduct = (stock: number) => [
    { id: 1, name: 'Compresor', stock },
  ];

  beforeEach(async () => {
    jest.clearAllMocks();
    tx.stockMovement.create.mockImplementation(({ data }) => ({
      id: 10,
      createdAt: new Date(),
      ...data,
      user: { id: maria.id, name: maria.name },
    }));
    const module = await Test.createTestingModule({
      providers: [
        MovementsService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: audit },
      ],
    }).compile();
    service = module.get(MovementsService);
  });

  it('404 si el producto no existe', async () => {
    tx.$queryRaw.mockResolvedValue([]);
    await expect(
      service.register(maria, 99, {
        type: 'ENTRADA',
        reason: 'COMPRA',
        quantity: 1,
      }),
    ).rejects.toThrow(new NotFoundException('El producto 99 no existe'));
  });

  it('409 "Solo hay 2 piezas" si la salida es mayor; no toca nada', async () => {
    tx.$queryRaw.mockResolvedValue(lockedProduct(2));
    await expect(
      service.register(maria, 1, {
        type: 'SALIDA',
        reason: 'VENTA',
        quantity: 3,
      }),
    ).rejects.toThrow(new ConflictException('Solo hay 2 piezas'));
    expect(tx.product.update).not.toHaveBeenCalled();
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('"Solo hay 1 pieza" en singular', async () => {
    tx.$queryRaw.mockResolvedValue(lockedProduct(1));
    await expect(
      service.register(maria, 1, {
        type: 'SALIDA',
        reason: 'VENTA',
        quantity: 2,
      }),
    ).rejects.toThrow(new ConflictException('Solo hay 1 pieza'));
  });

  it('salida: baja la existencia, guarda antes/después y audita', async () => {
    tx.$queryRaw.mockResolvedValue(lockedProduct(5));
    await service.register(maria, 1, {
      type: 'SALIDA',
      reason: 'USO_REPARACION',
      quantity: 1,
      note: 'Reparación refri Mabe, Sr. Pérez',
    });

    expect(tx.product.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { stock: 4 },
    });
    expect(tx.stockMovement.create.mock.calls[0][0].data).toMatchObject({
      productId: 1,
      type: 'SALIDA',
      reason: 'USO_REPARACION',
      quantity: -1,
      stockBefore: 5,
      stockAfter: 4,
      note: 'Reparación refri Mabe, Sr. Pérez',
      userId: 2,
    });
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        userId: 2,
        action: 'STOCK_MOVEMENT',
        entityType: 'product',
        entityId: 1,
        summary:
          'Salida de 1 · Compresor (Uso en reparación: Reparación refri Mabe, Sr. Pérez)',
        changes: { stock: { from: 5, to: 4 } },
      }),
    );
  });

  it('entrada sin nota: summary solo con el motivo', async () => {
    tx.$queryRaw.mockResolvedValue(lockedProduct(2));
    await service.register(maria, 1, {
      type: 'ENTRADA',
      reason: 'COMPRA',
      quantity: 3,
    });
    expect(audit.record.mock.calls[0][1].summary).toBe(
      'Entrada de 3 · Compresor (Compra a proveedor)',
    );
  });

  it('el ajuste usa la existencia bloqueada, no la que vio el usuario', async () => {
    tx.$queryRaw.mockResolvedValue(lockedProduct(7));
    await service.register(maria, 1, {
      type: 'AJUSTE',
      reason: 'CONTEO_FISICO',
      countedStock: 4,
      note: 'Conteo de diciembre',
    });
    expect(tx.stockMovement.create.mock.calls[0][0].data).toMatchObject({
      quantity: -3,
      stockBefore: 7,
      stockAfter: 4,
    });
    expect(audit.record.mock.calls[0][1].summary).toBe(
      'Ajuste de -3 · Compresor (Conteo físico: Conteo de diciembre)',
    );
  });
});

describe('MovementsService.findByProduct', () => {
  it('404 si el producto no existe (no una lista vacía)', async () => {
    const prisma = {
      product: { findUnique: jest.fn().mockResolvedValue(null) },
      stockMovement: { findMany: jest.fn(), count: jest.fn() },
      $transaction: jest.fn(),
    };
    const service = new MovementsService(
      prisma as unknown as PrismaService,
      { record: jest.fn() } as unknown as AuditService,
    );
    await expect(
      service.findByProduct(999, { page: 1, limit: 10 }),
    ).rejects.toThrow(new NotFoundException('El producto 999 no existe'));
  });
});

describe('MovementsService.registerBatch (lector: varias piezas a la vez)', () => {
  const maria: SessionUser = {
    id: 2,
    name: 'María',
    email: 'maria@taller.com',
    phone: null,
    role: 'ADMIN',
  };
  const stock: Record<number, { name: string; stock: number }> = {
    1: { name: 'Compresor', stock: 5 },
    2: { name: 'Relay', stock: 1 },
  };
  const tx = {
    // Devuelve la fila según el id que se bloquea (el 2.º valor de la plantilla)
    $queryRaw: jest.fn((_parts: TemplateStringsArray, id: number) =>
      Promise.resolve(stock[id] ? [{ id, ...stock[id] }] : []),
    ),
    product: { update: jest.fn() },
    stockMovement: { create: jest.fn().mockResolvedValue({ id: 1 }) },
  };
  const prisma = {
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const audit = { record: jest.fn() };
  const service = new MovementsService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('registra todos los renglones en UNA transacción, una auditoría por renglón', async () => {
    await service.registerBatch(maria, {
      type: 'ENTRADA',
      reason: 'COMPRA',
      note: 'Factura A-123',
      items: [
        { productId: 2, quantity: 3 },
        { productId: 1, quantity: 2 },
      ],
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.stockMovement.create).toHaveBeenCalledTimes(2);
    expect(audit.record).toHaveBeenCalledTimes(2);
    // Se bloquean en orden de id (evita que dos recepciones se esperen entre sí)
    expect(tx.$queryRaw.mock.calls.map((c) => c[1])).toEqual([1, 2]);
  });

  it('junta el mismo producto escaneado varias veces', async () => {
    await service.registerBatch(maria, {
      type: 'ENTRADA',
      reason: 'COMPRA',
      items: [
        { productId: 1, quantity: 1 },
        { productId: 1, quantity: 2 },
      ],
    });
    expect(tx.stockMovement.create).toHaveBeenCalledTimes(1);
    expect(tx.stockMovement.create.mock.calls[0][0].data.quantity).toBe(3);
  });

  it('si una salida no alcanza, 409 con el nombre de la pieza', async () => {
    await expect(
      service.registerBatch(maria, {
        type: 'SALIDA',
        reason: 'VENTA',
        items: [
          { productId: 1, quantity: 1 },
          { productId: 2, quantity: 2 },
        ],
      }),
    ).rejects.toThrow(new ConflictException('Solo hay 1 pieza de Relay'));
  });

  it('valida motivo y nota igual que un movimiento suelto', async () => {
    await expect(
      service.registerBatch(maria, {
        type: 'SALIDA',
        reason: 'USO_REPARACION',
        items: [{ productId: 1, quantity: 1 }],
      }),
    ).rejects.toThrow('Escribe una nota para este motivo');
  });
});
