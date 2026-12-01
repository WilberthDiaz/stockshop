import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { AuditQueryService } from './audit-query.service';
import { AuditQueryDto } from './dto/audit-query.dto';

describe('AuditQueryService', () => {
  let service: AuditQueryService;
  const prisma = {
    auditLog: { findMany: jest.fn(), count: jest.fn() },
    $transaction: jest.fn((queries: unknown[]) => Promise.all(queries)),
  };

  const query = (values: Partial<AuditQueryDto>) =>
    Object.assign(new AuditQueryDto(), values);
  const where = () => prisma.auditLog.findMany.mock.calls[0][0].where;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.auditLog.findMany.mockResolvedValue([]);
    prisma.auditLog.count.mockResolvedValue(0);
    const module = await Test.createTestingModule({
      providers: [
        AuditQueryService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(AuditQueryService);
  });

  it('filtra por usuario y por grupo de acciones', async () => {
    await service.findAll(query({ userId: 3, group: 'movements' }));
    expect(where()).toMatchObject({
      userId: 3,
      action: { in: ['STOCK_MOVEMENT'] },
    });
  });

  it('el grupo "products" junta alta, edición y borrado', async () => {
    await service.findAll(query({ group: 'products' }));
    expect(where().action).toEqual({
      in: ['PRODUCT_CREATED', 'PRODUCT_UPDATED', 'PRODUCT_DELETED'],
    });
  });

  it('las fechas van en hora de México y "hasta" incluye todo ese día', async () => {
    await service.findAll(query({ from: '2026-12-01', to: '2026-12-01' }));
    expect(where().createdAt).toEqual({
      gte: new Date('2026-12-01T00:00:00-06:00'),
      lt: new Date('2026-12-02T00:00:00-06:00'),
    });
  });

  it('productId filtra lo hecho sobre ese producto', async () => {
    await service.findAll(query({ productId: 7 }));
    expect(where()).toMatchObject({ entityType: 'product', entityId: 7 });
  });

  it('lo más reciente primero, con quién lo hizo', async () => {
    await service.findAll(query({}));
    const args = prisma.auditLog.findMany.mock.calls[0][0];
    expect(args.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
    expect(args.include).toEqual({
      user: { select: { id: true, name: true, email: true } },
    });
  });
});
