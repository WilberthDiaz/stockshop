import { type FormEvent, useEffect, useRef, useState } from 'react'
import {
  type MovementReason,
  type MovementType,
  NOTE_REQUIRED,
  REASON_LABEL,
  REASONS_BY_TYPE,
  TYPE_LABEL,
  useRegisterMovement,
} from './inventory-api'

interface Props {
  product: { id: number; name: string; stock: number }
  onClose: (registered: boolean) => void
}

const TYPES: MovementType[] = ['ENTRADA', 'SALIDA', 'AJUSTE']

// Registrar entrada, salida o ajuste. Usa <dialog> del navegador (modal accesible);
// nada de alert/confirm.
export function MovementDialog({ product, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const register = useRegisterMovement(product.id)
  const [type, setType] = useState<MovementType>('ENTRADA')
  const [reason, setReason] = useState<MovementReason>('COMPRA')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  function chooseType(next: MovementType) {
    setType(next)
    setReason(REASONS_BY_TYPE[next][0])
    setAmount('')
    register.reset()
  }

  // Vista previa de cómo quedaría la existencia
  const value = amount === '' ? null : Number(amount)
  const valid = value !== null && Number.isInteger(value) && value >= (type === 'AJUSTE' ? 0 : 1)
  const after =
    !valid || value === null
      ? null
      : type === 'ENTRADA'
        ? product.stock + value
        : type === 'SALIDA'
          ? product.stock - value
          : value
  const negative = after !== null && after < 0
  const noteRequired = NOTE_REQUIRED.includes(reason)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid || negative || value === null) return
    register.mutate(
      {
        type,
        reason,
        ...(type === 'AJUSTE' ? { countedStock: value } : { quantity: value }),
        note: note.trim() || undefined,
      },
      { onSuccess: () => close(true) },
    )
  }

  function close(registered: boolean) {
    dialogRef.current?.close()
    onClose(registered)
  }

  return (
    <dialog
      ref={dialogRef}
      className="movement-dialog"
      aria-labelledby="movement-title"
      onCancel={(event) => {
        event.preventDefault()
        close(false)
      }}
    >
      <form onSubmit={handleSubmit} className="movement-dialog__form">
        <header>
          <h2 id="movement-title" className="movement-dialog__title">
            Registrar movimiento
          </h2>
          <p className="movement-dialog__product">
            {product.name} · Existencia: <strong>{product.stock}</strong>
          </p>
        </header>

        <div className="segmented" role="radiogroup" aria-label="Tipo de movimiento">
          {TYPES.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={type === option}
              className="segmented__option"
              onClick={() => chooseType(option)}
            >
              {TYPE_LABEL[option]}
            </button>
          ))}
        </div>

        <label className="field">
          <span className="field__label">Motivo</span>
          <select
            className="field__input"
            value={reason}
            onChange={(event) => setReason(event.target.value as MovementReason)}
          >
            {REASONS_BY_TYPE[type].map((option) => (
              <option key={option} value={option}>
                {REASON_LABEL[option]}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span className="field__label">
            {type === 'AJUSTE' ? 'Existencia contada' : 'Cantidad'}
          </span>
          <input
            className="field__input"
            type="number"
            inputMode="numeric"
            min={type === 'AJUSTE' ? 0 : 1}
            step={1}
            required
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            autoFocus
          />
        </label>

        <label className="field">
          <span className="field__label">
            Nota {noteRequired ? '(obligatoria)' : '(opcional)'}
          </span>
          <input
            className="field__input"
            maxLength={300}
            required={noteRequired}
            placeholder={
              reason === 'USO_REPARACION'
                ? 'Ej. Reparación refri Mabe, Sr. Pérez'
                : reason === 'COMPRA'
                  ? 'Ej. Factura A-123, proveedor'
                  : ''
            }
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>

        <p
          className={negative ? 'movement-dialog__preview is-negative' : 'movement-dialog__preview'}
          aria-live="polite"
        >
          Existencia: {product.stock} → {after ?? '…'}
          {negative &&
            ` · Solo hay ${product.stock} ${product.stock === 1 ? 'pieza' : 'piezas'}`}
        </p>

        {register.isError && (
          <p className="form-error" role="alert">
            {register.error.message}
          </p>
        )}

        <footer className="movement-dialog__actions">
          <button type="button" className="btn" onClick={() => close(false)}>
            Cancelar
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            // Desactivado mientras guarda: un doble clic no registra dos veces
            disabled={!valid || negative || register.isPending}
          >
            {register.isPending ? 'Registrando…' : 'Registrar'}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
