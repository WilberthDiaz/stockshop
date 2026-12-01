import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useCatalog, useCategories } from '../api/store'
import { useCart } from '../cart/CartContext'
import { ProductCard } from '../components/ProductCard'
import { SiteFooter } from '../components/SiteFooter'
import { business, whatsappLink } from '../lib/business'

// Página de presentación de la empresa ("/"): puerta de entrada a los
// servicios del taller y a la tienda en línea (que vive en /tienda).
// Diseño: docs/superpowers/specs/2026-12-01-pagina-inicio-design.md

const iconProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

const WrenchIcon = ({ size = 40 }: { size?: number }) => (
  <svg width={size} height={size} {...iconProps}>
    <path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-2.5-.5-.5-2.5z" />
  </svg>
)

const CartIcon = ({ size = 40 }: { size?: number }) => (
  <svg width={size} height={size} {...iconProps}>
    <path d="M3 4h2.2l2.3 11h10.2l2-8H6.4" />
    <circle cx="9" cy="19" r="1.3" />
    <circle cx="17" cy="19" r="1.3" />
  </svg>
)

const SERVICES: { title: string; text: string; icon: ReactNode }[] = [
  {
    title: 'Mantenimiento',
    text: 'Limpieza y revisión preventiva para que tu equipo dure más y gaste menos.',
    icon: (
      <svg width="40" height="40" {...iconProps}>
        <path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8" />
      </svg>
    ),
  },
  {
    title: 'Reparaciones',
    text: 'Reparamos refrigeradores, lavadoras, secadoras, estufas y minisplits, con refacciones de nuestro inventario.',
    icon: <WrenchIcon />,
  },
  {
    title: 'Instalación de minisplit',
    text: 'Instalamos tu minisplit con tubería, vacío y arranque. Equipo nuevo o el que ya tienes.',
    icon: (
      <svg width="40" height="40" {...iconProps}>
        <rect x="3" y="5" width="18" height="8" rx="2" />
        <path d="M7 17l-1 3M12 17v3M17 17l1 3" />
      </svg>
    ),
  },
  {
    title: 'Diagnóstico',
    text: 'Revisamos tu aparato y te decimos qué tiene y cuánto cuesta antes de repararlo.',
    icon: (
      <svg width="40" height="40" {...iconProps}>
        <circle cx="11" cy="11" r="6.5" />
        <path d="M16 16l4.5 4.5" />
      </svg>
    ),
  },
]

// Qué se hace con cada aparato (los de línea blanca que atiende el taller)
const APPLIANCE_SERVICES: { name: string; note?: string; items: string[] }[] = [
  {
    name: 'Refrigeradores',
    note: '1, 2 y 3 puertas',
    items: [
      'No enfría o enfría poco',
      'Compresor, capacitor y relevador',
      'Termostato, ventilador y deshielo',
      'Fugas y recarga de gas',
      'Empaques y bisagras de puerta',
      'Tarjeta electrónica',
      'Ruidos y exceso de escarcha',
    ],
  },
  {
    name: 'Lavadoras',
    note: '1 y 2 tinas',
    items: [
      'No lava, no vacía o no centrifuga',
      'Bomba de drenaje y mangueras',
      'Banda, motor y transmisión',
      'Rodamientos y retenes',
      'Timer y tarjeta electrónica',
      'Fugas de agua',
      'Ruidos y vibración',
    ],
  },
  {
    name: 'Secadoras',
    items: [
      'No calienta',
      'Resistencia y termostato',
      'Banda, tambor y motor',
      'Timer y tarjeta electrónica',
      'Limpieza de ductos de ventilación',
    ],
  },
  {
    name: 'Minisplits',
    items: [
      'Instalación completa',
      'Mantenimiento y limpieza',
      'Fugas y carga de gas',
      'Tarjeta, sensores y motores',
      'Reubicación y desmontaje',
    ],
  },
  {
    name: 'Estufas y hornos',
    items: [
      'Quemadores y válvulas',
      'Encendedores y perillas',
      'Termostato del horno',
      'Mantenimiento y limpieza',
    ],
  },
]

