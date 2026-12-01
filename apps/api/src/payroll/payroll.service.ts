import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { SessionUser } from '../auth/session-user';
import { PrismaService } from '../prisma/prisma.service';
import { ReceiptSettingsDto, UpdatePayrollLineDto } from './dto/payroll.dto';
import { centsToText, formatMoney, periodLabel } from './money';
import { computeLine } from './payroll-math';

const DAY_MS = 24 * 60 * 60 * 1000;

// Lo que el recibo necesita del empleado (CURP y NSS aunque estén vacíos)
const employeeSelect = {
  id: true,
  name: true,
  position: true,
  curp: true,
  socialSecurityNo: true,
} as const;

// Campos que se capturan; los de dinero se muestran en pesos en la auditoría
const CAPTURE_FIELDS = [
  'notWorked',
  'days',
  'overtimeMinutes',
  'bonus',
  'proportionalPay',
  'lateMinutes',
  'absences',
  'advance',
  'imss',
  'isr',
  'comments',
] as const;
const MONEY_FIELDS = new Set([
  'bonus',
  'proportionalPay',
  'advance',
  'imss',
  'isr',
]);

@Injectable()
export class PayrollService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // Semanas con su total, de la más reciente a la más vieja
  async list() {
    const weeks = await this.prisma.payrollWeek.findMany({
      orderBy: { startDate: 'desc' },
      include: { lines: { select: { netPay: true, notWorked: true } } },
    });
    return weeks.map(({ lines, ...week }) => ({
      ...week,
      period: periodLabel(week.startDate, week.endDate),
      employees: lines.filter((line) => !line.notWorked).length,
      total: lines.reduce((sum, line) => sum + line.netPay, 0),
    }));
  }

  async create(actor: SessionUser, startDate: string) {
    const start = new Date(`${startDate}T00:00:00.000Z`);
    if (Number.isNaN(start.getTime()) || start.getUTCDay() !== 1) {
      throw new BadRequestException('La semana debe empezar en lunes');
    }
    const existing = await this.prisma.payrollWeek.findUnique({
      where: { startDate: start },
    });
    if (existing) {
      throw new ConflictException('Ya existe la nómina de esa semana');
    }
    const end = new Date(start.getTime() + 6 * DAY_MS);

    // Cada fila copia el salario y las tarifas de hoy: si mañana cambian,
    // esta semana no se mueve.
    const employees = await this.prisma.employee.findMany({
      where: { active: true },
      orderBy: { name: 'asc' },
    });
    const lines = employees.map((employee) => {
      const snapshot = {
        weeklySalary: employee.weeklySalary,
        dailySalary: employee.dailySalary,
        overtimeRate: employee.overtimeRate,
        lateRate: employee.lateRate,
        absenceCost: employee.absenceCost,
      };
      return {
        employeeId: employee.id,
        ...snapshot,
        ...computeLine({
          ...snapshot,
          overtimeMinutes: 0,
          bonus: 0,
          proportionalPay: 0,
          lateMinutes: 0,
          absences: 0,
          imss: 0,
          isr: 0,
          advance: 0,
          notWorked: false,
        }),
      };
    });

    return this.prisma.$transaction(async (tx) => {
      const week = await tx.payrollWeek.create({
        data: { startDate: start, endDate: end, lines: { create: lines } },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'PAYROLL_WEEK_CREATED',
        entityType: 'payroll',
        entityId: week.id,
        summary: `Creó la nómina del ${periodLabel(start, end)}`,
      });
      return week;
    });
  }

  async findOne(id: number) {
    const week = await this.prisma.payrollWeek.findUnique({
      where: { id },
      include: {
        lines: {
          include: {
            employee: { select: employeeSelect },
          },
          orderBy: { employee: { name: 'asc' } },
        },
      },
    });
    if (!week) throw new NotFoundException(`La nómina ${id} no existe`);
    return {
      ...week,
      period: periodLabel(week.startDate, week.endDate),
      total: week.lines.reduce((sum, line) => sum + line.netPay, 0),
    };
  }

  async updateLine(
    actor: SessionUser,
    weekId: number,
    lineId: number,
    dto: UpdatePayrollLineDto,
  ) {
    const week = await this.findWeek(weekId);
    if (week.status === 'CLOSED') {
      throw new ConflictException('La semana está cerrada');
    }
    const line = await this.prisma.payrollLine.findUnique({
      where: { id: lineId },
      include: {
        employee: { select: employeeSelect },
      },
    });
    if (!line || line.weekId !== weekId) {
      throw new NotFoundException('Esa fila no es de esta nómina');
    }

    const next = { ...line, ...dto };
    if (dto.comments !== undefined) next.comments = dto.comments.trim() || null;

    const changes: Record<string, { from: unknown; to: unknown }> = {};
    for (const field of CAPTURE_FIELDS) {
      if (dto[field] === undefined || next[field] === line[field]) continue;
      const show = (value: unknown) =>
        MONEY_FIELDS.has(field) ? centsToText(value as number) : value;
      changes[field] = { from: show(line[field]), to: show(next[field]) };
    }
    if (Object.keys(changes).length === 0) return line;

    const totals = computeLine(next);
    const period = periodLabel(week.startDate, week.endDate);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.payrollLine.update({
        where: { id: lineId },
        data: {
          ...Object.fromEntries(
            CAPTURE_FIELDS.map((field) => [field, next[field]]),
          ),
          ...totals,
        },
        include: {
          employee: { select: employeeSelect },
        },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'PAYROLL_LINE_UPDATED',
        entityType: 'payroll',
        entityId: weekId,
        summary: `Capturó la nómina de ${line.employee.name} (${period}): neto ${formatMoney(totals.netPay)}`,
        changes,
      });
      return updated;
    });
  }

  async close(actor: SessionUser, id: number) {
    const week = await this.findWeek(id);
    if (week.status === 'CLOSED') {
      throw new ConflictException('La semana ya está cerrada');
    }
    return this.setStatus(actor, week, 'CLOSED');
  }

  // Solo el superusuario (el controlador lo exige)
  async reopen(actor: SessionUser, id: number) {
    const week = await this.findWeek(id);
    if (week.status === 'OPEN') {
      throw new ConflictException('La semana ya está abierta');
    }
    return this.setStatus(actor, week, 'OPEN');
  }

  getSettings() {
    return this.prisma.receiptSettings.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    });
  }

  saveSettings(dto: ReceiptSettingsDto) {
    const data = {
      businessName: dto.businessName.trim(),
      ownerLine: dto.ownerLine.trim(),
    };
    return this.prisma.receiptSettings.upsert({
      where: { id: 1 },
      update: data,
      create: { id: 1, ...data },
    });
  }

  private async findWeek(id: number) {
    const week = await this.prisma.payrollWeek.findUnique({ where: { id } });
    if (!week) throw new NotFoundException(`La nómina ${id} no existe`);
    return week;
  }

  private setStatus(
    actor: SessionUser,
    week: { id: number; startDate: Date; endDate: Date },
    status: 'OPEN' | 'CLOSED',
  ) {
    const period = periodLabel(week.startDate, week.endDate);
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.payrollWeek.update({
        where: { id: week.id },
        data:
          status === 'CLOSED'
            ? { status, closedAt: new Date(), closedById: actor.id }
            : { status, closedAt: null, closedById: null },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action:
          status === 'CLOSED' ? 'PAYROLL_WEEK_CLOSED' : 'PAYROLL_WEEK_REOPENED',
        entityType: 'payroll',
        entityId: week.id,
        summary:
          status === 'CLOSED'
            ? `Cerró la nómina del ${period}`
            : `Reabrió la nómina del ${period}`,
      });
      return updated;
    });
  }
}
