import { business } from '../lib/business'

// Portada de la página principal: solo se muestra sin búsqueda ni categoría
export function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero__inner">
        <div className="hero__copy">
          <span className="hero__badge">Existencias al momento</span>
          <h1 id="hero-title" className="hero__title">
            Reparamos hoy, disfruta siempre
          </h1>
          <p className="hero__lead">
            Refacciones para refrigeración y línea blanca.
            Consulta lo que hay en inventario y pide tu cotización.
          </p>
          <div className="hero__actions">
            <a href="#catalogo" className="cta cta--red">
              Ver catálogo
            </a>
            <a
              href={business.quoteHref}
              className="cta cta--outline"
              target="_blank"
              rel="noreferrer"
            >
              Pedir cotización
            </a>
          </div>
        </div>
        <div className="hero__art">
          <div className="hero__logo">
            <img
              src="/gallo-marca-color.png"
              alt="Logo de Refrigeración El Gallo"
              width="640"
              height="613"
            />
          </div>
        </div>
      </div>
    </section>
  )
}
