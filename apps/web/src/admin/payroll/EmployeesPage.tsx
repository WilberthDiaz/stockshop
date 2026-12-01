import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { useMe } from '../../auth/auth'
import { formatPrice } from '../../lib/format'
import {
  type Employee,
  type EmployeeInput,
  type ReceiptSettings,
  useEmployees,
  useReceiptSettings,
  useSaveEmployee,
  useSaveReceiptSettings,
} from './payroll-api'
import { centsToInput, milliToInput, toCents, toMilli } from './payroll-math'

const money = (cents: number) => formatPrice(cents / 100)
const rate = (milli: number) => `$${(milli / 1000).toFixed(3)}/min`

// Empleados de la nómina (no son usuarios del panel). Solo el superusuario
// cambia salarios y tarifas: eso define cuánto gana cada quien.
export function EmployeesPage() {
  const { data: me } = useMe()
  const canEdit = me?.role === 'SUPERADMIN'
  const { data: employees, isPending, isError, error } = useEmployees()
  const [editing, setEditing] = useState<Employee | 'new' | null>(null)

  return (
    <>
      <header className="admin-page__head">
        <div>
          <Link to="/admin/nomina" className="back-link">
            ← Nómina
          </Link>
          <h1 className="admin-page__title">Empleados</h1>
          <p className="admin-page__lead">
            Salario y tarifas de cada quien. Cambiarlos no mueve las semanas ya creadas.
          </p>
        </div>
        {canEdit && !editing && (
          <div className="admin-page__actions">
            <button type="button" className="btn btn--primary" onClick={() => setEditing('new')}>
              + Nuevo empleado
            </button>
          </div>
        )}
      </header>

      {editing && (
        <EmployeeForm
          employee={editing === 'new' ? undefined : editing}
          onDone={() => setEditing(null)}
        />
      )}

      <section className="panel panel--flush" aria-label="Empleados">
        {isPending && <p className="panel__note panel__pad">Cargando…</p>}
        {isError && (
          <p className="form-error panel__pad" role="alert">
            {error.message}
          </p>
        )}
        {employees && (
          <div className="table-wrap table-wrap--flush">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Nombre</th>
                  <th scope="col">Cargo</th>
                  <th scope="col">Salario semanal</th>
                  <th scope="col">Salario diario</th>
                  <th scope="col">Minuto extra</th>
                  <th scope="col">Minuto de retardo</th>
                  <th scope="col">Por falta</th>
                  <th scope="col">Estado</th>
                  {canEdit && (
                    <th scope="col">
                      <span className="visually-hidden">Acciones</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {employees.map((employee) => (
                  <tr key={employee.id} className={employee.active ? undefined : 'data-table__row--off'}>
                    <td className="data-table__strong">{employee.name}</td>
                    <td>{employee.position}</td>
                    <td>{money(employee.weeklySalary)}</td>
                    <td>{money(employee.dailySalary)}</td>
                    <td>{rate(employee.overtimeRate)}</td>
                    <td>{rate(employee.lateRate)}</td>
                    <td>{money(employee.absenceCost)}</td>
                    <td>
                      <span className={employee.active ? 'badge badge--ok' : 'badge badge--off'}>
                        {employee.active ? 'Activo' : 'De baja'}
                      </span>
                    </td>
                    {canEdit && (
                      <td className="data-table__actions">
                        <button
                          type="button"
                          className="btn btn--small"
                          onClick={() => setEditing(employee)}
                        >
                          Editar
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {canEdit && <ReceiptSettingsForm />}
    </>
  )
}

function EmployeeForm({ employee, onDone }: { employee?: Employee; onDone: () => void }) {
  const save = useSaveEmployee()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const get = (name: string) => String(form.get(name) ?? '').trim()
    const input: EmployeeInput = {
      name: get('name'),
      position: get('position'),
      weeklySalary: toCents(get('weeklySalary')),
      dailySalary: toCents(get('dailySalary')),
      overtimeRate: toMilli(get('overtimeRate')),
      lateRate: toMilli(get('lateRate')),
      absenceCost: toCents(get('absenceCost')),
      curp: get('curp').toUpperCase() || undefined,
      socialSecurityNo: get('socialSecurityNo') || undefined,
      ...(employee && { active: form.get('active') === 'on' }),
    }
    save.mutate({ id: employee?.id, input }, { onSuccess: onDone })
  }

  return (
    <form className="panel product-form" onSubmit={handleSubmit}>
      <h2 className="panel__title">{employee ? `Editar a ${employee.name}` : 'Nuevo empleado'}</h2>
      <div className="product-form__grid">
        <label className="field">
          <span className="field__label">Nombre</span>
          <input className="field__input" name="name" required maxLength={100} defaultValue={employee?.name} />
        </label>
        <label className="field">
          <span className="field__label">Cargo</span>
          <input className="field__input" name="position" required maxLength={60} defaultValue={employee?.position} />
        </label>
        <label className="field">
          <span className="field__label">Salario semanal ($)</span>
          <input className="field__input" name="weeklySalary" type="number" min="0" step="0.01" required defaultValue={employee ? centsToInput(employee.weeklySalary) : ''} />
        </label>
        <label className="field">
          <span className="field__label">Salario diario ($, para el recibo)</span>
          <input className="field__input" name="dailySalary" type="number" min="0" step="0.01" required defaultValue={employee ? centsToInput(employee.dailySalary) : ''} />
        </label>
        <label className="field">
          <span className="field__label">Pago por minuto extra ($)</span>
          <input className="field__input" name="overtimeRate" type="number" min="0" step="0.001" required defaultValue={employee ? milliToInput(employee.overtimeRate) : ''} />
        </label>
        <label className="field">
          <span className="field__label">Descuento por minuto de retardo ($)</span>
          <input className="field__input" name="lateRate" type="number" min="0" step="0.001" required defaultValue={employee ? milliToInput(employee.lateRate) : ''} />
        </label>
        <label className="field">
          <span className="field__label">Descuento por falta ($)</span>
          <input className="field__input" name="absenceCost" type="number" min="0" step="0.01" defaultValue={employee ? centsToInput(employee.absenceCost) : '0.00'} />
        </label>
        <label className="field">
          <span className="field__label">CURP (opcional)</span>
          <input
            className="field__input"
            name="curp"
            maxLength={18}
            defaultValue={employee?.curp ?? ''}
            style={{ textTransform: 'uppercase' }}
          />
        </label>
        <label className="field">
          <span className="field__label">Núm. de seguro social (opcional)</span>
          <input
            className="field__input"
            name="socialSecurityNo"
            maxLength={20}
            inputMode="numeric"
            defaultValue={employee?.socialSecurityNo ?? ''}
          />
        </label>
        {employee && (
          <label className="field field--check">
            <input type="checkbox" name="active" defaultChecked={employee.active} />
            <span className="field__label">Activo (si lo desmarcas, ya no entra en las semanas nuevas)</span>
          </label>
        )}
      </div>
      {save.isError && (
        <p className="form-error" role="alert">
          {save.error.message}
        </p>
      )}
      <div className="product-form__actions">
        <button type="button" className="btn" onClick={onDone}>
          Cancelar
        </button>
        <button type="submit" className="btn btn--primary" disabled={save.isPending}>
          {save.isPending ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  )
}

// Encabezado de los recibos: vive en la base (no en el código)
function ReceiptSettingsForm() {
  const { data } = useReceiptSettings()
  const save = useSaveReceiptSettings()
  const [saved, setSaved] = useState(false)

  if (!data) return null

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const settings: ReceiptSettings = {
      businessName: String(form.get('businessName') ?? ''),
      ownerLine: String(form.get('ownerLine') ?? ''),
    }
    setSaved(false)
    save.mutate(settings, { onSuccess: () => setSaved(true) })
  }

  return (
    <form className="panel" onSubmit={handleSubmit}>
      <h2 className="panel__title">Encabezado de los recibos</h2>
      <div className="product-form__grid">
        <label className="field">
          <span className="field__label">Negocio</span>
          <input className="field__input" name="businessName" maxLength={120} defaultValue={data.businessName} />
        </label>
        <label className="field product-form__wide">
          <span className="field__label">Propietario, RFC y ciudad</span>
          <input className="field__input" name="ownerLine" maxLength={200} defaultValue={data.ownerLine} />
        </label>
      </div>
      {save.isError && (
        <p className="form-error" role="alert">
          {save.error.message}
        </p>
      )}
      {saved && (
        <p className="form-ok" role="status">
          Guardado.
        </p>
      )}
      <div className="product-form__actions">
        <button type="submit" className="btn btn--primary" disabled={save.isPending}>
          Guardar encabezado
        </button>
      </div>
    </form>
  )
}
