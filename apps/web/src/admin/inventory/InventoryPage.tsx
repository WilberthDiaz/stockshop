import { type FormEvent, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { formatPrice } from '../../lib/format'
import {
  type AdminProduct,
  STATUS_LABEL,
  useAdminCategories,
  useInventory,
  useInventorySummary,
} from './inventory-api'
import { MovementDialog } from './MovementDialog'
import { StockCell } from './StockCell'

// Inventario (como Admin — inventario.pdf). Los filtros viven en la URL
// para que sobrevivan a una recarga y se puedan compartir.
export function InventoryPage() {
  const [params, setParams] = useSearchParams()
  const filters = {
    search: params.get('search') ?? undefined,
    categoryId: params.get('categoryId') ?? undefined,
    stock: (params.get('stock') as 'low' | 'out' | null) ?? undefined,
    page: Number(params.get('page') ?? 1),
  }
  const { data: summary } = useInventorySummary()
  const { data: categories } = useAdminCategories()
  const { data: list, isPending, isError, error, isFetching } = useInventory(filters)
  const [moving, setMoving] = useState<AdminProduct | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  function setFilter(name: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    next.delete('page')
    setParams(next, { replace: true })
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFilter('search', String(new FormData(event.currentTarget).get('search') ?? '').trim())
  }

  function goToPage(page: number) {
    const next = new URLSearchParams(params)
    next.set('page', String(page))
    setParams(next)
  }

  const meta = list?.meta
  const from = meta && meta.total > 0 ? (meta.page - 1) * meta.limit + 1 : 0
  const to = meta ? Math.min(meta.page * meta.limit, meta.total) : 0

  return (
    <>
      <header className="admin-page__head">
        <div>
          <h1 className="admin-page__title">Inventario</h1>
          <p className="admin-page__lead">Lo que cambies aquí se actualiza en la tienda.</p>
        </div>
        <div className="admin-page__actions">
          <Link to="/admin/inventario/escanear" className="btn btn--dark">
            Escanear
          </Link>
          <Link to="/admin/inventario/etiquetas" className="btn">
            Etiquetas
          </Link>
          <Link to="/admin/inventario/categorias" className="btn">
            Categorías
          </Link>
          <Link to="/admin/inventario/nuevo" className="btn btn--primary">
            + Nuevo producto
          </Link>
        </div>
      </header>

      <section className="stat-grid" aria-label="Resumen del inventario">
        <Stat label="Productos registrados" value={summary?.total} />
        <Stat label="Con stock bajo" value={summary?.lowStock} tone="low" />
        <Stat label="Agotados" value={summary?.outOfStock} />
        <Stat label="Publicados en la tienda" value={summary?.published} />
      </section>

      <div className="filters">
        <form className="filters__search" role="search" onSubmit={handleSearch}>
          <label htmlFor="inv-search" className="visually-hidden">
            Buscar por nombre o SKU
          </label>
          <input
            id="inv-search"
            name="search"
            type="search"
            className="field__input"
            placeholder="Buscar por nombre o SKU"
            defaultValue={filters.search ?? ''}
            key={filters.search ?? ''}
          />
          <button type="submit" className="btn">
            Buscar
          </button>
        </form>
        <label className="filters__select">
          <span>Categoría</span>
          <select
            className="field__input"
            value={filters.categoryId ?? ''}
            onChange={(event) => setFilter('categoryId', event.target.value)}
          >
            <option value="">Todas</option>
            {categories?.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label className="filters__select">
          <span>Existencia</span>
          <select
            className="field__input"
            value={filters.stock ?? ''}
            onChange={(event) => setFilter('stock', event.target.value)}
          >
            <option value="">Todas</option>
            <option value="low">Stock bajo</option>
            <option value="out">Agotados</option>
          </select>
        </label>
      </div>

      {notice && (
        <p className="form-ok" role="status">
          {notice}
        </p>
      )}

      <section className="panel panel--flush" aria-label="Productos">
        {isPending && <p className="panel__note panel__pad">Cargando…</p>}
        {isError && (
          <p className="form-error panel__pad" role="alert">
            {error.message}
          </p>
        )}
        {list && list.data.length === 0 && (
          <p className="panel__note panel__pad">No hay productos con estos filtros.</p>
        )}
        {list && list.data.length > 0 && (
          <div className="table-wrap table-wrap--flush" aria-busy={isFetching}>
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Producto</th>
                  <th scope="col">SKU</th>
                  <th scope="col">Categoría</th>
                  <th scope="col">Existencia</th>
                  <th scope="col">Precio</th>
                  <th scope="col">En la tienda</th>
                  <th scope="col">Acción</th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((product) => (
                  <tr key={product.id}>
                    <td className="data-table__strong data-table__wrap">{product.name}</td>
                    <td className="data-table__soft">{product.sku}</td>
                    <td className="data-table__soft">{product.category?.name ?? '—'}</td>
                    <td>
                      <StockCell stock={product.stock} minStock={product.minStock} />
                    </td>
                    <td className="data-table__strong">{formatPrice(product.price)}</td>
                    <td>
                      <span
                        className={
                          product.status === 'PUBLISHED' ? 'badge badge--soft' : 'badge badge--off'
                        }
                      >
                        {STATUS_LABEL[product.status]}
                      </span>
                    </td>
                    <td className="data-table__actions">
                      <div className="data-table__buttons">
                        <button
                          type="button"
                          className="btn btn--small"
                          onClick={() => {
                            setNotice(null)
                            setMoving(product)
                          }}
                        >
                          Movimiento
                        </button>
                        <Link to={`/admin/inventario/${product.id}`} className="btn btn--small">
                          Editar
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {meta && meta.total > 0 && (
          <footer className="pager">
            <span>
              Mostrando {from}–{to} de {meta.total}
            </span>
            <div className="pager__buttons">
              <button
                type="button"
                className="btn btn--small"
                disabled={meta.page <= 1}
                onClick={() => goToPage(meta.page - 1)}
              >
                Anterior
              </button>
              <button
                type="button"
                className="btn btn--small btn--dark"
                disabled={meta.page >= meta.totalPages}
                onClick={() => goToPage(meta.page + 1)}
              >
                Siguiente
              </button>
            </div>
          </footer>
        )}
      </section>

      {moving && (
        <MovementDialog
          product={moving}
          onClose={(registered) => {
            if (registered) setNotice(`Movimiento registrado: ${moving.name}.`)
            setMoving(null)
          }}
        />
      )}
    </>
  )
}

function Stat({ label, value, tone }: { label: string; value?: number; tone?: 'low' }) {
  return (
    <div className={tone === 'low' && value ? 'stat stat--low' : 'stat'}>
      <span className="stat__label">{label}</span>
      <span className="stat__value">{value ?? '—'}</span>
    </div>
  )
}
