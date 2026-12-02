import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AuditService } from '../audit/audit.service';
import { SessionUser } from '../auth/session-user';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminProductsQueryDto } from './dto/admin-products-query.dto';
import { ProductsService } from './products.service';

describe('ProductsService', () => {
  let service: ProductsService;
  const maria: SessionUser = {
    id: 2,
    name: 'María',
    email: 'maria@taller.com',
    phone: null,
    role: 'ADMIN',
  };
  const bimetal = {
    id: 7,
    sku: 'REF-BIM01',
    name: 'Bimetal de deshielo universal',
    slug: 'bimetal-de-deshielo-universal',
    description: null,
    imageUrl: null,
    specs: null,
    cost: new Prisma.Decimal(57),
    price: new Prisma.Decimal(90),
    stock: 25,
    minStock: 5,
    status: 'PUBLISHED',
    categoryId: 1,
    category: { id: 1, name: 'Refrigeradores', slug: 'refrigeradores' },
  };
  const prisma: Record<string, any> = {
    product: {
      create: jest.fn(),
      update: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
      fields: { minStock: 'minStock-field' },
    },
    stockMovement: { create: jest.fn(), count: jest.fn() },
    // Sirve para las dos formas: transacción interactiva y lista de consultas
    $transaction: jest.fn((arg: unknown) =>
      Array.isArray(arg)
        ? Promise.all(arg)
        : (arg as (tx: unknown) => unknown)(prisma),
    ),
  };
  const audit = { record: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.product.create.mockImplementation(({ data }: { data: object }) => ({
      id: 30,
      ...data,
    }));
    prisma.product.update.mockImplementation(({ data }: { data: object }) => ({
      ...bimetal,
      ...data,
    }));
    prisma.product.findUnique.mockResolvedValue(bimetal);
    prisma.product.findMany.mockResolvedValue([]);
    prisma.product.count.mockResolvedValue(0);
    prisma.stockMovement.count.mockResolvedValue(0);
    const module = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: audit },
      ],
    }).compile();
    service = module.get(ProductsService);
  });

  const nuevo = {
    sku: 'REP-088',
    name: 'Capacitor de arranque 88–108 µF',
    cost: 100,
    price: 185,
  };

  it('alta con existencia crea INVENTARIO_INICIAL y audita PRODUCT_CREATED', async () => {
    await service.create(maria, { ...nuevo, stock: 5 });

    expect(prisma.stockMovement.create.mock.calls[0][0].data).toMatchObject({
      productId: 30,
      type: 'ENTRADA',
      reason: 'INVENTARIO_INICIAL',
      quantity: 5,
      stockBefore: 0,
      stockAfter: 5,
      note: 'Alta del producto',
      userId: 2,
    });
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        userId: 2,
        action: 'PRODUCT_CREATED',
        entityType: 'product',
        entityId: 30,
        summary:
          'Dio de alta Capacitor de arranque 88–108 µF (REP-088) con 5 piezas',
      }),
    );
  });

  it('alta con existencia 0 no crea movimiento', async () => {
    await service.create(maria, nuevo);
    expect(prisma.stockMovement.create).not.toHaveBeenCalled();
    expect(audit.record.mock.calls[0][1].summary).toBe(
      'Dio de alta Capacitor de arranque 88–108 µF (REP-088) con 0 piezas',
    );
  });

  it('editar el precio audita el valor anterior y el nuevo como texto', async () => {
    await service.update(maria, bimetal.id, { price: 95 });
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        action: 'PRODUCT_UPDATED',
        entityId: 7,
        summary: 'Editó Bimetal de deshielo universal (REF-BIM01)',
        changes: { price: { from: '90', to: '95' } },
      }),
    );
  });

  it('editar sin cambios reales no escribe ni audita', async () => {
    await service.update(maria, bimetal.id, { price: 90, minStock: 5 });
    expect(prisma.product.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('archivar usa el resumen "Archivó …"', async () => {
    await service.update(maria, bimetal.id, { status: 'ARCHIVED' });
    expect(audit.record.mock.calls[0][1]).toMatchObject({
      summary: 'Archivó Bimetal de deshielo universal (REF-BIM01)',
      changes: { status: { from: 'PUBLISHED', to: 'ARCHIVED' } },
    });
  });

  it('borrar un producto con movimientos responde 409', async () => {
    prisma.stockMovement.count.mockResolvedValue(3);
    await expect(service.remove(maria, bimetal.id)).rejects.toThrow(
      new ConflictException(
        'Este producto tiene movimientos: archívalo en lugar de borrarlo',
      ),
    );
    expect(prisma.product.delete).not.toHaveBeenCalled();
  });

  it('borrar sin movimientos borra y audita PRODUCT_DELETED', async () => {
    await service.remove(maria, bimetal.id);
    expect(prisma.product.delete).toHaveBeenCalledWith({ where: { id: 7 } });
    expect(audit.record.mock.calls[0][1]).toMatchObject({
      action: 'PRODUCT_DELETED',
      summary: 'Borró Bimetal de deshielo universal (REF-BIM01)',
    });
  });

  it('el resumen no cuenta archivados', async () => {
    await service.summary();
    for (const [args] of prisma.product.count.mock.calls) {
      expect(args.where.status).toEqual(
        expect.objectContaining({ not: 'ARCHIVED' }),
      );
    }
    expect(prisma.product.count).toHaveBeenCalledTimes(4);
  });

  it('stock=low filtra 0 < stock <= minStock; stock=out filtra stock = 0', async () => {
    await service.findAll(
      Object.assign(new AdminProductsQueryDto(), { stock: 'low' }),
    );
    expect(prisma.product.findMany.mock.calls[0][0].where.stock).toEqual({
      gt: 0,
      lte: 'minStock-field',
    });

    await service.findAll(
      Object.assign(new AdminProductsQueryDto(), { stock: 'out' }),
    );
    expect(prisma.product.findMany.mock.calls[1][0].where.stock).toEqual(0);
  });
});

describe('ProductsService.lookup (lector de código de barras)', () => {
  const prisma: Record<string, any> = {
    product: { findFirst: jest.fn() },
  };
  const service = new ProductsService(
    prisma as never,
    { record: jest.fn() } as never,
  );

  beforeEach(() => jest.clearAllMocks());

  it('busca por código de barras o por SKU sin importar mayúsculas, sin espacios', async () => {
    prisma.product.findFirst.mockResolvedValue({ id: 7, sku: 'REF-BIM01' });
    await service.lookup('  7501234567890 ');
    expect(prisma.product.findFirst.mock.calls[0][0].where).toEqual({
      OR: [
        { barcode: '7501234567890' },
        { sku: { equals: '7501234567890', mode: 'insensitive' } },
      ],
    });
  });

  it('404 si ningún producto tiene ese código', async () => {
    prisma.product.findFirst.mockResolvedValue(null);
    await expect(service.lookup('XYZ')).rejects.toThrow(
      'No hay ningún producto con el código XYZ',
    );
  });
});

describe('ProductsService.barcodeSvg (etiquetas)', () => {
  const prisma: Record<string, any> = { product: { findUnique: jest.fn() } };
  const service = new ProductsService(
    prisma as never,
    { record: jest.fn() } as never,
  );

  it('dibuja el código de fábrica cuando existe', async () => {
    prisma.product.findUnique.mockResolvedValue({
      id: 7,
      sku: 'REF-BIM01',
      barcode: '7501234567890',
    });
    const svg = await service.barcodeSvg(7);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('7501234567890');
  });

  it('si no tiene código de fábrica, dibuja el SKU', async () => {
    prisma.product.findUnique.mockResolvedValue({
      id: 7,
      sku: 'REF-BIM01',
      barcode: null,
    });
    expect(await service.barcodeSvg(7)).toContain('REF-BIM01');
  });
});
