import { ConflictException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SessionUser } from '../auth/session-user';
import { PrismaService } from '../prisma/prisma.service';
import { CreateServiceDto } from './dto/create-service.dto';
import { ServicesService } from './services.service';

describe('ServicesService (catálogo de servicios)', () => {
  const maria: SessionUser = {
    id: 2,
    name: 'María',
    email: 'maria@taller.com',
    phone: null,
    role: 'ADMIN',
  };
  const lavado = {
    id: 5,
    name: 'Lavado de minisplit',
    slug: 'lavado-de-minisplit',
    description: 'Lavado a presión',
    icon: 'minisplit',
    priceFrom: null,
    visible: true,
    sortOrder: 5,
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const prisma: Record<string, any> = {
    service: {
      create: jest.fn(),
      update: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(prisma)),
  };
  const audit = { record: jest.fn() };
  const service = new ServicesService(
    prisma as unknown as PrismaService,
    audit as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.service.findFirst.mockResolvedValue(null);
    prisma.service.findUnique.mockResolvedValue(lavado);
    prisma.service.create.mockImplementation(({ data }: { data: object }) => ({
      id: 5,
      ...data,
    }));
    prisma.service.update.mockImplementation(({ data }: { data: object }) => ({
      ...lavado,
      ...data,
    }));
  });

  it('agregar genera el slug y audita "Agregó el servicio …"', async () => {
    await service.create(maria, {
      name: 'Lavado de minisplit',
      description: 'Lavado a presión',
      icon: 'minisplit',
    });
    expect(prisma.service.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ slug: 'lavado-de-minisplit' }),
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        userId: 2,
        action: 'SERVICE_CREATED',
        entityType: 'service',
        summary: 'Agregó el servicio Lavado de minisplit',
      }),
    );
  });

  it('un nombre repetido (sin importar mayúsculas) responde 409 claro', async () => {
    prisma.service.findFirst.mockResolvedValue(lavado);
    await expect(
      service.create(maria, {
        name: 'lavado de MINISPLIT',
        description: 'x',
        icon: 'minisplit',
      }),
    ).rejects.toThrow(
      new ConflictException('Ya existe un servicio con ese nombre'),
    );
    expect(prisma.service.create).not.toHaveBeenCalled();
  });

  it('ocultar audita SERVICE_UPDATED con el cambio', async () => {
    await service.update(maria, 5, { visible: false });
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        action: 'SERVICE_UPDATED',
        entityId: 5,
        summary: 'Ocultó el servicio Lavado de minisplit',
        changes: { visible: { from: true, to: false } },
      }),
    );
  });

  it('editar uno que no existe responde 404', async () => {
    prisma.service.findUnique.mockResolvedValue(null);
    await expect(service.update(maria, 99, { visible: false })).rejects.toThrow(
      new NotFoundException('El servicio 99 no existe'),
    );
  });

  it('la lista pública solo trae los visibles, en su orden', async () => {
    prisma.service.findMany.mockResolvedValue([]);
    await service.findVisible();
    expect(prisma.service.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { visible: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
    );
  });

  it('el icono debe ser uno de la lista', async () => {
    const dto = plainToInstance(CreateServiceDto, {
      name: 'X',
      description: 'Y',
      icon: 'cohete',
    });
    const errors = await validate(dto);
    expect(errors.map((e) => e.property)).toContain('icon');
  });

  it('el precio "desde" acepta "650" o "650.50", o null para quitarlo', async () => {
    for (const priceFrom of ['650', '650.50', null]) {
      const dto = plainToInstance(CreateServiceDto, {
        name: 'X',
        description: 'Y',
        icon: 'llave',
        priceFrom,
      });
      expect(await validate(dto)).toHaveLength(0);
    }
    const bad = plainToInstance(CreateServiceDto, {
      name: 'X',
      description: 'Y',
      icon: 'llave',
      priceFrom: '-3',
    });
    expect((await validate(bad)).map((e) => e.property)).toContain('priceFrom');
  });
});
