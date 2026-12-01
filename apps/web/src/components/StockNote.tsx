import { LOW_STOCK_FOR_CUSTOMERS, stockLabel } from '../lib/format'

export function StockNote({ stock }: { stock: number }) {
  const low = stock <= LOW_STOCK_FOR_CUSTOMERS
  return (
    <p className={low ? 'stock-note stock-note--low' : 'stock-note'}>
      {stockLabel(stock)}
    </p>
  )
}
