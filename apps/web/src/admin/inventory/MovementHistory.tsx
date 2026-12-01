import { useState } from 'react'
import { REASON_LABEL, TYPE_LABEL, useMovements } from './inventory-api'

const dateFormat = new Intl.DateTimeFormat('es-MX', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

// Historial de una pieza: cada entrada, salida y ajuste, con quién y por qué
export function MovementHistory({ productId }: { productId: number }) {
  const [page, setPage] = useState(1)
  const { data, isPending, isError, error } = useMovements(productId, page)

  return (
    <section className="panel panel--flush" aria-labelledby="history-title">
      <h2 id="history-title" className="panel__title panel__pad">
        Historial de movimientos
      </h2>
      {isPending && <p className="panel__note panel__pad">Cargando…</p>}
      {isError && (
        <p className="form-error panel__pad" role="alert">
          {error.message}
        </p>
      )}
      {data && data.data.length === 0 && (
        <p className="panel__note panel__pad">Todavía no hay movimientos.</p>
      )}
      {data && data.data.length > 0 && (
        <div className="table-wrap table-wrap--flush">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Fecha</th>
                <th scope="col">Tipo</th>
                <th scope="col">Cantidad</th>
                <th scope="col">Existencia</th>
                <th scope="col">Motivo</th>
                <th scope="col">Usuario</th>
              </tr>
            </thead>
            <tbody>
              {data.data.map((movement) => (
                <tr key={movement.id}>
                  <td className="data-table__soft">
                    {dateFormat.format(new Date(movement.createdAt))}
                  </td>
                  <td>{TYPE_LABEL[movement.type]}</td>
                  <td
                    className={
                      movement.quantity < 0 ? 'qty qty--out' : 'qty qty--in'
                    }
                  >
                    {movement.quantity > 0 ? `+${movement.quantity}` : movement.quantity}
                  </td>
                  <td className="data-table__soft">
                    {movement.stockBefore} → {movement.stockAfter}
                  </td>
                  <td className="data-table__wrap">
                    {REASON_LABEL[movement.reason]}
                    {movement.note && (
                      <span className="data-table__note">{movement.note}</span>
                    )}
                  </td>
                  <td>{movement.user.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && data.meta.totalPages > 1 && (
        <footer className="pager">
          <span>
            Página {data.meta.page} de {data.meta.totalPages}
          </span>
          <div className="pager__buttons">
            <button
              type="button"
              className="btn btn--small"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Más recientes
            </button>
            <button
              type="button"
              className="btn btn--small"
              disabled={page >= data.meta.totalPages}
              onClick={() => setPage(page + 1)}
            >
              Más antiguos
            </button>
          </div>
        </footer>
      )}
    </section>
  )
}
