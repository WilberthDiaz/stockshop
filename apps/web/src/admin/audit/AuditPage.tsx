import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { formatPrice } from '../../lib/format'
import { useUsers } from '../users/users-api'
import { type AuditEntry, type AuditGroup, GROUP_LABEL, useAudit } from './audit-api'

const dateFormat = new Intl.DateTimeFormat('es-MX', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

// Etiqueta corta por acción, para leer la lista de un vistazo
function actionTag(action: string): { label: string; tone: string } {
  if (action === 'LOGIN') return { label: 'Sesión', tone: 'off' }
  if (action === 'STOCK_MOVEMENT') return { label: 'Movimiento', tone: 'move' }
  if (action.startsWith('PRODUCT_')) return { label: 'Producto', tone: 'soft' }
  if (action.startsWith('CATEGORY_')) return { label: 'Categoría', tone: 'soft' }
  if (action.startsWith('PAYROLL_') || action.startsWith('EMPLOYEE_')) {
    return { label: 'Nómina', tone: 'move' }
  }
  if (action === 'USER_DELETED' || action === 'USER_DEACTIVATED') {
    return { label: 'Usuarios', tone: 'danger' }
  }
  return { label: 'Usuarios', tone: 'soft' }
}

const FIELD_LABEL: Record<string, string> = {
  price: 'Precio',
  cost: 'Costo',
  stock: 'Existencia',
  minStock: 'Stock mínimo',
  name: 'Nombre',
  sku: 'SKU',
  slug: 'Slug',
  status: 'Estado',
  description: 'Descripción',
  imageUrl: 'Imagen',
  categoryId: 'Categoría (id)',
  specs: 'Ficha técnica',
  role: 'Rol',
  isActive: 'Activo',
  // Nómina y empleados
  position: 'Cargo',
  weeklySalary: 'Salario semanal',
  dailySalary: 'Salario diario',
  overtimeRate: 'Pago por minuto extra',
  lateRate: 'Descuento por minuto de retardo',
  absenceCost: 'Descuento por falta',
  active: 'Activo',
  notWorked: 'No trabajó',
  days: 'Días',
  overtimeMinutes: 'Minutos extra',
  bonus: 'Bono',
  proportionalPay: 'Pago proporcional',
  lateMinutes: 'Minutos de retardo',
  absences: 'Faltas',
  advance: 'Anticipo',
  imss: 'IMSS',
  isr: 'ISR',
  comments: 'Comentarios',
}

const VALUE_LABEL: Record<string, string> = {
  PUBLISHED: 'Publicado',
  DRAFT: 'Borrador',
  ARCHIVED: 'Archivado',
  SUPERADMIN: 'Superusuario',
  ADMIN: 'Admin',
}

const MONEY_FIELDS = [
  'price',
  'cost',
  'weeklySalary',
  'dailySalary',
  'absenceCost',
  'bonus',
  'proportionalPay',
  'advance',
  'imss',
  'isr',
]

// "Precio: $90.00 → $95.00"
function describeValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '(vacío)'
  // Montos de producto y nómina llegan como texto en pesos ("547.92")
  if (MONEY_FIELDS.includes(field)) return formatPrice(String(value))
  if (field === 'overtimeRate' || field === 'lateRate') return `$${String(value)}/min`
  if (field === 'specs') return 'actualizada'
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  return VALUE_LABEL[String(value)] ?? String(value)
}

