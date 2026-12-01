import { Link, Navigate, Outlet, useLocation } from 'react-router'
import type { Role } from '../api/client'
import { useMe } from './auth'

// Envuelve rutas que piden sesión. Sin sesión → /login (y al entrar regresa aquí).
// Con sesión pero sin el rol → aviso de permiso.
export function RequireAuth({ roles }: { roles?: Role[] }) {
  const location = useLocation()
  const { data: user, isPending, isError } = useMe()

  if (isPending) {
    return <p className="auth-status">Cargando…</p>
  }
  if (isError) {
    return (
      <p className="auth-status" role="alert">
        No se pudo conectar con el servidor. Recarga la página.
      </p>
    )
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="auth-status" role="alert">
        <p>No tienes permiso para ver esta página.</p>
        <Link to="/admin">Volver al panel</Link>
      </div>
    )
  }
  return <Outlet />
}
