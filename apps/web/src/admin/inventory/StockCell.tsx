// Existencia con barra, como en el diseño: número, barra y aviso.
// La barra se llena en proporción a 3 veces el mínimo (solo es una referencia visual).
export function StockCell({ stock, minStock }: { stock: number; minStock: number }) {
  const out = stock === 0
  const low = !out && stock <= minStock
  const full = Math.max(minStock * 3, 1)
  const percent = Math.min(100, Math.round((stock / full) * 100))

  return (
    <div className="stock-cell">
      <span className="stock-cell__top">
        <span className="stock-cell__value">{stock}</span>
        {low && <span className="stock-cell__flag stock-cell__flag--low">Stock bajo</span>}
        {out && <span className="stock-cell__flag">Agotado</span>}
      </span>
      <span className="stock-cell__bar" aria-hidden="true">
        <span
          className={low ? 'stock-cell__fill stock-cell__fill--low' : 'stock-cell__fill'}
          style={{ width: `${percent}%` }}
        />
      </span>
    </div>
  )
}
