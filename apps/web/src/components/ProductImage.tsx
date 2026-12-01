interface ProductImageProps {
  name: string
  imageUrl: string | null
}

// Si el producto aún no tiene foto, se muestra su inicial en lugar de un hueco
export function ProductImage({ name, imageUrl }: ProductImageProps) {
  if (imageUrl) {
    return <img className="product-image" src={imageUrl} alt={name} />
  }
  return (
    <div className="product-image product-image--empty" aria-hidden="true">
      {name.charAt(0)}
    </div>
  )
}
