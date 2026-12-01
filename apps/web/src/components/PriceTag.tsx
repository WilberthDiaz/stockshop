import { formatPrice } from '../lib/format'

interface PriceTagProps {
  price: string
  size?: 'card' | 'detail'
}

// La etiqueta amarilla de anaquel: el elemento que distingue a la tienda
export function PriceTag({ price, size = 'card' }: PriceTagProps) {
  return (
    <p className={`price-tag price-tag--${size}`}>
      <span className="visually-hidden">Precio: </span>
      {formatPrice(price)}
    </p>
  )
}
