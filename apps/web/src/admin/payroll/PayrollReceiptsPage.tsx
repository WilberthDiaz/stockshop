import { Link, useParams } from 'react-router'
import { formatPrice } from '../../lib/format'
import { type PayrollLine, usePayrollWeek, useReceiptSettings } from './payroll-api'
import { amountInWords, autoObservation } from './payroll-math'

const money = (cents: number) => formatPrice(cents / 100)
const today = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long' }).format(new Date())

// Recibos para imprimir y firmar (uno por hoja) + la hoja de control de la semana
export function PayrollReceiptsPage() {
  const weekId = Number(useParams().id)
  const { data: week, isPending, isError, error } = usePayrollWeek(weekId)
  const { data: settings } = useReceiptSettings()

  if (isPending) return <p className="panel__note">Cargando…</p>
  if (isError) {
    return (
      <p className="form-error" role="alert">
        {error.message}
      </p>
    )
  }

  const paid = week.lines.filter((line) => !line.notWorked)

  return (
    <>
      <header className="admin-page__head no-print">
        <div>
          <Link to={`/admin/nomina/${week.id}`} className="back-link">
            ← Semana del {week.period}
          </Link>
          <h1 className="admin-page__title">Recibos</h1>
          <p className="admin-page__lead">
            {paid.length} recibos y la hoja de control. Cada recibo sale en su propia hoja.
          </p>
        </div>
        <div className="admin-page__actions">
          <button type="button" className="btn btn--primary" onClick={() => window.print()}>
            Imprimir
          </button>
        </div>
      </header>

      <div className="receipts">
        {paid.map((line) => (
          <Receipt
            key={line.id}
            line={line}
            period={week.period}
            businessName={settings?.businessName ?? ''}
            ownerLine={settings?.ownerLine ?? ''}
          />
        ))}

        <section className="receipt control-sheet">
          <h2 className="receipt__business">Control de nómina · {week.period}</h2>
          <table className="control-sheet__table">
            <thead>
              <tr>
                <th>Empleado</th>
                <th>Salario</th>
                <th>T. extra</th>
                <th>Bono</th>
                <th>Percepciones</th>
                <th>Retardos</th>
                <th>Anticipo</th>
                <th>Deducciones</th>
                <th>Neto</th>
              </tr>
            </thead>
            <tbody>
              {week.lines.map((line) => (
                <tr key={line.id}>
                  <td>{line.employee.name}</td>
                  {line.notWorked ? (
                    <td colSpan={8}>No trabajó esta semana</td>
                  ) : (
                    <>
                      <td>{money(line.weeklySalary)}</td>
                      <td>{money(line.overtimePay)}</td>
                      <td>{money(line.bonus)}</td>
                      <td>{money(line.totalPerceptions)}</td>
                      <td>{money(line.lateDeduction)}</td>
                      <td>{money(line.advance)}</td>
                      <td>{money(line.totalDeductions)}</td>
                      <td>
                        <strong>{money(line.netPay)}</strong>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={8}>Total a pagar</td>
                <td>
                  <strong>{money(week.total)}</strong>
                </td>
              </tr>
            </tfoot>
          </table>
        </section>
      </div>
    </>
  )
}

function Receipt({
  line,
  period,
  businessName,
  ownerLine,
}: {
  line: PayrollLine
  period: string
  businessName: string
  ownerLine: string
}) {
  const observation = [
    autoObservation(line),
    line.comments,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <section className="receipt" aria-label={`Recibo de ${line.employee.name}`}>
      <header className="receipt__head">
        <div>
          <h2 className="receipt__business">{businessName || 'Nombre del negocio'}</h2>
          {ownerLine && <p className="receipt__owner">{ownerLine}</p>}
        </div>
        <dl className="receipt__meta">
          <dt>Comprobante de pago</dt>
          <dd />
          <dt>Periodo</dt>
          <dd>{period}</dd>
          <dt>Fecha de pago</dt>
          <dd>{today}</dd>
          <dt>Nombre</dt>
          <dd>{line.employee.name}</dd>
          <dt>CURP</dt>
          <dd>{line.employee.curp || '—'}</dd>
          <dt>Núm. SS</dt>
          <dd>{line.employee.socialSecurityNo || '—'}</dd>
        </dl>
      </header>

      <div className="receipt__cols">
        <table className="receipt__table">
          <caption>Percepciones</caption>
          <tbody>
            <tr><td>Salario diario</td><td>{money(line.dailySalary)}</td></tr>
            <tr><td>Días pagados</td><td>{line.days}</td></tr>
            <tr><td>Salario de la semana</td><td>{money(line.weeklySalary)}</td></tr>
            <tr><td>Bono extra</td><td>{money(line.bonus)}</td></tr>
            <tr><td>Tiempo extra</td><td>{money(line.overtimePay)}</td></tr>
            <tr><td>Pago proporcional</td><td>{money(line.proportionalPay)}</td></tr>
          </tbody>
          <tfoot>
            <tr><td>Suma de percepciones</td><td>{money(line.totalPerceptions)}</td></tr>
          </tfoot>
        </table>
        <table className="receipt__table">
          <caption>Deducciones</caption>
          <tbody>
            <tr><td>Retención IMSS</td><td>{money(line.imss)}</td></tr>
            <tr><td>Retención ISR</td><td>{money(line.isr)}</td></tr>
            {/* Todavía no se capturan: van en $0, como en el Excel, para que el formato no cambie */}
            <tr><td>Subsidio para el empleo</td><td>{money(0)}</td></tr>
            <tr><td>INFONAVIT</td><td>{money(0)}</td></tr>
            <tr><td>Anticipo</td><td>{money(line.advance)}</td></tr>
            <tr><td>Faltas ({line.absences})</td><td>{money(line.absenceDeduction)}</td></tr>
            <tr><td>Retardos ({line.lateMinutes} min)</td><td>{money(line.lateDeduction)}</td></tr>
          </tbody>
          <tfoot>
            <tr><td>Suma de descuentos</td><td>{money(line.totalDeductions)}</td></tr>
          </tfoot>
        </table>
      </div>

      <p className="receipt__total">
        Importe a pagar: <strong>{money(line.netPay)}</strong>
        <span className="receipt__words">{amountInWords(line.netPay)}</span>
      </p>
      <p className="receipt__obs">Observaciones: {observation}</p>

      <div className="receipt__sign">
        <span className="receipt__line" />
        <span>{line.employee.name}</span>
        <span>Nombre y firma del trabajador</span>
      </div>
    </section>
  )
}
