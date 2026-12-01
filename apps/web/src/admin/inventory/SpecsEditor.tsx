import type { ProductSpec } from './inventory-api'

const MAX_SPECS = 12

// Ficha técnica: filas "Voltaje" → "115 V" que el cliente ve en el detalle
export function SpecsEditor({
  specs,
  onChange,
}: {
  specs: ProductSpec[]
  onChange: (specs: ProductSpec[]) => void
}) {
  function update(index: number, field: keyof ProductSpec, value: string) {
    onChange(specs.map((spec, i) => (i === index ? { ...spec, [field]: value } : spec)))
  }

  return (
    <fieldset className="specs">
      <legend className="field__label">Ficha técnica</legend>
      {specs.length === 0 && (
        <p className="panel__note">Sin características. Ej. Voltaje → 115 V.</p>
      )}
      {specs.map((spec, index) => (
        <div key={index} className="specs__row">
          <input
            className="field__input"
            aria-label={`Característica ${index + 1}`}
            placeholder="Característica (ej. Voltaje)"
            maxLength={60}
            required
            value={spec.label}
            onChange={(event) => update(index, 'label', event.target.value)}
          />
          <input
            className="field__input"
            aria-label={`Valor ${index + 1}`}
            placeholder="Valor (ej. 115 V)"
            maxLength={200}
            required
            value={spec.value}
            onChange={(event) => update(index, 'value', event.target.value)}
          />
          <button
            type="button"
            className="btn btn--small"
            aria-label={`Quitar ${spec.label || 'característica'}`}
            onClick={() => onChange(specs.filter((_, i) => i !== index))}
          >
            Quitar
          </button>
        </div>
      ))}
      {specs.length < MAX_SPECS && (
        <button
          type="button"
          className="btn btn--small"
          onClick={() => onChange([...specs, { label: '', value: '' }])}
        >
          + Agregar característica
        </button>
      )}
    </fieldset>
  )
}
