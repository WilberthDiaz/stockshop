import { Link } from 'react-router'
import { useLogout, useMe } from '../auth/auth'

const UserIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
  </svg>
)

// Encabezado de la tienda: sin sesión → "Iniciar sesión".
// Con sesión → quién está conectado, "Ir al panel" y "Cerrar sesión",
// para que nadie entre a la cuenta de otra persona sin darse cuenta.
export function SessionLinks() {
  const { data: user, isPending } = useMe()
  const logout = useLogout()

  // Mientras se pregunta a la API no se muestra nada (evita parpadeos)
  if (isPending) return null

  if (!user) {
    return (
      <Link to="/login" className="login-link">
        <UserIcon />
        <span className="login-link__text">Iniciar sesión</span>
      </Link>
    )
  }

  const firstName = user.name.split(' ')[0]
  return (
    <div className="session-links">
      <Link to="/admin" className="login-link" title={`Sesión de ${user.name} (${user.email})`}>
        <UserIcon />
        <span className="login-link__text">
          Panel · <strong>{firstName}</strong>
        </span>
      </Link>
      <button
        type="button"
        className="session-links__logout"
        disabled={logout.isPending}
        onClick={() => logout.mutate()}
      >
        Cerrar sesión
      </button>
    </div>
  )
}
