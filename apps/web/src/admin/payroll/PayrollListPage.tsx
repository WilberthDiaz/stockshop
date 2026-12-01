import { type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { formatPrice } from '../../lib/format'
import { useCreateWeek, usePayrollWeeks } from './payroll-api'

// Lunes de la semana que sigue a la última nómina (o el de esta semana)
function suggestedMonday(lastStart?: string): string {
  const date = lastStart ? new Date(`${lastStart.slice(0, 10)}T00:00:00Z`) : new Date()
  if (lastStart) {
    date.setUTCDate(date.getUTCDate() + 7)
  } else {
    const day = date.getUTCDay() || 7
    date.setUTCDate(date.getUTCDate() - (day - 1))
  }
  return date.toISOString().slice(0, 10)
}

export function PayrollListPage() {
  const navigate = useNavigate()
  const { data: weeks, isPending, isError, error } = usePayrollWeeks()
  const create = useCreateWeek()

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const startDate = String(new FormData(event.currentTarget).get('startDate') ?? '')
    create.mutate(startDate, { onSuccess: (week) => navigate(`/admin/nomina/${week.id}`) })
  }

  return (
    <>
      <header className="admin-page__head">
        <div>
          <h1 className="admin-page__title">Nómina</h1>
          <p className="admin-page__lead">
            Pago semanal. Se captura lo que pasó en la semana y la app calcula el neto y los
            recibos.
          </p>
        </div>
        <div className="admin-page__actions">
          <Link to="/admin/empleados" className="btn">
            Empleados
          </Link>
        </div>
      </header>

      <section className="panel">
        <form className="inline-form" onSubmit={handleCreate}>
          <label className="field">
            <span className="field__label">Nueva semana (el lunes con que empieza)</span>
            <input
              className="field__input"
              type="date"
              name="startDate"
              required
              key={weeks?.[0]?.startDate ?? 'nueva'}
              defaultValue={suggestedMonday(weeks?.[0]?.startDate)}
            />
          </label>
          <button type="submit" className="btn btn--primary" disabled={create.isPending}>
            {create.isPending ? 'Creando…' : 'Crear semana'}
          </button>
        </form>
        {create.isError && (
          <p className="form-error" role="alert">
            {create.error.message}
          </p>
        )}
      </section>

      <section className="panel panel--flush" aria-label="Semanas">
        {isPending && <p className="panel__note panel__pad">Cargando…</p>}
        {isError && (
          <p className="form-error panel__pad" role="alert">
            {error.message}
          </p>
        )}
        {weeks && weeks.length === 0 && (
          <p className="panel__note panel__pad">Todavía no hay semanas.</p>
        )}
        {weeks && weeks.length > 0 && (
          <div className="table-wrap table-wrap--flush">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Periodo</th>
                  <th scope="col">Empleados</th>
                  <th scope="col">Total a pagar</th>
                  <th scope="col">Estado</th>
                  <th scope="col">
                    <span className="visually-hidden">Abrir</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {weeks.map((week) => (
                  <tr key={week.id}>
                    <td className="data-table__strong">{week.period}</td>
                    <td>{week.employees}</td>
                    <td className="data-table__strong">{formatPrice(week.total / 100)}</td>
                    <td>
                      <span className={week.status === 'OPEN' ? 'badge badge--ok' : 'badge badge--off'}>
                        {week.status === 'OPEN' ? 'Abierta' : 'Cerrada'}
                      </span>
                    </td>
                    <td className="data-table__actions">
                      <Link to={`/admin/nomina/${week.id}`} className="btn btn--small">
                        {week.status === 'OPEN' ? 'Capturar' : 'Ver'}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
