import { useEffect } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../api/client'
import { useProduct } from '../api/store'
import { type CartItem, isAvailable, lineTotal } from '../cart/cart'
import { useCart } from '../cart/CartContext'
import { ProductImage } from '../components/ProductImage'
import { QuantityStepper } from '../components/QuantityStepper'
import { StockNote } from '../components/StockNote'
import { formatPrice } from '../lib/format'

export function CartPage() {
  const { items, count, subtotal } = useCart()

  if (items.length === 0) {
    return (
      <div className="empty">
        <p>Tu carrito está vacío.</p>
        <Link to="/tienda">Ir al catálogo</Link>
      </div>
    )
  }

  return (
    <section aria-labelledby="cart-title">
      <h1 id="cart-title" className="catalog-title cart-title">
        Tu carrito
      </h1>

      <div className="cart">
        <ul className="cart-lines">
          {items.map((item) => (
            <CartLine key={item.productId} item={item} />
          ))}
        </ul>

        <aside className="cart-summary" aria-label="Resumen">
          <dl className="cart-summary__rows">
            <div>
              <dt>Piezas</dt>
              <dd>{count}</dd>
            </div>
            <div className="cart-summary__total">
              <dt>Subtotal</dt>
              <dd>{formatPrice(subtotal)}</dd>
            </div>
          </dl>
          {/* El pago llega con la tarea de órdenes, que pide iniciar sesión */}
          <button type="button" className="button button--primary" disabled>
            Continuar con la compra
          </button>
          <p className="cart-summary__note">
            Muy pronto podrás pagar. Para comprar te pediremos iniciar sesión o crear
            una cuenta.
          </p>
        </aside>
      </div>
    </section>
  )
}

function CartLine({ item }: { item: CartItem }) {
  const cart = useCart()
  const { sync, markUnavailable } = cart
  // Se vuelve a consultar el producto: el precio o el stock guardados
  // en el navegador pueden tener días de antigüedad.
  const { data: fresh, error } = useProduct(item.slug)

  useEffect(() => {
    if (fresh) sync(fresh)
  }, [fresh, sync])

  useEffect(() => {
    if (error instanceof ApiError && error.status === 404) {
      markUnavailable(item.productId)
    }
  }, [error, item.productId, markUnavailable])

  const available = isAvailable(item)

  return (
    <li className={available ? 'cart-line' : 'cart-line cart-line--gone'}>
      <Link to={`/productos/${item.slug}`} className="cart-line__image" tabIndex={-1}>
        <ProductImage name={item.name} imageUrl={item.imageUrl} />
      </Link>

      <div className="cart-line__info">
        <Link to={`/productos/${item.slug}`} className="cart-line__name">
          {item.name}
        </Link>
        <p className="cart-line__unit">{formatPrice(item.price)} c/u</p>
        {available ? (
          <StockNote stock={item.stock} />
        ) : (
          <p className="stock-note stock-note--low">Ya no está disponible</p>
        )}
        {available && item.adjusted && (
          <p className="cart-line__notice">
            Ajustamos la cantidad porque ya no hay tantas piezas.
          </p>
        )}
      </div>

      <div className="cart-line__actions">
        {available && (
          <QuantityStepper
            id={`cart-qty-${item.productId}`}
            label={`Cantidad de ${item.name}`}
            value={item.quantity}
            max={item.stock}
            onChange={(value) => cart.setQuantity(item.productId, value)}
          />
        )}
        <button
          type="button"
          className="link-button"
          onClick={() => cart.remove(item.productId)}
        >
          Quitar
        </button>
      </div>

      <p className="cart-line__total">
        {available ? formatPrice(lineTotal(item)) : '—'}
      </p>
    </li>
  )
}
