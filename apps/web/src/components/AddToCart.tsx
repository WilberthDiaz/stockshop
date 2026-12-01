import { useState } from 'react'
import { Link } from 'react-router'
import type { StoreProduct } from '../api/client'
import { useCart } from '../cart/CartContext'
import { QuantityStepper } from './QuantityStepper'

// Bloque de compra en la página de producto
export function AddToCart({ product }: { product: StoreProduct }) {
  const cart = useCart()
  const inCart = cart.quantityOf(product.id)
  // Lo que todavía se puede agregar sin pasar del stock
  const remaining = product.stock - inCart
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState<number | null>(null)
  const safeQuantity = Math.min(quantity, Math.max(remaining, 1))

  function handleAdd() {
    cart.add(product, safeQuantity)
    setAdded(safeQuantity)
    setQuantity(1)
  }

  return (
    <div className="buy-box">
      {remaining > 0 ? (
        <div className="buy-box__row">
          <QuantityStepper
            id={`qty-${product.id}`}
            label="Cantidad"
            value={safeQuantity}
            max={remaining}
            onChange={(value) => {
              setQuantity(value)
              setAdded(null)
            }}
          />
          <button type="button" className="button button--primary" onClick={handleAdd}>
            Agregar al carrito
          </button>
        </div>
      ) : (
        <p className="buy-box__full">
          Ya tienes en tu carrito todas las piezas disponibles.
        </p>
      )}

      {/* role="status" hace que el lector de pantalla anuncie el mensaje */}
      <p className="buy-box__note" role="status">
        {added !== null && (
          <>
            {added === 1 ? 'Agregaste 1 pieza.' : `Agregaste ${added} piezas.`}{' '}
          </>
        )}
        {inCart > 0 && (
          <>
            Tienes {inCart} en tu carrito · <Link to="/carrito">Ver carrito</Link>
          </>
        )}
      </p>
    </div>
  )
}
