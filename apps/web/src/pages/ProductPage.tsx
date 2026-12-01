import { Link, useParams } from 'react-router'
import { ApiError } from '../api/client'
import { useProduct } from '../api/store'
import { AddToCart } from '../components/AddToCart'
import { PriceTag } from '../components/PriceTag'
import { ProductImage } from '../components/ProductImage'
import { StockNote } from '../components/StockNote'
import { whatsappLink } from '../lib/business'

export function ProductPage() {
  const { slug = '' } = useParams()
  const { data: product, isPending, error } = useProduct(slug)

  if (isPending) {
    return <p className="status">Cargando producto…</p>
  }

  if (error) {
    const notFound = error instanceof ApiError && error.status === 404
    return (
      <div className="empty">
        <p>
          {notFound
            ? 'Este producto ya no está disponible.'
            : `${error.message}.`}
        </p>
        <Link to="/tienda">Volver al catálogo</Link>
      </div>
    )
  }

  // El código va siempre primero; después, lo que el admin capturó del producto
  const specs = [
    { label: 'Código', value: product.sku },
    ...(product.specs ?? []),
  ]
  const askHref = whatsappLink(
    `Hola, me interesa: ${product.name} (código ${product.sku}).`,
  )

  return (
    <article>
      <div className="product-detail">
        <ProductImage name={product.name} imageUrl={product.imageUrl} />

        <div className="product-detail__info">
          <nav aria-label="Ruta" className="crumbs">
            <Link to="/tienda">Catálogo</Link>
            {product.category && (
              <>
                {' / '}
                <Link to={`/tienda?category=${product.category.slug}`}>
                  {product.category.name}
                </Link>
              </>
            )}
          </nav>

          <h1 className="product-detail__name">{product.name}</h1>
          <PriceTag price={product.price} size="detail" />
          <StockNote stock={product.stock} />
          <AddToCart product={product} />
          <a
            href={askHref}
            className="button"
            target="_blank"
            rel="noreferrer"
          >
            Preguntar por WhatsApp
          </a>
        </div>
      </div>

      <section className="detail-section" aria-labelledby="specs-title">
        <h2 id="specs-title" className="detail-section__title">
          Características
        </h2>
        <dl className="specs">
          {specs.map((spec, index) => (
            <div key={`${spec.label}-${index}`} className="specs__row">
              <dt>{spec.label}</dt>
              <dd>{spec.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {product.description && (
        <section className="detail-section" aria-labelledby="description-title">
          <h2 id="description-title" className="detail-section__title">
            Descripción
          </h2>
          <p className="product-detail__description">{product.description}</p>
        </section>
      )}
    </article>
  )
}
