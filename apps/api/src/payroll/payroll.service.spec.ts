import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AuditService } from '../audit/audit.service';
import { SessionUser } from '../auth/session-user';
import { PrismaService } from '../prisma/prisma.service';
import { EmployeesService } from './employees.service';
import { PayrollService } from './payroll.service';

const maria: SessionUser = {
  id: 2,
  name: 'María',
  email: 'maria@taller.com',
  phone: null,
  role: 'ADMIN',
};

const pablo = {
  id: 11,
  name: 'Empleado B',
  position: 'Técnico',
  weeklySalary: 145208,
  dailySalary: 20744,
  overtimeRate: 830,
  lateRate: 520,
  absenceCost: 0,
  active: true,
};

function mockPrisma() {
  const prisma: Record<string, any> = {
    employee: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    payrollWeek: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    payrollLine: { findUnique: jest.fn(), update: jest.fn() },
    $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(prisma)),
  };
  return prisma;
}

describe('EmployeesService', () => {
  let service: EmployeesService;
  const prisma = mockPrisma();
  const audit = { record: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.employee.findUnique.mockResolvedValue(pablo);
    prisma.employee.update.mockImplementation(({ data }: { data: object }) => ({
      ...pablo,
      ...data,
    }));
    const module = await Test.createTestingModule({
      providers: [
        EmployeesService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: audit },
      ],
    }).compile();
    service = module.get(EmployeesService);
  });

  it('cambiar el salario audita el antes y después en pesos', async () => {
    await service.update(maria, pablo.id, {
      weeklySalary: 150000,
      overtimeRate: 900,
    });
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        action: 'EMPLOYEE_UPDATED',
        entityType: 'employee',
        entityId: 11,
        summary: 'Editó al empleado Empleado B',
        changes: {
          weeklySalary: { from: '1452.08', to: '1500.00' },
          overtimeRate: { from: '0.830', to: '0.900' },
        },
      }),
    );
  });

  it('dar de baja usa su propio resumen', async () => {
    await service.update(maria, pablo.id, { active: false });
    expect(audit.record.mock.calls[0][1].summary).toBe(
      'Dio de baja al empleado Empleado B',
    );
  });
});

describe('PayrollService', () => {
  let service: PayrollService;
  const prisma = mockPrisma();
  const audit = { record: jest.fn() };
  const openWeek = {
    id: 5,
    startDate: new Date('2026-10-26'),
    endDate: new Date('2026-11-01'),
    status: 'OPEN',
  };
  const line = {
    id: 40,
    weekId: 5,
    employeeId: 11,
    employee: { id: 11, name: 'Empleado B', position: 'Técnico' },
    weeklySalary: 145208,
    dailySalary: 20744,
    overtimeRate: 830,
    lateRate: 520,
    absenceCost: 0,
    notWorked: false,
    days: 7,
    overtimeMinutes: 710,
    bonus: 34792,
    proportionalPay: 0,
    lateMinutes: 32,
    absences: 1,
    advance: 0,
    imss: 0,
    isr: 0,
    comments: null,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.payrollWeek.findUnique.mockResolvedValue(openWeek);
    prisma.payrollWeek.create.mockImplementation(
      ({ data }: { data: object }) => ({
        id: 5,
        ...data,
      }),
    );
    prisma.payrollLine.findUnique.mockResolvedValue(line);
    prisma.payrollLine.update.mockImplementation(
      ({ data }: { data: object }) => ({
        ...line,
        ...data,
      }),
    );
    prisma.employee.findMany.mockResolvedValue([pablo]);
    const module = await Test.createTestingModule({
      providers: [
        PayrollService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: audit },
      ],
    }).compile();
    service = module.get(PayrollService);
  });

  it('400 si la semana no empieza en lunes', async () => {
    await expect(service.create(maria, '2026-10-27')).rejects.toThrow(
      new BadRequestException('La semana debe empezar en lunes'),
    );
  });

  it('409 si ya existe la nómina de esa semana', async () => {
    await expect(service.create(maria, '2026-10-26')).rejects.toThrow(
      new ConflictException('Ya existe la nómina de esa semana'),
    );
  });

  it('crear la semana copia salario y tarifas de cada empleado activo', async () => {
    prisma.payrollWeek.findUnique.mockResolvedValue(null);
    await service.create(maria, '2026-10-26');

    const { data } = prisma.payrollWeek.create.mock.calls[0][0];
    expect(data.startDate).toEqual(new Date('2026-10-26T00:00:00.000Z'));
    expect(data.endDate).toEqual(new Date('2026-11-01T00:00:00.000Z'));
    expect(data.lines.create[0]).toMatchObject({
      employeeId: 11,
      weeklySalary: 145208,
      overtimeRate: 830,
      lateRate: 520,
      totalPerceptions: 145208,
      netPay: 145208,
    });
    expect(prisma.employee.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { active: true } }),
    );
    expect(audit.record.mock.calls[0][1]).toMatchObject({
      action: 'PAYROLL_WEEK_CREATED',
      summary: 'Creó la nómina del 26 oct al 1 nov 2026',
    });
  });

  it('409 al capturar en una semana cerrada', async () => {
    prisma.payrollWeek.findUnique.mockResolvedValue({
      ...openWeek,
      status: 'CLOSED',
    });
    await expect(
      service.updateLine(maria, 5, 40, { bonus: 54792 }),
    ).rejects.toThrow(new ConflictException('La semana está cerrada'));
  });

  it('capturar recalcula el neto con las tarifas copiadas y audita el cambio', async () => {
    await service.updateLine(maria, 5, 40, { bonus: 54792 });

    const { data } = prisma.payrollLine.update.mock.calls[0][0];
    expect(data).toMatchObject({
      bonus: 54792,
      overtimePay: 58930,
      lateDeduction: 1664,
      totalPerceptions: 258930,
      netPay: 257266,
    });
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        action: 'PAYROLL_LINE_UPDATED',
        entityType: 'payroll',
        entityId: 5,
        summary:
          'Capturó la nómina de Empleado B (26 oct al 1 nov 2026): neto $2,572.66',
        changes: { bonus: { from: '347.92', to: '547.92' } },
      }),
    );
  });

  it('capturar sin cambios no escribe ni audita', async () => {
    await service.updateLine(maria, 5, 40, { bonus: 34792 });
    expect(prisma.payrollLine.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });
});