export function AuditPage() {
  const [params, setParams] = useSearchParams()
  const filters = {
    userId: params.get('userId') ?? undefined,
    group: (params.get('group') as AuditGroup | null) ?? undefined,
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
    page: Number(params.get('page') ?? 1),
  }
  const { data: users } = useUsers()
  const { data, isPending, isError, error, isFetching } = useAudit(filters)

  function setFilter(name: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    next.delete('page')
    setParams(next, { replace: true })
  }

  function goToPage(page: number) {
    const next = new URLSearchParams(params)
    next.set('page', String(page))
    setParams(next)
  }

  const meta = data?.meta

  return (
    <>
      <header className="admin-page__head">
        <div>
          <h1 className="admin-page__title">Auditoría</h1>
          <p className="admin-page__lead">
            Todo lo que hizo cada persona en el panel: altas, cambios, entradas y salidas.
            No se puede editar ni borrar.
          </p>
        </div>
      </header>

      <div className="filters">
        <label className="filters__select">
          <span>Usuario</span>
          <select
            className="field__input"
            value={filters.userId ?? ''}
            onChange={(event) => setFilter('userId', event.target.value)}
          >
            <option value="">Todos</option>
            {users?.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </select>
        </label>
        <label className="filters__select">
          <span>Acción</span>
          <select
            className="field__input"
            value={filters.group ?? ''}
            onChange={(event) => setFilter('group', event.target.value)}
          >
            <option value="">Todas</option>
            {Object.entries(GROUP_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="filters__select">
          <span>Desde</span>
          <input
            type="date"
            className="field__input"
            value={filters.from ?? ''}
            onChange={(event) => setFilter('from', event.target.value)}
          />
        </label>
        <label className="filters__select">
          <span>Hasta</span>
          <input
            type="date"
            className="field__input"
            value={filters.to ?? ''}
            onChange={(event) => setFilter('to', event.target.value)}
          />
        </label>
      </div>

      <section className="panel panel--flush" aria-label="Registro de actividad">
        {isPending && <p className="panel__note panel__pad">Cargando…</p>}
        {isError && (
          <p className="form-error panel__pad" role="alert">
            {error.message}
          </p>
        )}
        {data && data.data.length === 0 && (
          <p className="panel__note panel__pad">No hay actividad con estos filtros.</p>
        )}
        {data && data.data.length > 0 && (
          <ol className="audit-list" aria-busy={isFetching}>
            {data.data.map((entry) => (
              <AuditItem key={entry.id} entry={entry} />
            ))}
          </ol>
        )}
        {meta && meta.total > 0 && (
          <footer className="pager">
            <span>
              {meta.total} {meta.total === 1 ? 'registro' : 'registros'} · página {meta.page} de{' '}
              {meta.totalPages}
            </span>
            <div className="pager__buttons">
              <button
                type="button"
                className="btn btn--small"
                disabled={meta.page <= 1}
                onClick={() => goToPage(meta.page - 1)}
              >
                Más recientes
              </button>
              <button
                type="button"
                className="btn btn--small btn--dark"
                disabled={meta.page >= meta.totalPages}
                onClick={() => goToPage(meta.page + 1)}
              >
                Más antiguos
              </button>
            </div>
          </footer>
        )}
      </section>
    </>
  )
}

function AuditItem({ entry }: { entry: AuditEntry }) {
  const [open, setOpen] = useState(false)
  const tag = actionTag(entry.action)
  const changes = entry.changes ? Object.entries(entry.changes) : []

  return (
    <li className="audit-item">
      <time className="audit-item__time" dateTime={entry.createdAt}>
        {dateFormat.format(new Date(entry.createdAt))}
      </time>
      <span className="audit-item__user">{entry.user.name}</span>
      <span className={`badge badge--${tag.tone} audit-item__tag`}>{tag.label}</span>
      <span className="audit-item__summary">{entry.summary}</span>
      {changes.length > 0 && (
        <button
          type="button"
          className="btn btn--small audit-item__toggle"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? 'Ocultar cambios' : 'Ver cambios'}
        </button>
      )}
      {open && (
        <ul className="audit-item__changes">
          {changes.map(([field, { from, to }]) => (
            <li key={field}>
              <strong>{FIELD_LABEL[field] ?? field}:</strong> {describeValue(field, from)} →{' '}
              {describeValue(field, to)}
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}
