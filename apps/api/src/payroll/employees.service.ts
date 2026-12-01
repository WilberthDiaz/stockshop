import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { SessionUser } from '../auth/session-user';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEmployeeDto, UpdateEmployeeDto } from './dto/employee.dto';
import { centsToText, milliToText } from './money';

// Cómo se muestra cada campo en la auditoría
const AUDIT_FORMAT: Record<string, (value: never) => unknown> = {
  weeklySalary: centsToText,
  dailySalary: centsToText,
  absenceCost: centsToText,
  overtimeRate: milliToText,
  lateRate: milliToText,
};

const FIELDS = [
  'name',
  'position',
  'weeklySalary',
  'dailySalary',
  'overtimeRate',
  'lateRate',
  'absenceCost',
  'curp',
  'socialSecurityNo',
  'active',
] as const;

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  findAll() {
    return this.prisma.employee.findMany({
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
    });
  }

  create(actor: SessionUser, dto: CreateEmployeeDto) {
    return this.prisma.$transaction(async (tx) => {
      const employee = await tx.employee.create({
        data: { ...dto, name: dto.name.trim(), position: dto.position.trim() },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'EMPLOYEE_CREATED',
        entityType: 'employee',
        entityId: employee.id,
        summary: `Dio de alta al empleado ${employee.name} (${employee.position})`,
      });
      return employee;
    });
  }

  async update(actor: SessionUser, id: number, dto: UpdateEmployeeDto) {
    const current = await this.prisma.employee.findUnique({ where: { id } });
    if (!current) {
      throw new NotFoundException(`El empleado ${id} no existe`);
    }

    const changes: Record<string, { from: unknown; to: unknown }> = {};
    for (const field of FIELDS) {
      const next = dto[field];
      if (next === undefined || next === current[field]) continue;
      const show = AUDIT_FORMAT[field] ?? ((v: unknown) => v);
      changes[field] = {
        from: show(current[field] as never),
        to: show(next as never),
      };
    }
    if (Object.keys(changes).length === 0) return current;

    return this.prisma.$transaction(async (tx) => {
      const employee = await tx.employee.update({ where: { id }, data: dto });
      const summary =
        dto.active === false && current.active
          ? `Dio de baja al empleado ${employee.name}`
          : dto.active === true && !current.active
            ? `Reactivó al empleado ${employee.name}`
            : `Editó al empleado ${employee.name}`;
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'EMPLOYEE_UPDATED',
        entityType: 'employee',
        entityId: id,
        summary,
        changes,
      });
      return employee;
    });
  }
}
