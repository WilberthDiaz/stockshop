import { type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { useLogin, useLogout, useMe } from '../auth/auth'

// A dónde volver después de entrar (RequireAuth guarda la página que se pidió)
function useReturnTo(): string {
  const location = useLocation()
  const from = (location.state as { from?: { pathname?: string } } | null)?.from
  return from?.pathname?.startsWith('/admin') ? from.pathname : '/admin/inventario'
}

export function LoginPage() {
  const returnTo = useReturnTo()
  const { data: user } = useMe()
  const login = useLogin()
  const logout = useLogout()

  // Acaba de entrar: al panel (o a la página que había pedido)
  if (login.isSuccess) return <Navigate to={returnTo} replace />

  // Ya había una sesión abierta: se avisa de quién es, en lugar de mandar
  // directo al panel con la cuenta de otra persona.
  if (user) {
    return (
      <main className="login">
        <div className="login__card">
          <h1 className="login__title">Ya hay una sesión abierta</h1>
          <p className="login__subtitle">
            Estás conectado como <strong>{user.name}</strong> ({user.email}).
          </p>
          <div className="login__form">
            <Link to={returnTo} className="login__submit login__submit--link">
              Ir al panel como {user.name.split(' ')[0]}
            </Link>
            <button
              type="button"
              className="btn"
              disabled={logout.isPending}
              onClick={() => logout.mutate()}
            >
              No soy yo: cerrar sesión y entrar con otra cuenta
            </button>
          </div>
          <Link to="/tienda" className="login__back">
            ← Volver a la tienda
          </Link>
        </div>
      </main>
    )
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    login.mutate(
      {
        email: String(form.get('email') ?? ''),
        password: String(form.get('password') ?? ''),
      },
    )
  }

  return (
    <main className="login">
      <div className="login__card">
        <Link to="/tienda" className="login__brand" aria-label="Ir a la tienda">
          <img src="/gallo-marca-color.png" alt="" width="640" height="613" />
          <span className="login__brand-text">
            <span className="login__brand-top">Refrigeración</span>
            <span className="login__brand-name">El Gallo</span>
          </span>
        </Link>

        <h1 className="login__title">Iniciar sesión</h1>
        <p className="login__subtitle">Acceso para el personal del taller</p>

        <form className="login__form" onSubmit={handleSubmit}>
          <label className="field">
            <span className="field__label">Correo</span>
            <input
              className="field__input"
              name="email"
              type="email"
              autoComplete="username"
              required
              autoFocus
            />
          </label>
          <label className="field">
            <span className="field__label">Contraseña</span>
            <input
              className="field__input"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>

          {login.isError && (
            <p className="form-error" role="alert">
              {login.error.message}
            </p>
          )}

          <button type="submit" className="login__submit" disabled={login.isPending}>
            {login.isPending ? 'Entrando…' : 'Entrar'}
          </button>
        </form>

        <Link to="/tienda" className="login__back">
          ← Volver a la tienda
        </Link>
      </div>
    </main>
  )
}
