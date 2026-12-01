import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useMe } from '../../auth/auth'
import { formatPrice } from '../../lib/format'
import {
  type LineCapture,
  type PayrollLine,
  usePayrollWeek,
  useSaveLine,
  useSetWeekStatus,
} from './payroll-api'
import { centsToInput, computeLine, toCents } from './payroll-math'

const money = (cents: number) => formatPrice(cents / 100)

export function PayrollWeekPage() {
  const weekId = Number(useParams().id)
  const { data: me } = useMe()
  const { data: week, isPending, isError, error } = usePayrollWeek(weekId)
  const setStatus = useSetWeekStatus(weekId)
  const [confirmClose, setConfirmClose] = useState(false)

  if (isPending) return <p className="panel__note">Cargando…</p>
  if (isError) {
    return (
      <p className="form-error" role="alert">
        {error.message}
      </p>
    )
  }

  const closed = week.status === 'CLOSED'

  return (
    <>
      <header className="admin-page__head">
        <div>
          <Link to="/admin/nomina" className="back-link">
            ← Nómina
          </Link>
          <h1 className="admin-page__title">Semana del {week.period}</h1>
          <p className="admin-page__lead">
            {closed
              ? 'Semana cerrada: ya no se puede cambiar.'
              : 'Escribe lo que pasó con cada empleado y guarda su fila. Los montos van en pesos.'}
          </p>
        </div>
        <div className="admin-page__actions">
          <Link to={`/admin/nomina/${week.id}/recibos`} className="btn">
            Recibos e impresión
          </Link>
          {!closed && (
            <button type="button" className="btn btn--dark" onClick={() => setConfirmClose(true)}>
              Cerrar semana
            </button>
          )}
          {closed && me?.role === 'SUPERADMIN' && (
            <button
              type="button"
              className="btn"
              disabled={setStatus.isPending}
              onClick={() => setStatus.mutate('reopen')}
            >
              Reabrir
            </button>
          )}
        </div>
      </header>

      {confirmClose && (
        <div className="confirm" role="group" aria-label="Cerrar semana">
          <p>
            ¿Cerrar la semana del <strong>{week.period}</strong>? Ya no se podrá cambiar; solo el
            superusuario la puede reabrir. Guarda antes las filas que hayas cambiado.
          </p>
          <div className="confirm__buttons">
            <button
              type="button"
              className="btn btn--danger-solid btn--small"
              disabled={setStatus.isPending}
              onClick={() =>
                setStatus.mutate('close', { onSuccess: () => setConfirmClose(false) })
              }
            >
              Sí, cerrar
            </button>
            <button type="button" className="btn btn--small" onClick={() => setConfirmClose(false)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {setStatus.isError && (
        <p className="form-error" role="alert">
          {setStatus.error.message}
        </p>
      )}

      <section className="panel panel--flush" aria-label="Captura de la semana">
        <div className="table-wrap table-wrap--flush">
          <table className="data-table payroll-table">
            <thead>
              <tr>
                <th scope="col">Empleado</th>
                <th scope="col">No trabajó</th>
                <th scope="col">Días</th>
                <th scope="col">Min. extra</th>
                <th scope="col">Bono $</th>
                <th scope="col">Proporcional $</th>
                <th scope="col">Min. retardo</th>
                <th scope="col">Faltas</th>
                <th scope="col">Anticipo $</th>
                <th scope="col">IMSS $</th>
                <th scope="col">ISR $</th>
                <th scope="col">Neto</th>
                <th scope="col">
                  <span className="visually-hidden">Guardar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {week.lines.map((line) => (
                <PayrollRow key={line.id} line={line} weekId={week.id} closed={closed} />
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={11} className="payroll-table__total-label">
                  Total a pagar
                </td>
                <td className="payroll-table__total">{money(week.total)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </>
  )
}

// Lo que se escribe en la fila (texto, para no pelear con los inputs)
function toDraft(line: PayrollLine) {
  return {
    notWorked: line.notWorked,
    days: String(line.days),
    overtimeMinutes: String(line.overtimeMinutes),
    bonus: centsToInput(line.bonus),
    proportionalPay: centsToInput(line.proportionalPay),
    lateMinutes: String(line.lateMinutes),
    absences: String(line.absences),
    advance: centsToInput(line.advance),
    imss: centsToInput(line.imss),
    isr: centsToInput(line.isr),
  }
}

type Draft = ReturnType<typeof toDraft>

function draftToCapture(draft: Draft): LineCapture {
  const int = (value: string) => Math.max(0, Math.round(Number(value || 0)))
  return {
    notWorked: draft.notWorked,
    days: int(draft.days),
    overtimeMinutes: int(draft.overtimeMinutes),
    bonus: toCents(draft.bonus),
    proportionalPay: toCents(draft.proportionalPay),
    lateMinutes: int(draft.lateMinutes),
    absences: int(draft.absences),
    advance: toCents(draft.advance),
    imss: toCents(draft.imss),
    isr: toCents(draft.isr),
  }
}

function PayrollRow({ line, weekId, closed }: { line: PayrollLine; weekId: number; closed: boolean }) {
  const save = useSaveLine(weekId)
  const [draft, setDraft] = useState<Draft>(() => toDraft(line))
  const [saved, setSaved] = useState(false)

  const capture = draftToCapture(draft)
  // Neto en vivo con la misma fórmula de la API (la API recalcula al guardar)
  const live = computeLine({ ...line, ...capture } as Parameters<typeof computeLine>[0])
  // Se comparan los valores, no el texto: "400" y "400.00" son lo mismo
  const dirty =
    JSON.stringify(capture) !== JSON.stringify(draftToCapture(toDraft(line)))

  function set<K extends keyof Draft>(field: K, value: Draft[K]) {
    setSaved(false)
    setDraft((current) => ({ ...current, [field]: value }))
  }

  function handleSave() {
    save.mutate({ lineId: line.id, capture }, { onSuccess: () => setSaved(true) })
  }

  const number = (field: Exclude<keyof Draft, 'notWorked'>, label: string, step: string, max?: number) => (
    <td>
      <input
        className="field__input payroll-input"
        type="number"
        inputMode="decimal"
        min="0"
        max={max}
        step={step}
        aria-label={`${label} de ${line.employee.name}`}
        value={draft[field]}
        disabled={closed || draft.notWorked}
        onChange={(event) => set(field, event.target.value)}
      />
    </td>
  )

  return (
    <>
      <tr className={draft.notWorked ? 'data-table__row--off' : undefined}>
        <th scope="row" className="data-table__strong payroll-table__name">
          {line.employee.name}
          <span className="data-table__note">
            {line.employee.position} · {money(line.weeklySalary)}
          </span>
        </th>
        <td>
          <input
            type="checkbox"
            aria-label={`${line.employee.name} no trabajó esta semana`}
            checked={draft.notWorked}
            disabled={closed}
            onChange={(event) => set('notWorked', event.target.checked)}
          />
        </td>
        {number('days', 'Días', '1', 7)}
        {number('overtimeMinutes', 'Minutos extra', '1')}
        {number('bonus', 'Bono', '0.01')}
        {number('proportionalPay', 'Pago proporcional', '0.01')}
        {number('lateMinutes', 'Minutos de retardo', '1')}
        {number('absences', 'Faltas', '1', 7)}
        {number('advance', 'Anticipo', '0.01')}
        {number('imss', 'IMSS', '0.01')}
        {number('isr', 'ISR', '0.01')}
        <td className="payroll-table__net">{money(live.netPay)}</td>
        <td>
          {!closed && (
            <button
              type="button"
              className="btn btn--small btn--primary"
              disabled={!dirty || save.isPending}
              onClick={handleSave}
            >
              {save.isPending ? 'Guardando…' : saved && !dirty ? 'Guardado' : 'Guardar'}
            </button>
          )}
        </td>
      </tr>
      {save.isError && (
        <tr className="data-table__detail">
          <td colSpan={13}>
            <p className="form-error" role="alert">
              {save.error.message}
            </p>
          </td>
        </tr>
      )}
    </>
  )
}
