import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiGet, type Paginated } from '../../api/client'

export type AuditGroup =
  | 'logins'
  | 'users'
  | 'products'
  | 'movements'
  | 'categories'
  | 'payroll'

export interface AuditEntry {
  id: number
  action: string
  entityType: string
  entityId: number | null
  summary: string
  changes: Record<string, { from: unknown; to: unknown }> | null
  createdAt: string
  user: { id: number; name: string; email: string }
}

export interface AuditFilters {
  userId?: string
  group?: AuditGroup
  from?: string
  to?: string
  page?: number
}

export const GROUP_LABEL: Record<AuditGroup, string> = {
  logins: 'Inicios de sesión',
  users: 'Usuarios',
  products: 'Productos',
  movements: 'Movimientos de stock',
  categories: 'Categorías',
  payroll: 'Nómina y empleados',
}

export function useAudit(filters: AuditFilters) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, String(value))
  }
  params.set('limit', '25')
  return useQuery({
    queryKey: ['admin', 'audit', filters],
    queryFn: () => apiGet<Paginated<AuditEntry>>(`/admin/audit?${params}`),
    placeholderData: keepPreviousData,
  })
}
