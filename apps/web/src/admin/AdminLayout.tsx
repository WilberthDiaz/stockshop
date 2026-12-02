import { Suspense, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import type { Role } from '../api/client'
import { useLogout, useMe } from '../auth/auth'

interface MenuItem {
  label: string
  // Sin "to": la pantalla aún no existe y se muestra como "Próximamente"
  to?: string
  roles?: Role[]
}

// Mismo orden que el diseño (Admin — inventario.pdf)
const MENU: MenuItem[] = [
  { label: 'Resumen' },
  { label: 'Inventario', to: '/admin/inventario' },
  { label: 'Nómina', to: '/admin/nomina' },
  { label: 'Empleados', to: '/admin/empleados' },
  { label: 'Ventas' },
  { label: 'Ver la tienda', to: '/tienda' },
  { label: 'Proveedores' },
  { label: 'Usuarios', to: '/admin/usuarios' },
  { label: 'Auditoría', to: '/admin/auditoria', roles: ['SUPERADMIN'] },
]

export function AdminLayout() {
  const { data: user } = useMe()
  const logout = useLogout()
  const navigate = useNavigate()
  const location = useLocation()
  // En pantallas chicas el menú se abre con un botón
  const [menuOpen, setMenuOpen] = useState(false)
  const [lastPath, setLastPath] = useState(location.pathname)

  // Al cambiar de página, el menú del celular se cierra
  if (location.pathname !== lastPath) {
    setLastPath(location.pathname)
    setMenuOpen(false)
  }

  if (!user) return null // RequireAuth ya se encarga de mandar a /login

  const items = MENU.filter((item) => !item.roles || item.roles.includes(user.role))

  function handleLogout() {
    logout.mutate(undefined, {
      onSettled: () => navigate('/login', { replace: true }),
    })
  }

  return (
    <div className="admin">
      <aside className="admin-side">
        <div className="admin-side__top">
          <Link to="/admin" className="admin-brand">
            <img
              className="admin-brand__logo"
              src="/gallo-horizontal-claro.png"
              alt="Refrigeración El Gallo"
              width="170"
              height="66"
            />
          </Link>
          <button
            type="button"
            className="admin-side__toggle"
            aria-expanded={menuOpen}
            aria-controls="admin-menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? 'Cerrar' : 'Menú'}
          </button>
        </div>

        <div
          id="admin-menu"
          className="admin-side__body"
          data-open={menuOpen ? 'true' : 'false'}
        >
          <nav aria-label="Panel de administración">
            <ul className="admin-nav">
              {items.map((item) => (
                <li key={item.label}>
                  {item.to ? (
                    <NavLink
                      to={item.to}
                      end={item.to === '/'}
                      className="admin-nav__link"
                    >
                      {item.label}
                    </NavLink>
                  ) : (
                    <span className="admin-nav__link admin-nav__link--soon" aria-disabled="true">
                      {item.label}
                      <span className="admin-nav__soon">Próximamente</span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          <div className="admin-user">
            <span className="admin-user__name">{user.name}</span>
            <span className="admin-user__email">{user.email}</span>
            <span className="admin-user__role">
              {user.role === 'SUPERADMIN' ? 'Superusuario' : 'Administrador'}
            </span>
            <button
              type="button"
              className="admin-user__logout"
              onClick={handleLogout}
              disabled={logout.isPending}
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </aside>

      <main className="admin-main">
        {/* Cada pantalla del panel se descarga al abrirla; el menú se queda */}
        <Suspense fallback={<p className="status">Cargando…</p>}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  )
}
