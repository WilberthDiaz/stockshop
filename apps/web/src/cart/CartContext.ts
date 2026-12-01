import { createContext, useContext } from 'react'
import type { StoreProduct } from '../api/client'
import type { CartItem } from './cart'

export interface CartContextValue {
  items: CartItem[]
  count: number
  subtotal: number
  quantityOf: (productId: number) => number
  add: (product: StoreProduct, quantity?: number) => void
  setQuantity: (productId: number, quantity: number) => void
  remove: (productId: number) => void
  sync: (product: StoreProduct) => void
  markUnavailable: (productId: number) => void
}

export const CartContext = createContext<CartContextValue | null>(null)

export function useCart() {
  const cart = useContext(CartContext)
  if (!cart) {
    throw new Error('useCart debe usarse dentro de <CartProvider>')
  }
  return cart
}
