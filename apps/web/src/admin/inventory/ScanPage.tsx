import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../api/client'
import {
  type AdminProduct,
  type MovementReason,
  NOTE_REQUIRED,
  REASON_LABEL,
  REASONS_BY_TYPE,
  lookupProduct,
  useAssignBarcode,
  useProductPicker,
  useRegisterBatch,
} from './inventory-api'

type Mode = 'ENTRADA' | 'SALIDA'
interface Row {
  product: AdminProduct
  quantity: number
}

// Recepción / salida con lector de código de barras.
// El lector "teclea" el código y presiona Enter: cada escaneo suma 1 pieza.
export function ScanPage() {
  const scanRef = useRef<HTMLInputElement>(null)
  const register = useRegisterBatch()
  const [mode, setMode] = useState<Mode>('ENTRADA')
  const [reason, setReason] = useState<MovementReason>('COMPRA')
  const [note, setNote] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [unknown, setUnknown] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [looking, setLooking] = useState(false)

  // El campo del lector siempre listo para el siguiente escaneo
  const focusScan = () => {
    window.setTimeout(() => scanRef.current?.focus(), 0)
  }
  useEffect(focusScan, [])

  function chooseMode(next: Mode) {
    setMode(next)
    setReason(next === 'ENTRADA' ? 'COMPRA' : 'USO_REPARACION')
    register.reset()
    focusScan()
  }

  function addProduct(product: AdminProduct) {
    setRows((current) => {
      const found = current.find((row) => row.product.id === product.id)
      if (found) {
        return current.map((row) =>
          row.product.id === product.id ? { ...row, quantity: row.quantity + 1 } : row,
        )
      }
      return [...current, { product, quantity: 1 }]
    })
    setFlash(`Agregado: ${product.name}`)
    setDone(null)
    register.reset()
  }

  async function handleScan(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return
    event.preventDefault()
    const code = event.currentTarget.value.trim()
    event.currentTarget.value = ''
    if (!code) return
    setLooking(true)
    try {
      addProduct(await lookupProduct(code))
      setUnknown(null)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setUnknown(code)
        setFlash(null)
      } else {
        setFlash(error instanceof Error ? error.message : 'No se pudo buscar el código')
      }
    } finally {
      setLooking(false)
      focusScan()
    }
  }

  function setQuantity(id: number, value: string) {
    const quantity = Math.max(0, Math.round(Number(value) || 0))
    setRows((current) =>
      current.map((row) => (row.product.id === id ? { ...row, quantity } : row)),
    )
  }

  const valid = rows.filter((row) => row.quantity > 0)
  const pieces = valid.reduce((sum, row) => sum + row.quantity, 0)
  const short = mode === 'SALIDA' && valid.some((row) => row.quantity > row.product.stock)
  const noteRequired = NOTE_REQUIRED.includes(reason)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    register.mutate(
      {
        type: mode,
        reason,
        note: note.trim() || undefined,
        items: valid.map((row) => ({ productId: row.product.id, quantity: row.quantity })),
      },
      {
        onSuccess: () => {
          setDone(
            `Se registró la ${mode === 'ENTRADA' ? 'entrada' : 'salida'} de ${pieces} ${
              pieces === 1 ? 'pieza' : 'piezas'
            } (${valid.length} ${valid.length === 1 ? 'producto' : 'productos'}).`,
          )
          setRows([])
          setNote('')
          setFlash(null)
          focusScan()
        },
      },
    )
  }

  return (
    <>
      <header className="admin-page__head">
        <div>
          <Link to="/admin/inventario" className="back-link">
            ← Inventario
          </Link>
          <h1 className="admin-page__title">Escanear</h1>
          <p className="admin-page__lead">
            Escanea cada pieza con el lector. Cada escaneo suma una; al final registras todo junto.
          </p>
        </div>
        <div className="admin-page__actions">
          <Link to="/admin/inventario/etiquetas" className="btn">
            Imprimir etiquetas
          </Link>
        </div>
      </header>

      <section className="panel scan-panel">
        <div className="segmented scan-mode" role="radiogroup" aria-label="Tipo de movimiento">
          {(['ENTRADA', 'SALIDA'] as const).map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={mode === option}
              className="segmented__option"
              onClick={() => chooseMode(option)}
            >
              {option === 'ENTRADA' ? 'Entrada (llegó mercancía)' : 'Salida (se usa o se vende)'}
            </button>
          ))}
        </div>

        <label className="field scan-field">
          <span className="field__label">Código (escanea aquí)</span>
          <input
            ref={scanRef}
            className="field__input scan-input"
            placeholder="Escanea o escribe el código y presiona Enter"
            autoComplete="off"
            spellCheck={false}
            onKeyDown={handleScan}
            aria-describedby="scan-status"
          />
        </label>
        <p id="scan-status" className="scan-status" role="status">
          {looking ? 'Buscando…' : flash}
        </p>

        {unknown && (
          <UnknownCode
            code={unknown}
            onAssigned={(product) => {
              addProduct(product)
              setUnknown(null)
              focusScan()
            }}
            onCancel={() => {
              setUnknown(null)
              focusScan()
            }}
          />
        )}
      </section>

      {done && (
        <p className="form-ok" role="status">
          {done}
        </p>
      )}

      {rows.length > 0 && (
        <form className="panel panel--flush" onSubmit={handleSubmit}>
          <div className="table-wrap table-wrap--flush">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Producto</th>
                  <th scope="col">SKU</th>
                  <th scope="col">Existencia</th>
                  <th scope="col">Cantidad</th>
                  <th scope="col">Quedaría</th>
                  <th scope="col">
                    <span className="visually-hidden">Quitar</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const after =
                    mode === 'ENTRADA'
                      ? row.product.stock + row.quantity
                      : row.product.stock - row.quantity
                  return (
                    <tr key={row.product.id}>
                      <td className="data-table__strong data-table__wrap">{row.product.name}</td>
                      <td className="data-table__soft">{row.product.sku}</td>
                      <td>{row.product.stock}</td>
                      <td>
                        <input
                          className="field__input payroll-input"
                          type="number"
                          min="0"
                          step="1"
                          aria-label={`Cantidad de ${row.product.name}`}
                          value={row.quantity}
                          onChange={(event) => setQuantity(row.product.id, event.target.value)}
                        />
                      </td>
                      <td className={after < 0 ? 'qty qty--out' : 'qty'}>
                        {after < 0 ? `No alcanza (hay ${row.product.stock})` : after}
                      </td>
                      <td className="data-table__actions">
                        <button
                          type="button"
                          className="btn btn--small"
                          onClick={() =>
                            setRows((current) => current.filter((r) => r.product.id !== row.product.id))
                          }
                        >
                          Quitar
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="scan-footer">
            <label className="field">
              <span className="field__label">Motivo</span>
              <select
                className="field__input"
                value={reason}
                onChange={(event) => setReason(event.target.value as MovementReason)}
              >
                {REASONS_BY_TYPE[mode].map((option) => (
                  <option key={option} value={option}>
                    {REASON_LABEL[option]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field scan-footer__note">
              <span className="field__label">
                Nota {noteRequired ? '(obligatoria)' : '(opcional)'}
              </span>
              <input
                className="field__input"
                maxLength={300}
                required={noteRequired}
                placeholder={
                  mode === 'ENTRADA' ? 'Ej. Factura A-123, proveedor' : 'Ej. Reparación refri Mabe, Sr. Pérez'
                }
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={pieces === 0 || short || register.isPending}
            >
              {register.isPending
                ? 'Registrando…'
                : `Registrar ${mode === 'ENTRADA' ? 'entrada' : 'salida'} de ${pieces} ${
                    pieces === 1 ? 'pieza' : 'piezas'
                  }`}
            </button>
          </div>
          {register.isError && (
            <p className="form-error panel__pad" role="alert">
              {register.error.message}
            </p>
          )}
        </form>
      )}
    </>
  )
}

// El lector leyó un código que ningún producto tiene
function UnknownCode({
  code,
  onAssigned,
  onCancel,
}: {
  code: string
  onAssigned: (product: AdminProduct) => void
  onCancel: () => void
}) {
  const [search, setSearch] = useState('')
  const { data } = useProductPicker(search)
  const assign = useAssignBarcode()

  return (
    <div className="confirm scan-unknown" role="alert">
      <div>
        <p>
          No encontré el código <strong>{code}</strong>. ¿De qué producto es?
        </p>
        <input
          className="field__input"
          placeholder="Busca el producto por nombre o SKU"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label="Buscar el producto para asignarle el código"
        />
        {search.trim() && data && (
          <ul className="scan-unknown__list">
            {data.data.slice(0, 6).map((product) => (
              <li key={product.id}>
                <span>
                  {product.name} <span className="data-table__soft">· {product.sku}</span>
                  {product.barcode && (
                    <span className="data-table__soft"> · ya tiene {product.barcode}</span>
                  )}
                </span>
                <button
                  type="button"
                  className="btn btn--small btn--primary"
                  disabled={assign.isPending}
                  onClick={() =>
                    assign.mutate({ id: product.id, barcode: code }, { onSuccess: onAssigned })
                  }
                >
                  Asignar este código
                </button>
              </li>
            ))}
            {data.data.length === 0 && <li>No hay productos con ese nombre.</li>}
          </ul>
        )}
        {assign.isError && <p className="form-error">{assign.error.message}</p>}
      </div>
      <div className="confirm__buttons">
        <Link
          to={`/admin/inventario/nuevo?barcode=${encodeURIComponent(code)}`}
          className="btn btn--small"
        >
          Dar de alta producto nuevo
        </Link>
        <button type="button" className="btn btn--small" onClick={onCancel}>
          Ignorar
        </button>
      </div>
    </div>
  )
}
