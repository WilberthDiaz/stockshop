import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { StoreProductsQueryDto } from './dto/store-products-query.dto';
import { StoreService } from './store.service';

describe('StoreService', () => {
  let service: StoreService;
  const prisma = {
    product: { findMany: jest.fn(), findFirst: jest.fn(), count: jest.fn() },
    $transaction: jest.fn((queries: unknown[]) => Promise.all(queries)),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.product.findMany.mockResolvedValue([]);
    prisma.product.count.mockResolvedValue(0);
    const module = await Test.createTestingModule({
      providers: [StoreService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(StoreService);
  });

  it('nunca pide cost, minStock ni status a la base', async () => {
    await service.findProducts(new StoreProductsQueryDto());

    const { select } = prisma.product.findMany.mock.calls[0][0];
    expect(select).not.toHaveProperty('cost');
    expect(select).not.toHaveProperty('minStock');
    expect(select).not.toHaveProperty('status');
    expect(select).toHaveProperty('price', true);
  });

  it('solo lista productos publicados con stock', async () => {
    await service.findProducts(new StoreProductsQueryDto());

    const { where } = prisma.product.findMany.mock.calls[0][0];
    expect(where).toMatchObject({ status: 'PUBLISHED', stock: { gt: 0 } });
  });

  it('responde 404 si el producto no está disponible', async () => {
    prisma.product.findFirst.mockResolvedValue(null);
    await expect(service.findProduct('no-existe')).rejects.toThrow(
      'Producto no disponible',
    );
  });
});
