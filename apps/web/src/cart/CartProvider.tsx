import { useEffect, useMemo, useReducer, type ReactNode } from 'react'
import type { StoreProduct } from '../api/client'
import { CartContext, type CartContextValue } from './CartContext'
import {
  CART_STORAGE_KEY,
  cartCount,
  cartReducer,
  cartSubtotal,
  loadCart,
  parseCart,
  saveCart,
} from './cart'

export function CartProvider({ children }: { children: ReactNode }) {
  // El tercer argumento lee localStorage una sola vez, al montar
  const [items, dispatch] = useReducer(cartReducer, undefined, loadCart)

  // Cada cambio se guarda en el navegador
  useEffect(() => {
    saveCart(items)
  }, [items])

  // Si el cliente tiene la tienda abierta en otra pestaña y agrega algo
  // allá, el evento "storage" nos avisa y actualizamos esta pestaña.
  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key === CART_STORAGE_KEY) {
        dispatch({ type: 'replace', items: parseCart(event.newValue) })
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  // dispatch nunca cambia, así que estas funciones se crean una sola vez
  // y se pueden usar como dependencia de un useEffect sin re-ejecutarlo.
  const actions = useMemo(
    () => ({
      add: (product: StoreProduct, quantity = 1) =>
        dispatch({ type: 'add', product, quantity }),
      setQuantity: (productId: number, quantity: number) =>
        dispatch({ type: 'setQuantity', productId, quantity }),
      remove: (productId: number) => dispatch({ type: 'remove', productId }),
      sync: (product: StoreProduct) => dispatch({ type: 'sync', product }),
      markUnavailable: (productId: number) =>
        dispatch({ type: 'unavailable', productId }),
    }),
    [],
  )

  const value = useMemo<CartContextValue>(
    () => ({
      ...actions,
      items,
      count: cartCount(items),
      subtotal: cartSubtotal(items),
      quantityOf: (productId) =>
        items.find((item) => item.productId === productId)?.quantity ?? 0,
    }),
    [items, actions],
  )

  return <CartContext value={value}>{children}</CartContext>
}
