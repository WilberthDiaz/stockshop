const currency = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
})

// "599" -> "$599.00"
export function formatPrice(price: string | number) {
  return currency.format(Number(price))
}

// Si quedan pocas piezas se avisa al cliente; si no, solo "Disponible"
export const LOW_STOCK_FOR_CUSTOMERS = 5

export function stockLabel(stock: number) {
  if (stock <= LOW_STOCK_FOR_CUSTOMERS) {
    return stock === 1 ? 'Queda 1 pieza' : `Quedan ${stock} piezas`
  }
  return 'Disponible'
}
