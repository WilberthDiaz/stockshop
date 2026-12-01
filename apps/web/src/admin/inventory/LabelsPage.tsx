import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { formatPrice } from '../../lib/format'
import { type AdminProduct, useProductPicker } from './inventory-api'

// Etiquetas con código de barras para las piezas que no traen uno de fábrica.
// ?ids=3,7 llega desde el botón "Imprimir etiqueta" de un producto.
export function LabelsPage() {
  const [params] = useSearchParams()
  const [search, setSearch] = useState('')
  const { data } = useProductPicker(search)
  const [copies, setCopies] = useState<Record<number, number>>(() =>
    Object.fromEntries(
      (params.get('ids') ?? '')
        .split(',')
        .map(Number)
        .filter((id) => id > 0)
        .map((id) => [id, 1]),
    ),
  )
  // Los productos elegidos se guardan aparte para no perderlos al cambiar la búsqueda
  const [chosen, setChosen] = useState<Record<number, AdminProduct>>({})

  const products = data?.data ?? []
  for (const product of products) {
    if (copies[product.id] && !chosen[product.id]) {
      setChosen((current) => ({ ...current, [product.id]: product }))
    }
  }

  function setCount(product: AdminProduct, value: string) {
    const n = Math.max(0, Math.min(100, Math.round(Number(value) || 0)))
    setCopies((current) => ({ ...current, [product.id]: n }))
    setChosen((current) => ({ ...current, [product.id]: product }))
  }

  const labels = Object.values(chosen).flatMap((product) =>
    Array.from({ length: copies[product.id] ?? 0 }, (_, i) => ({ product, key: `${product.id}-${i}` })),
  )

  return (
    <>
      <header className="admin-page__head no-print">
        <div>
          <Link to="/admin/inventario" className="back-link">
            ← Inventario
          </Link>
          <h1 className="admin-page__title">Etiquetas</h1>
          <p className="admin-page__lead">
            Para las piezas sin código de fábrica: se imprime el SKU como código de barras. Si la
            pieza ya tiene código de fábrica, se usa ese.
          </p>
        </div>
        <div className="admin-page__actions">
          <button
            type="button"
            className="btn btn--primary"
            disabled={labels.length === 0}
            onClick={() => window.print()}
          >
            Imprimir {labels.length} {labels.length === 1 ? 'etiqueta' : 'etiquetas'}
          </button>
        </div>
      </header>

      <section className="panel panel--flush no-print" aria-label="Elegir productos">
        <div className="panel__pad">
          <input
            className="field__input"
            placeholder="Buscar por nombre o SKU"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Buscar productos"
          />
        </div>
        <div className="table-wrap table-wrap--flush">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Producto</th>
                <th scope="col">SKU</th>
                <th scope="col">Código de fábrica</th>
                <th scope="col">Etiquetas</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.id}>
                  <td className="data-table__strong data-table__wrap">{product.name}</td>
                  <td className="data-table__soft">{product.sku}</td>
                  <td className="data-table__soft">{product.barcode ?? '—'}</td>
                  <td>
                    <input
                      className="field__input payroll-input"
                      type="number"
                      min="0"
                      max="100"
                      aria-label={`Etiquetas de ${product.name}`}
                      value={copies[product.id] ?? 0}
                      onChange={(event) => setCount(product, event.target.value)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {labels.length > 0 && (
        <section className="labels" aria-label="Vista previa de etiquetas">
          {labels.map(({ product, key }) => (
            <article key={key} className="label">
              <span className="label__name">{product.name}</span>
              <img
                className="label__bars"
                src={`/api/admin/products/${product.id}/barcode.svg`}
                alt={`Código ${product.barcode ?? product.sku}`}
              />
              <span className="label__code">{product.barcode ?? product.sku}</span>
              <span className="label__price">{formatPrice(product.price)}</span>
            </article>
          ))}
        </section>
      )}
    </>
  )
}
