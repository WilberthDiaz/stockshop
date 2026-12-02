import { Test } from '@nestjs/testing';
import { AuditService } from '../audit/audit.service';
import { SessionUser } from '../auth/session-user';
import { PrismaService } from '../prisma/prisma.service';
import { CategoriesService } from './categories.service';

describe('CategoriesService (auditoría)', () => {
  let service: CategoriesService;
  const maria: SessionUser = {
    id: 2,
    name: 'María',
    email: 'maria@taller.com',
    phone: null,
    role: 'ADMIN',
  };
  const lavadoras = {
    id: 3,
    name: 'Lavadoras',
    slug: 'lavadoras',
    description: null,
    _count: { products: 2 },
  };
  const prisma: Record<string, any> = {
    category: {
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      findUnique: jest.fn(),
    },
    $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(prisma)),
  };
  const audit = { record: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.category.findUnique.mockResolvedValue(lavadoras);
    prisma.category.create.mockImplementation(({ data }: { data: object }) => ({
      id: 3,
      ...data,
    }));
    prisma.category.update.mockImplementation(({ data }: { data: object }) => ({
      ...lavadoras,
      ...data,
    }));
    const module = await Test.createTestingModule({
      providers: [
        CategoriesService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: audit },
      ],
    }).compile();
    service = module.get(CategoriesService);
  });

  it('crear audita CATEGORY_CREATED', async () => {
    await service.create(maria, { name: 'Lavadoras' });
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        userId: 2,
        action: 'CATEGORY_CREATED',
        entityType: 'category',
        entityId: 3,
        summary: 'Creó la categoría Lavadoras',
      }),
    );
  });

  it('editar audita CATEGORY_UPDATED con el cambio de nombre', async () => {
    await service.update(maria, 3, { name: 'Lavadoras y centros de lavado' });
    expect(audit.record.mock.calls[0][1]).toMatchObject({
      action: 'CATEGORY_UPDATED',
      summary: 'Editó la categoría Lavadoras y centros de lavado',
      changes: {
        name: { from: 'Lavadoras', to: 'Lavadoras y centros de lavado' },
      },
    });
  });

  it('borrar audita cuántos productos quedaron sin categoría', async () => {
    await service.remove(maria, 3);
    expect(prisma.category.delete).toHaveBeenCalledWith({ where: { id: 3 } });
    expect(audit.record.mock.calls[0][1]).toMatchObject({
      action: 'CATEGORY_DELETED',
      summary:
        'Borró la categoría Lavadoras (2 productos quedaron sin categoría)',
    });
  });
});
