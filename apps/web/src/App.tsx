import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createBrowserRouter,
  type Location,
  Navigate,
  Outlet,
  RouterProvider,
  ScrollRestoration,
} from 'react-router'
import { lazy, Suspense } from 'react'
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

// El panel de admin se descarga aparte, solo cuando alguien entra a él:
// los clientes de la tienda no bajan el código de inventario, nómina, etc.
const AdminLayout = lazy(() =>
  import('./admin/AdminLayout').then((m) => ({ default: m.AdminLayout })),
)
const AdminNotFoundPage = lazy(() =>
  import('./admin/AdminNotFoundPage').then((m) => ({ default: m.AdminNotFoundPage })),
)
const InventoryPage = lazy(() =>
  import('./admin/inventory/InventoryPage').then((m) => ({ default: m.InventoryPage })),
)
const ProductFormPage = lazy(() =>
  import('./admin/inventory/ProductFormPage').then((m) => ({
    default: m.ProductFormPage,
  })),
)
const CategoriesPage = lazy(() =>
  import('./admin/inventory/CategoriesPage').then((m) => ({ default: m.CategoriesPage })),
)
const ScanPage = lazy(() =>
  import('./admin/inventory/ScanPage').then((m) => ({ default: m.ScanPage })),
)
const LabelsPage = lazy(() =>
  import('./admin/inventory/LabelsPage').then((m) => ({ default: m.LabelsPage })),
)
const UsersPage = lazy(() =>
  import('./admin/users/UsersPage').then((m) => ({ default: m.UsersPage })),
)
const PayrollListPage = lazy(() =>
  import('./admin/payroll/PayrollListPage').then((m) => ({ default: m.PayrollListPage })),
)
const PayrollWeekPage = lazy(() =>
  import('./admin/payroll/PayrollWeekPage').then((m) => ({ default: m.PayrollWeekPage })),
)
const PayrollReceiptsPage = lazy(() =>
  import('./admin/payroll/PayrollReceiptsPage').then((m) => ({
    default: m.PayrollReceiptsPage,
  })),
)
const EmployeesPage = lazy(() =>
  import('./admin/payroll/EmployeesPage').then((m) => ({ default: m.EmployeesPage })),
)
const AuditPage = lazy(() =>
  import('./admin/audit/AuditPage').then((m) => ({ default: m.AuditPage })),
)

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

// Raíz de todas las rutas: al cambiar de pantalla empieza arriba (o en la
// sección del #ancla, ej. /#servicios); con "atrás" regresa a donde estaba.
// Toda página abierta directo (escribiendo la dirección o recargando) recibe la
// misma clave "default"; sin esto, abrir /carrito tomaría la posición guardada
// de otra página. Esas se distinguen por su dirección; las demás, por su clave.
function scrollKey(location: Location): string {
  return location.key === 'default'
    ? location.pathname + location.search
    : location.key
}

function RootRoute() {
  return (
    <>
      <ScrollRestoration getKey={scrollKey} />
      <Suspense fallback={<p className="status">Cargando…</p>}>
        <Outlet />
      </Suspense>
    </>
  )
}

const router = createBrowserRouter([
  {
    element: <RootRoute />,
    children: [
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
