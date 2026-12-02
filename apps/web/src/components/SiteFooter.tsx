import { Link } from 'react-router'
import { business } from '../lib/business'

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <div className="site-footer__brand">
          <img
            className="site-footer__logo"
            src="/gallo-horizontal-claro.png"
            alt={business.name}
            width="190"
            height="74"
          />
          <span>Taller y refaccionaria de refrigeración y línea blanca.</span>
        </div>
        <nav className="site-footer__col" aria-label="Secciones del sitio">
          <h2>Sitio</h2>
          <Link to="/#servicios">Servicios</Link>
          <Link to="/tienda">Tienda en línea</Link>
          <Link to="/#nosotros">Nosotros</Link>
          <Link to="/#contacto">Contacto</Link>
        </nav>
        <div className="site-footer__col">
          <h2>Contacto</h2>
          <a href={business.phoneHref}>{business.phone}</a>
          <a href={business.tollFreeHref}>{business.tollFree}</a>
          <a href={`mailto:${business.email}`}>{business.email}</a>
        </div>
        <div className="site-footer__col">
          <h2>Visítanos</h2>
          {business.address.map((line) => (
            <span key={line}>{line}</span>
          ))}
          {business.hours && <span>{business.hours}</span>}
        </div>
      </div>
    </footer>
  )
}
