import type { StoreProduct } from '../api/client'

// Una línea del carrito. Guardamos una copia de los datos del producto
// para pintar el carrito sin pedir nada a la API; al abrir /carrito
// se vuelven a consultar por si cambió el precio o el stock.
export interface CartItem {
  productId: number
  slug: string
  name: string
  price: string
  imageUrl: string | null
  // 0 = el producto ya no está a la venta (despublicado o agotado)
  stock: number
  quantity: number
  // true cuando bajamos la cantidad porque ya no había tanto stock
  adjusted?: boolean
}

export type CartAction =
  | { type: 'add'; product: StoreProduct; quantity: number }
  | { type: 'setQuantity'; productId: number; quantity: number }
  | { type: 'remove'; productId: number }
  | { type: 'sync'; product: StoreProduct }
  | { type: 'unavailable'; productId: number }
  | { type: 'replace'; items: CartItem[] }

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(Math.floor(value), min), max)
}

function snapshot(product: StoreProduct) {
  return {
    productId: product.id,
    slug: product.slug,
    name: product.name,
    price: product.price,
    imageUrl: product.imageUrl,
    stock: product.stock,
  }
}

export function cartReducer(items: CartItem[], action: CartAction): CartItem[] {
  switch (action.type) {
    case 'add': {
      const { product } = action
      if (product.stock <= 0 || action.quantity <= 0) return items
      const existing = items.find((item) => item.productId === product.id)
      if (!existing) {
        const quantity = clamp(action.quantity, 1, product.stock)
        return [...items, { ...snapshot(product), quantity }]
      }
      // Nunca más piezas de las que hay en stock
      const quantity = clamp(existing.quantity + action.quantity, 1, product.stock)
      return items.map((item) =>
        item.productId === product.id
          ? { ...snapshot(product), quantity }
          : item,
      )
    }

    case 'setQuantity':
      return items.map((item) =>
        item.productId === action.productId && item.stock > 0
          ? {
              ...item,
              quantity: clamp(action.quantity, 1, item.stock),
              adjusted: false,
            }
          : item,
      )

    case 'remove':
      return items.filter((item) => item.productId !== action.productId)

    case 'sync': {
      const { product } = action
      const current = items.find((item) => item.productId === product.id)
      if (!current) return items
      const quantity =
        product.stock > 0 ? Math.min(current.quantity, product.stock) : current.quantity
      const unchanged =
        current.price === product.price &&
        current.stock === product.stock &&
        current.name === product.name &&
        current.slug === product.slug &&
        current.imageUrl === product.imageUrl &&
        current.quantity === quantity
      // Devolver el mismo arreglo evita renders y escrituras de más
      if (unchanged) return items
      return items.map((item) =>
        item.productId === product.id
          ? {
              ...snapshot(product),
              quantity,
              adjusted: item.adjusted || quantity < item.quantity,
            }
          : item,
      )
    }

    case 'unavailable':
      if (!items.some((i) => i.productId === action.productId && i.stock > 0)) {
        return items
      }
      return items.map((item) =>
        item.productId === action.productId ? { ...item, stock: 0 } : item,
      )

    case 'replace':
      return action.items
  }
}

export function isAvailable(item: CartItem) {
  return item.stock > 0
}

// Piezas que sí se pueden comprar (las no disponibles no cuentan)
export function cartCount(items: CartItem[]) {
  return items.filter(isAvailable).reduce((sum, item) => sum + item.quantity, 0)
}

// Se suma en centavos para no arrastrar errores de punto flotante
export function lineTotal(item: CartItem) {
  return (Math.round(Number(item.price) * 100) * item.quantity) / 100
}

export function cartSubtotal(items: CartItem[]) {
  const cents = items
    .filter(isAvailable)
    .reduce((sum, item) => sum + Math.round(Number(item.price) * 100) * item.quantity, 0)
  return cents / 100
}

// ---------- localStorage ----------

export const CART_STORAGE_KEY = 'stockshop:cart'

function isCartItem(value: unknown): value is CartItem {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    typeof item.productId === 'number' &&
    typeof item.slug === 'string' &&
    typeof item.name === 'string' &&
    typeof item.price === 'string' &&
    (typeof item.imageUrl === 'string' || item.imageUrl === null) &&
    typeof item.stock === 'number' &&
    typeof item.quantity === 'number' &&
    item.quantity > 0
  )
}

// Lo que hay en localStorage lo puede editar cualquiera: se valida
// y se descarta lo que no tenga la forma correcta.
export function parseCart(raw: string | null): CartItem[] {
  if (!raw) return []
  try {
    const data: unknown = JSON.parse(raw)
    if (typeof data !== 'object' || data === null) return []
    const { version, items } = data as { version?: unknown; items?: unknown }
    if (version !== 1 || !Array.isArray(items)) return []
    return items.filter(isCartItem)
  } catch {
    return []
  }
}

export function loadCart(): CartItem[] {
  try {
    return parseCart(localStorage.getItem(CART_STORAGE_KEY))
  } catch {
    // Navegación privada o almacenamiento bloqueado: carrito vacío
    return []
  }
}

export function saveCart(items: CartItem[]) {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ version: 1, items }))
  } catch {
    // Si no se puede guardar, el carrito sigue funcionando en memoria
  }
}
