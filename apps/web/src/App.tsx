import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router'
import { AuditPage } from './admin/audit/AuditPage'
import { AdminLayout } from './admin/AdminLayout'
import { AdminNotFoundPage } from './admin/AdminNotFoundPage'
import { EmployeesPage } from './admin/payroll/EmployeesPage'
import { PayrollListPage } from './admin/payroll/PayrollListPage'
import { PayrollReceiptsPage } from './admin/payroll/PayrollReceiptsPage'
import { PayrollWeekPage } from './admin/payroll/PayrollWeekPage'
import { CategoriesPage } from './admin/inventory/CategoriesPage'
import { InventoryPage } from './admin/inventory/InventoryPage'
import { LabelsPage } from './admin/inventory/LabelsPage'
import { ScanPage } from './admin/inventory/ScanPage'
import { ProductFormPage } from './admin/inventory/ProductFormPage'
import { UsersPage } from './admin/users/UsersPage'
import { ApiError } from './api/client'
import { meKey } from './auth/auth'
import { RequireAuth } from './auth/RequireAuth'
import { CartProvider } from './cart/CartProvider'
import { Layout } from './components/Layout'
import { CartPage } from './pages/CartPage'
import { CatalogPage } from './pages/CatalogPage'
import { InicioPage } from './pages/InicioPage'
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
  // Página de presentación de la empresa: lleva su propio encabezado y pie
  { path: '/', element: <InicioPage /> },
  // Panel de admin: solo personal con sesión (ADMIN o SUPERADMIN)
  {
    path: '/admin',
    element: <RequireAuth roles={['ADMIN', 'SUPERADMIN']} />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          { index: true, element: <Navigate to="/admin/inventario" replace /> },
          { path: 'inventario', element: <InventoryPage /> },
          { path: 'inventario/nuevo', element: <ProductFormPage /> },
          { path: 'inventario/categorias', element: <CategoriesPage /> },
          // Lector de código de barras y etiquetas
          { path: 'inventario/escanear', element: <ScanPage /> },
          { path: 'inventario/etiquetas', element: <LabelsPage /> },
          { path: 'inventario/:id', element: <ProductFormPage /> },
          // Usuarios: entran admins y superusuario; cada quien ve sus acciones
          { path: 'usuarios', element: <UsersPage /> },
          // Nómina semanal: admins capturan y cierran; el superusuario además reabre
          { path: 'nomina', element: <PayrollListPage /> },
          { path: 'nomina/:id', element: <PayrollWeekPage /> },
          { path: 'nomina/:id/recibos', element: <PayrollReceiptsPage /> },
          { path: 'empleados', element: <EmployeesPage /> },
          // Auditoría: solo el superusuario
          {
            element: <RequireAuth roles={['SUPERADMIN']} />,
            children: [{ path: 'auditoria', element: <AuditPage /> }],
          },
          // Cualquier otra dirección bajo /admin: "no encontrada" dentro del panel
          { path: '*', element: <AdminNotFoundPage /> },
        ],
      },
    ],
  },
  {
    element: <Layout />,
    children: [
      { path: '/tienda', element: <CatalogPage /> },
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
