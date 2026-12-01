import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { CartProvider } from './cart/CartProvider'
import { Layout } from './components/Layout'
import { CartPage } from './pages/CartPage'
import { CatalogPage } from './pages/CatalogPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { ProductPage } from './pages/ProductPage'

const queryClient = new QueryClient({
  defaultOptions: {
    // Un 404 no se arregla reintentando; otros errores se reintentan una vez
    queries: { retry: 1, staleTime: 30_000 },
  },
})

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <CatalogPage /> },
      { path: '/productos/:slug', element: <ProductPage /> },
      { path: '/carrito', element: <CartPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      {/* El carrito envuelve al router para que cualquier página lo use */}
      <CartProvider>
        <RouterProvider router={router} />
      </CartProvider>
    </QueryClientProvider>
  )
}
