import { Link } from 'react-router'
import type { StoreProduct } from '../api/client'
import { useCart } from '../cart/CartContext'
import { PriceTag } from './PriceTag'
import { ProductImage } from './ProductImage'
import { StockNote } from './StockNote'

export function ProductCard({ product }: { product: StoreProduct }) {
  const cart = useCart()
  const inCart = cart.quantityOf(product.id)
  const full = inCart >= product.stock

  return (
    <article className="product-card">
      {/* La foto repite el enlace del nombre: se oculta al lector de pantalla y al Tab */}
      <Link
        to={`/productos/${product.slug}`}
        className="product-card__media"
        tabIndex={-1}
        aria-hidden="true"
      >
        <ProductImage name={product.name} imageUrl={product.imageUrl} />
      </Link>
      <div className="product-card__body">
        {product.category && (
          <p className="product-card__cat">{product.category.name}</p>
        )}
        <h2 className="product-card__name">
          <Link to={`/productos/${product.slug}`}>{product.name}</Link>
        </h2>
        <div className="product-card__meta">
          <PriceTag price={product.price} />
          <StockNote stock={product.stock} />
        </div>
        <button
          type="button"
          className="button button--buy"
          onClick={() => cart.add(product, 1)}
          disabled={full}
          aria-label={`Agregar ${product.name} al carrito`}
        >
          {full ? 'Sin más piezas' : 'Agregar al carrito'}
        </button>
        {inCart > 0 && (
          <span className="product-card__in-cart">En tu carrito: {inCart}</span>
        )}
      </div>
    </article>
  )
}
