import { useState, type KeyboardEvent } from 'react'

interface QuantityStepperProps {
  value: number
  max: number
  onChange: (value: number) => void
  label: string
  id: string
}

// Botones − y + con un campo editable en medio. Lo que se escribe se
// valida al salir del campo o con Enter, y nunca pasa de 1..max.
export function QuantityStepper({ value, max, onChange, label, id }: QuantityStepperProps) {
  const [draft, setDraft] = useState<string | null>(null)

  function commit() {
    if (draft === null) return
    const parsed = Number.parseInt(draft, 10)
    if (Number.isFinite(parsed)) {
      onChange(Math.min(Math.max(parsed, 1), max))
    }
    setDraft(null)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      commit()
    }
  }

  return (
    <div className="stepper">
      <label htmlFor={id} className="visually-hidden">
        {label}
      </label>
      <button
        type="button"
        className="stepper__button"
        onClick={() => onChange(value - 1)}
        disabled={value <= 1}
        aria-label="Quitar una pieza"
      >
        −
      </button>
      <input
        id={id}
        className="stepper__input"
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        value={draft ?? value}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={handleKeyDown}
      />
      <button
        type="button"
        className="stepper__button"
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label="Agregar una pieza"
      >
        +
      </button>
    </div>
  )
}