const STEPS = [
  {
    title: 'Nos cuentas la falla',
    text: 'Por WhatsApp, por teléfono o en el formulario de esta página.',
  },
  {
    title: 'Orden de servicio',
    text: 'Registramos tu aparato y su condición. Si se lo lleva el técnico, firmas de conformidad.',
  },
  {
    title: 'Reparación',
    text: 'Con piezas de nuestro propio inventario, para no esperar de más.',
  },
  {
    title: 'Entrega y recibo',
    text: 'Te entregamos el aparato y te mandamos tu recibo en PDF por WhatsApp.',
  },
]

const ABOUT_POINTS = [
  ['Inventario propio', 'las piezas están aquí, sin esperar a que lleguen.'],
  [
    'Todo por escrito',
    'orden de servicio y recibo, para que sepas qué se hizo y cuánto costó.',
  ],
  ['Trato directo', 'te contestamos por WhatsApp.'],
]

const APPLIANCE_OPTIONS = [
  'Refrigerador',
  'Lavadora',
  'Secadora',
  'Minisplit',
  'Estufa',
  'Otro',
]

function Check() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  )
}

function InicioHeader() {
  const [menuOpen, setMenuOpen] = useState(false)
  const cart = useCart()
  const closeMenu = () => setMenuOpen(false)

  return (
    <>
      <div className="site-strip">
        <div className="site-strip__inner">
          <span>
            {business.address.join(', ')}
            {business.hours ? ` · ${business.hours}` : ''}
          </span>
          <span>
            <a href={business.whatsappHref} target="_blank" rel="noreferrer">
              WhatsApp {business.whatsapp}
            </a>{' '}
            · <a href={business.phoneHref}>Tel. {business.phone}</a>
          </span>
        </div>
      </div>

      <header className="ini-header">
        <div className="ini-header__bar">
          <button
            type="button"
            className="ini-icon-btn ini-menu-btn"
            aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={menuOpen}
            aria-controls="ini-menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d={menuOpen ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} />
            </svg>
          </button>

          <Link to="/" className="brand ini-brand">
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

          <Link
            to="/carrito"
            className="ini-icon-btn ini-cart"
            aria-label={
              cart.count === 1 ? 'Carrito, 1 pieza' : `Carrito, ${cart.count} piezas`
            }
          >
            <CartIcon size={24} />
            {cart.count > 0 && (
              <span className="ini-cart__count" aria-hidden="true">
                {cart.count}
              </span>
            )}
          </Link>

          <nav
            id="ini-menu"
            className={menuOpen ? 'ini-nav is-open' : 'ini-nav'}
            aria-label="Principal"
          >
            <a href="#inicio" aria-current="page" onClick={closeMenu}>
              Inicio
            </a>
            <a href="#servicios" onClick={closeMenu}>
              Servicios
            </a>
            <Link to="/tienda">Tienda en línea</Link>
            <a href="#nosotros" onClick={closeMenu}>
              Nosotros
            </a>
            <a href="#contacto" onClick={closeMenu}>
              Contacto
            </a>
          </nav>

          <Link to="/tienda" className="cta cta--red ini-header__cta">
            <CartIcon size={20} />
            Ir a la tienda
          </Link>
        </div>
      </header>
    </>
  )
}

