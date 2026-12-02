import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';

export type AuditAction =
  | 'LOGIN'
  | 'USER_CREATED'
  | 'USER_UPDATED'
  | 'USER_DEACTIVATED'
  | 'USER_PASSWORD_RESET'
  | 'USER_DELETED'
  | 'STOCK_MOVEMENT'
  | 'PRODUCT_CREATED'
  | 'PRODUCT_UPDATED'
  | 'PRODUCT_DELETED'
  | 'CATEGORY_CREATED'
  | 'CATEGORY_UPDATED'
  | 'CATEGORY_DELETED'
  | 'EMPLOYEE_CREATED'
  | 'EMPLOYEE_UPDATED'
  | 'PAYROLL_WEEK_CREATED'
  | 'PAYROLL_WEEK_CLOSED'
  | 'PAYROLL_WEEK_REOPENED'
  | 'PAYROLL_LINE_UPDATED'
  // Servicios: catálogo, registro de clientes y órdenes
  | 'SERVICE_CREATED'
  | 'SERVICE_UPDATED'
  | 'CUSTOMER_REGISTERED'
  | 'SERVICE_ORDER_CREATED'
  | 'SERVICE_ORDER_ASSIGNED'
  | 'SERVICE_ORDER_ADVANCED'
  | 'SERVICE_ORDER_CANCELLED'
  | 'SERVICE_ORDER_NOTE';

export interface AuditEntry {
  userId: number;
  action: AuditAction;
  entityType:
    | 'user'
    | 'product'
    | 'category'
    | 'movement'
    | 'employee'
    | 'payroll'
    | 'service'
    | 'service_order';
  entityId?: number;
  // Texto en español listo para mostrar en la auditoría
  summary: string;
  changes?: Record<string, { from: unknown; to: unknown }>;
}

// Llaves que jamás deben quedar escritas en la bitácora
const SECRET_KEYS = new Set(['passwordHash', 'password']);

@Injectable()
export class AuditService {
  // Recibe el cliente de la transacción (tx) para que la acción y su registro
  // se guarden juntos: si uno falla, no se guarda ninguno.
  async record(tx: Prisma.TransactionClient, entry: AuditEntry): Promise<void> {
    const { changes, ...rest } = entry;
    const safeChanges = Object.fromEntries(
      Object.entries(changes ?? {}).filter(([key]) => !SECRET_KEYS.has(key)),
    );

    await tx.auditLog.create({
      data: {
        ...rest,
        ...(Object.keys(safeChanges).length > 0 && {
          changes: safeChanges as Prisma.InputJsonObject,
        }),
      },
    });
  }
}
