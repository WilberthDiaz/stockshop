import { useSearchParams } from 'react-router'
import { useCatalog, useCategories, type StoreSort } from '../api/store'
import { CategoryTiles } from '../components/CategoryTiles'
import { Hero } from '../components/Hero'
import { ProductCard } from '../components/ProductCard'

const SORTS: { value: StoreSort; label: string }[] = [
  { value: 'newest', label: 'Más recientes' },
  { value: 'price_asc', label: 'Precio: menor a mayor' },
  { value: 'price_desc', label: 'Precio: mayor a menor' },
]

// Los filtros viven en la URL (?search=&category=&sort=&page=),
// así se pueden compartir y el botón "atrás" del navegador funciona.
export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const search = searchParams.get('search') ?? undefined
  const category = searchParams.get('category') ?? undefined
  const sort = (searchParams.get('sort') as StoreSort | null) ?? 'newest'
  const page = Number(searchParams.get('page') ?? 1)

  const { data, isPending, isError, error, isPlaceholderData } = useCatalog({
    search,
    category,
    sort,
    page,
  })
  const { data: categories } = useCategories()
  const categoryName = categories?.find((c) => c.slug === category)?.name
  // La portada y los mosaicos solo salen en la página principal, sin filtros
  const isHome = !search && !category && page <= 1
  const Heading = isHome ? 'h2' : 'h1'

  function updateParam(key: string, value: string | null) {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    // Cambiar el orden no mueve la página; categoría o página nueva sí suben
    setSearchParams(next, { preventScrollReset: key === 'sort' })
  }

  const title = search
    ? `Resultados para "${search}"`
    : (categoryName ?? 'Todos los productos')

  return (
    <>
      {isHome && <Hero />}
      {isHome && <CategoryTiles />}
    <section id="catalogo" className="page catalog" aria-labelledby="catalog-title">
      <div className="catalog-head">
        <div>
          <Heading id="catalog-title" className="catalog-title">
            {title}
          </Heading>
          {data && (
            <p className="catalog-count">
              {data.meta.total === 1
                ? '1 producto'
                : `${data.meta.total} productos`}
            </p>
          )}
        </div>
        <label className="sort">
          Ordenar por
          <select
            value={sort}
            onChange={(event) => updateParam('sort', event.target.value)}
          >
            {SORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {isPending && <p className="status">Cargando productos…</p>}

      {isError && (
        <p className="status status--error" role="alert">
          {error.message}. Revisa que la API esté corriendo con{' '}
          <code>pnpm dev:api</code>.
        </p>
      )}

      {data && data.data.length === 0 && (
        <div className="empty">
          <p>No encontramos productos con esos filtros.</p>
          <button type="button" onClick={() => setSearchParams({})}>
            Ver todos los productos
          </button>
        </div>
      )}

      {data && data.data.length > 0 && (
        <ul
          className="product-grid"
          aria-busy={isPlaceholderData}
          data-stale={isPlaceholderData || undefined}
        >
          {data.data.map((product) => (
            <li key={product.id}>
              <ProductCard product={product} />
            </li>
          ))}
        </ul>
      )}

      {data && data.meta.totalPages > 1 && (
        <nav className="pager" aria-label="Páginas">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => updateParam('page', String(page - 1))}
          >
            Anterior
          </button>
          <span>
            Página {page} de {data.meta.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= data.meta.totalPages}
            onClick={() => updateParam('page', String(page + 1))}
          >
            Siguiente
          </button>
        </nav>
      )}
    </section>
    </>
  )
}