function Portada() {
  return (
    <section id="inicio" className="hero" aria-labelledby="ini-hero-title">
      <div className="hero__inner">
        <div className="hero__copy">
          <span className="hero__badge">Taller y refaccionaria</span>
          <h1 id="ini-hero-title" className="hero__title">
            Tu refrigeración y línea blanca, en buenas manos
          </h1>
          <p className="hero__lead">
            Reparamos, damos mantenimiento e instalamos minisplits. Y si prefieres
            hacerlo tú, compra las refacciones en nuestra tienda en línea.
          </p>
          <div className="hero__actions">
            <a href="#servicios" className="cta cta--red">
              Ver servicios
            </a>
            <Link to="/tienda" className="cta cta--outline">
              Visitar la tienda en línea
            </Link>
          </div>
          <ul className="ini-checks">
            <li>
              <Check />
              Orden de servicio y recibo en PDF
            </li>
            <li>
              <Check />
              Piezas con existencia al momento
            </li>
          </ul>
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

function Accesos() {
  return (
    <section className="band" aria-label="¿Qué necesitas?">
      <div className="band__inner ini-entries">
        <a href="#servicios" className="ini-entry">
          <WrenchIcon size={48} />
          <h2 className="ini-entry__title">Necesito un servicio</h2>
          <p>
            Mantenimiento, compostura e instalación. Cuéntanos qué le pasa a tu
            aparato y te damos una orden de servicio.
          </p>
          <span className="ini-entry__go">Ver servicios →</span>
        </a>
        <Link to="/tienda" className="ini-entry">
          <CartIcon size={48} />
          <h2 className="ini-entry__title">Quiero comprar refacciones</h2>
          <p>
            Compresores, gas, capacitores, minisplits y herramienta. Consulta lo
            que hay en existencia y paga en línea.
          </p>
          <span className="ini-entry__go">Entrar a la tienda →</span>
        </Link>
      </div>
    </section>
  )
}

function Servicios() {
  return (
    <section id="servicios" className="ini-section" aria-labelledby="ini-servicios-title">
      <div className="ini-section__inner">
        <header className="ini-heading">
          <p className="ini-eyebrow">Servicios</p>
          <h2 id="ini-servicios-title" className="ini-title">
            Lo que hacemos en el taller y en tu casa
          </h2>
        </header>
        <ul className="ini-cards">
          {SERVICES.map((service) => (
            <li key={service.title} className="ini-card">
              <span className="ini-card__icon">{service.icon}</span>
              <h3 className="ini-card__title">{service.title}</h3>
              <p>{service.text}</p>
            </li>
          ))}
        </ul>
        <h3 className="ini-subtitle">Qué hacemos con cada aparato</h3>
        <ul className="ini-appliance-grid">
          {APPLIANCE_SERVICES.map((appliance) => (
            <li key={appliance.name} className="ini-appliance">
              <div className="ini-appliance__head">
                <h4>{appliance.name}</h4>
                {appliance.note && <span>{appliance.note}</span>}
              </div>
              <ul>
                {appliance.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </li>
          ))}
          <li className="ini-appliance ini-appliance--cta">
            <h4>¿No ves tu aparato?</h4>
            <p>Escríbenos y te decimos si lo podemos reparar.</p>
            <a
              className="cta cta--red"
              href={business.quoteHref}
              target="_blank"
              rel="noreferrer"
            >
              Escribir por WhatsApp
            </a>
          </li>
        </ul>
      </div>
    </section>
  )
}

function ComoTrabajamos() {
  return (
    <section className="ini-steps" aria-labelledby="ini-steps-title">
      <div className="ini-section__inner">
        <h2 id="ini-steps-title" className="ini-title ini-title--light">
          Así trabajamos
        </h2>
        <ol className="ini-steps__list">
          {STEPS.map((step) => (
            <li key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function Tienda() {
  const { data: categories } = useCategories()
  const { data, isPending, isError } = useCatalog({ sort: 'newest', page: 1 })
  const featured = data?.data.slice(0, 4) ?? []

  return (
    <section id="tienda" className="ini-section" aria-labelledby="ini-tienda-title">
      <div className="ini-section__inner">
        <div className="ini-heading-row">
          <header className="ini-heading">
            <p className="ini-eyebrow">Tienda en línea</p>
            <h2 id="ini-tienda-title" className="ini-title">
              Refacciones y equipo a un clic
            </h2>
          </header>
          <Link to="/tienda" className="cta cta--red">
            Ver todo el catálogo →
          </Link>
        </div>

        {categories && categories.length > 0 && (
          <ul className="tiles">
            {categories.map((category) => (
              <li key={category.slug}>
                <Link to={`/tienda?category=${category.slug}`} className="tile">
                  <span className="tile__name">{category.name}</span>
                  <span className="tile__count">
                    {category.productCount === 1
                      ? '1 producto'
                      : `${category.productCount} productos`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {isPending && <p className="status">Cargando productos…</p>}
        {isError && (
          <p className="status status--error" role="alert">
            No pudimos cargar los productos. Puedes verlos en la{' '}
            <Link to="/tienda">tienda</Link>.
          </p>
        )}
        {featured.length > 0 && (
          <ul className="product-grid">
            {featured.map((product) => (
              <li key={product.id}>
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function Nosotros() {
  return (
    <section id="nosotros" className="band" aria-labelledby="ini-nosotros-title">
      <div className="band__inner ini-about">
        {business.aboutPhoto && (
          <img
            className="ini-about__photo"
            src={business.aboutPhoto}
            alt="Nuestro taller"
            loading="lazy"
          />
        )}
        <div className="ini-about__copy">
          <p className="ini-eyebrow">Nosotros</p>
          <h2 id="ini-nosotros-title" className="ini-title">
            Un taller con refaccionaria propia
          </h2>
          {business.about && <p className="ini-about__text">{business.about}</p>}
          <ul className="ini-points">
            {ABOUT_POINTS.map(([lead, rest]) => (
              <li key={lead}>
                <Check />
                <span>
                  <strong>{lead}:</strong> {rest}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

function Contacto() {
  const [sent, setSent] = useState<string | null>(null)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const field = (name: string) => String(form.get(name) ?? '').trim()
    const href = whatsappLink(
      [
        'Hola, quiero solicitar un servicio.',
        `Nombre: ${field('name')}`,
        `Teléfono: ${field('phone')}`,
        `Aparato: ${field('appliance')}`,
        `Falla: ${field('fault')}`,
      ].join('\n'),
    )
    window.open(href, '_blank', 'noopener')
    setSent(href)
  }

  return (
    <section id="contacto" className="ini-section" aria-labelledby="ini-contacto-title">
      <div className="ini-section__inner ini-contact">
        <div className="ini-contact__info">
          <p className="ini-eyebrow">Contacto</p>
          <h2 id="ini-contacto-title" className="ini-title">
            Pide tu servicio o cotización
          </h2>
          <ul className="ini-contact__list">
            <li>
              <strong>WhatsApp:</strong>{' '}
              <a href={business.whatsappHref} target="_blank" rel="noreferrer">
                {business.whatsapp}
              </a>
            </li>
            <li>
              <strong>Teléfono:</strong> <a href={business.phoneHref}>{business.phone}</a>{' '}
              · <a href={business.tollFreeHref}>{business.tollFree}</a>
            </li>
            <li>
              <strong>Correo:</strong>{' '}
              <a href={`mailto:${business.email}`}>{business.email}</a>
            </li>
            <li>
              <strong>Dirección:</strong> {business.address.join(', ')}
            </li>
            {business.hours && (
              <li>
                <strong>Horario:</strong> {business.hours}
              </li>
            )}
          </ul>
          {business.mapEmbedUrl ? (
            <iframe
              className="ini-map"
              title="Mapa de ubicación de Refrigeración El Gallo"
              src={business.mapEmbedUrl}
              loading="lazy"
            />
          ) : (
            <a
              className="cta cta--navy ini-map-link"
              href={business.mapsHref}
              target="_blank"
              rel="noreferrer"
            >
              Ver ubicación en Google Maps
            </a>
          )}
        </div>

        <form className="ini-form" onSubmit={handleSubmit}>
          <h3 className="ini-form__title">Solicita tu servicio</h3>
          <label>
            Nombre
            <input name="name" type="text" autoComplete="name" required />
          </label>
          <label>
            Teléfono o WhatsApp
            <input
              name="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="10 dígitos"
              pattern="[0-9 \-]{10,14}"
              title="Escribe tu número de 10 dígitos"
              required
            />
          </label>
          <label>
            ¿Qué aparato es?
            <select name="appliance" defaultValue="Refrigerador">
              {APPLIANCE_OPTIONS.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </label>
          <label>
            ¿Qué le pasa?
            <textarea name="fault" rows={3} placeholder="Describe la falla" required />
          </label>
          <button type="submit" className="cta cta--red ini-form__submit">
            Enviar por WhatsApp
          </button>
          <p className="ini-form__note" role="status">
            {sent ? (
              <>
                Se abrió WhatsApp con tu solicitud. Si no se abrió,{' '}
                <a href={sent} target="_blank" rel="noreferrer">
                  ábrelo aquí
                </a>
                .
              </>
            ) : (
              'Te contestamos por WhatsApp para darte la orden de servicio.'
            )}
          </p>
        </form>
      </div>
    </section>
  )
}

export function InicioPage() {
  return (
    <>
      <InicioHeader />
      <main>
        <Portada />
        <Accesos />
        <Servicios />
        <ComoTrabajamos />
        <Tienda />
        <Nosotros />
        <Contacto />
      </main>
      <SiteFooter />
    </>
  )
}
