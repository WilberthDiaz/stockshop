import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { ApiError } from './api/client'
import { meKey } from './auth/auth'
import { CartProvider } from './cart/CartProvider'
import { Layout } from './components/Layout'
import { CartPage } from './pages/CartPage'
import { CatalogPage } from './pages/CatalogPage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { ProductPage } from './pages/ProductPage'

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    // Si cualquier consulta responde 401 (la sesión venció o desactivaron al
    // usuario), se marca "sin sesión" y RequireAuth manda a /login.
    onError: (error, query) => {
      const isMe = query.queryKey[0] === meKey[0]
      if (!isMe && error instanceof ApiError && error.status === 401) {
        queryClient.setQueryData(meKey, null)
      }
    },
  }),
  defaultOptions: {
    // Un 404 no se arregla reintentando; otros errores se reintentan una vez
    queries: {
      retry: (count, error) =>
        !(error instanceof ApiError && [401, 403, 404].includes(error.status)) &&
        count < 1,
      staleTime: 30_000,
    },
  },
})

const router = createBrowserRouter([
  // El login va fuera del Layout de la tienda: pantalla propia, sin encabezado
  { path: '/login', element: <LoginPage /> },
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
