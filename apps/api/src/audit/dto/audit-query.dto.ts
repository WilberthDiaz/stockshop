import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Matches } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination';

export const AUDIT_GROUPS = [
  'logins',
  'users',
  'products',
  'movements',
  'categories',
  'payroll',
] as const;
export type AuditGroup = (typeof AUDIT_GROUPS)[number];

const DAY = /^\d{4}-\d{2}-\d{2}$/;

// GET /admin/audit?userId=3&group=movements&from=2026-12-01&to=2026-12-31&page=1
export class AuditQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  userId?: number;

  @IsOptional()
  @IsIn(AUDIT_GROUPS, { message: 'Tipo de acción inválido' })
  group?: AuditGroup;

  // Lo hecho sobre un producto (altas, ediciones y movimientos)
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  productId?: number;

  // Días en formato AAAA-MM-DD, en hora de México
  @IsOptional()
  @Matches(DAY, { message: 'La fecha "desde" debe ser AAAA-MM-DD' })
  from?: string;

  @IsOptional()
  @Matches(DAY, { message: 'La fecha "hasta" debe ser AAAA-MM-DD' })
  to?: string;
}
