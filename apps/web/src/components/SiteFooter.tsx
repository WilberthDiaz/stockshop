import { business } from '../lib/business'

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <div className="site-footer__brand">
          <span className="site-footer__logo">
            <img src="/gallo-marca-color.png" alt="" width="58" height="56" />
          </span>
          <span className="site-footer__name">{business.name}</span>
          <span>Refacciones para refrigeración y línea blanca.</span>
        </div>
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
        </div>
      </div>
    </footer>
  )
}
