import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { business } from '../lib/business'

// Piezas del encabezado que comparten la página de inicio y la tienda

// Franja azul de arriba: un texto a la izquierda; WhatsApp y teléfono a la derecha
export function SiteStrip({ children }: { children: ReactNode }) {
  return (
    <div className="site-strip">
      <div className="site-strip__inner">
        <span>{children}</span>
        <span>
          <a href={business.whatsappHref} target="_blank" rel="noreferrer">
            WhatsApp {business.whatsapp}
          </a>{' '}
          · <a href={business.phoneHref}>Tel. {business.phone}</a>
        </span>
      </div>
    </div>
  )
}

// Logo + nombre; siempre lleva a la página de inicio
export function BrandLink({ className = 'brand' }: { className?: string }) {
  return (
    <Link
      to="/"
      className={className}
      aria-label="Refrigeración El Gallo, ir al inicio"
    >
      <img
        className="brand__logo"
        src="/gallo-horizontal.png"
        alt="Refrigeración El Gallo"
        width="180"
        height="68"
      />
    </Link>
  )
}
