import { Injectable } from '@nestjs/common';
import { pageArgs, paginate } from '../common/pagination';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditAction } from './audit.service';
import { AuditGroup, AuditQueryDto } from './dto/audit-query.dto';

// Cada filtro de la pantalla junta varias acciones
const ACTIONS_BY_GROUP: Record<AuditGroup, AuditAction[]> = {
  logins: ['LOGIN'],
  users: [
    'USER_CREATED',
    'USER_UPDATED',
    'USER_DEACTIVATED',
    'USER_PASSWORD_RESET',
    'USER_DELETED',
  ],
  products: ['PRODUCT_CREATED', 'PRODUCT_UPDATED', 'PRODUCT_DELETED'],
  movements: ['STOCK_MOVEMENT'],
  categories: ['CATEGORY_CREATED', 'CATEGORY_UPDATED', 'CATEGORY_DELETED'],
  payroll: [
    'EMPLOYEE_CREATED',
    'EMPLOYEE_UPDATED',
    'PAYROLL_WEEK_CREATED',
    'PAYROLL_WEEK_CLOSED',
    'PAYROLL_WEEK_REOPENED',
    'PAYROLL_LINE_UPDATED',
  ],
};

// El taller está en México (UTC-6, sin horario de verano desde 2022):
// "el 1 de diciembre" va de las 00:00 a las 24:00 de ese día en México.
const MX_OFFSET = '-06:00';
const startOfDay = (day: string) => new Date(`${day}T00:00:00${MX_OFFSET}`);
const nextDay = (day: string) => {
  const date = startOfDay(day);
  date.setUTCDate(date.getUTCDate() + 1);
  return date;
};

// Lectura de la bitácora (la escritura vive en AuditService)
@Injectable()
export class AuditQueryService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: AuditQueryDto) {
    const where: Prisma.AuditLogWhereInput = {
      userId: query.userId,
      ...(query.group && { action: { in: ACTIONS_BY_GROUP[query.group] } }),
      ...(query.productId && {
        entityType: 'product',
        entityId: query.productId,
      }),
      ...((query.from || query.to) && {
        createdAt: {
          ...(query.from && { gte: startOfDay(query.from) }),
          ...(query.to && { lt: nextDay(query.to) }),
        },
      }),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: { user: { select: { id: true, name: true, email: true } } },
        ...pageArgs(query),
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return paginate(data, total, query);
  }
}
