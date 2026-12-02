import { type FormEvent } from 'react'
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router'
import { useCategories } from '../api/store'
import { useCart } from '../cart/CartContext'
import { SessionLinks } from './SessionLinks'
import { BrandLink, SiteStrip } from './SiteChrome'
import { SiteFooter } from './SiteFooter'
import { WhatsAppBanner } from './WhatsAppBanner'

export function Layout() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const activeCategory = searchParams.get('category')
  const { data: categories } = useCategories()
  const cart = useCart()
  // La portada de la tienda (CatalogPage en "/tienda") dibuja su propio ancho; las demás páginas usan .page
  const isRoot = location.pathname === '/tienda'

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const search = new FormData(event.currentTarget).get('search')
    const params = new URLSearchParams()
    if (typeof search === 'string' && search.trim()) {
      params.set('search', search.trim())
    }
    navigate(`/tienda?${params}`)
  }

  return (
    <>
      <SiteStrip>Existencias actualizadas al momento</SiteStrip>

      <header className="site-header">
        <div className="site-header__bar">
          <BrandLink />
          <form className="search" role="search" onSubmit={handleSearch}>
            <label htmlFor="search" className="visually-hidden">
              Buscar productos
            </label>
            <input
              id="search"
              name="search"
              type="search"
              placeholder="Busca por nombre o categoría"
              defaultValue={searchParams.get('search') ?? ''}
              key={searchParams.get('search') ?? ''}
            />
            <button type="submit">Buscar</button>
          </form>
          <div className="header-actions">
            <Link to="/" className="login-link" aria-label="Ir a la página de inicio">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 11.5 12 4l9 7.5" />
                <path d="M5.5 10v10h13V10" />
                <path d="M10 20v-6h4v6" />
              </svg>
              <span className="login-link__text">Inicio</span>
            </Link>
            <SessionLinks />
            <Link
              to="/carrito"
              className="cart-link"
              aria-label={
                cart.count === 1
                  ? 'Carrito, 1 pieza'
                  : `Carrito, ${cart.count} piezas`
              }
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 4h2.2l2.3 11h10.2l2-8H6.4" />
                <circle cx="9" cy="19" r="1.3" />
                <circle cx="17" cy="19" r="1.3" />
              </svg>
              Carrito
              <span className="cart-link__count" aria-hidden="true">
                {cart.count}
              </span>
            </Link>
          </div>
        </div>

        <nav className="aisles" aria-label="Categorías">
          <Link
            to="/tienda"
            className="aisle"
            aria-current={activeCategory ? undefined : 'page'}
          >
            Todo
          </Link>
          {categories?.map((category) => (
            <Link
              key={category.slug}
              to={`/tienda?category=${category.slug}`}
              className="aisle"
              aria-current={activeCategory === category.slug ? 'page' : undefined}
            >
              {category.name}
              <span className="aisle__count">{category.productCount}</span>
            </Link>
          ))}
        </nav>
      </header>

      <main className={isRoot ? undefined : 'page'}>
        <Outlet />
      </main>

      <WhatsAppBanner />
      <SiteFooter />
    </>
  )
}
