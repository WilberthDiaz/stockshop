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
import { business } from '../lib/business'
import { SiteFooter } from './SiteFooter'
import { WhatsAppBanner } from './WhatsAppBanner'

export function Layout() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const activeCategory = searchParams.get('category')
  const { data: categories } = useCategories()
  const cart = useCart()
  // La portada (CatalogPage en "/") dibuja su propio ancho; las demás páginas usan .page
  const isRoot = location.pathname === '/'

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const search = new FormData(event.currentTarget).get('search')
    const params = new URLSearchParams()
    if (typeof search === 'string' && search.trim()) {
      params.set('search', search.trim())
    }
    navigate(`/?${params}`)
  }

  return (
    <>
      <div className="site-strip">
        <div className="site-strip__inner">
          <span>Existencias actualizadas al momento</span>
          <span>
            <a href={business.whatsappHref} target="_blank" rel="noreferrer">
              WhatsApp {business.whatsapp}
            </a>{' '}
            · <a href={business.phoneHref}>Tel. {business.phone}</a>
          </span>
        </div>
      </div>

      <header className="site-header">
        <div className="site-header__bar">
          <Link to="/" className="brand">
            <img
              className="brand__mark"
              src="/gallo-marca-color.png"
              alt=""
              width="54"
              height="52"
            />
            <span className="brand__text">
              <span className="brand__top">Refrigeración</span>
              <span className="brand__name">El Gallo</span>
            </span>
          </Link>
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
            {/* La pantalla de login llega con la parte 1 del admin; por ahora /login da "no encontrada" */}
            <Link to="/login" className="login-link">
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
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
              </svg>
              Iniciar sesión
            </Link>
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
            to="/"
            className="aisle"
            aria-current={activeCategory ? undefined : 'page'}
          >
            Todo
          </Link>
          {categories?.map((category) => (
            <Link
              key={category.slug}
              to={`/?category=${category.slug}`}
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
