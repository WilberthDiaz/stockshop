import { type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { useLogin, useMe } from '../auth/auth'

// A dónde volver después de entrar (RequireAuth guarda la página que se pidió)
function useReturnTo(): string {
  const location = useLocation()
  const from = (location.state as { from?: { pathname?: string } } | null)?.from
  return from?.pathname?.startsWith('/admin') ? from.pathname : '/admin/inventario'
}

export function LoginPage() {
  const navigate = useNavigate()
  const returnTo = useReturnTo()
  const { data: user } = useMe()
  const login = useLogin()

  // Ya tiene sesión: directo al panel
  if (user) return <Navigate to={returnTo} replace />

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    login.mutate(
      {
        email: String(form.get('email') ?? ''),
        password: String(form.get('password') ?? ''),
      },
      { onSuccess: () => navigate(returnTo, { replace: true }) },
    )
  }

  return (
    <main className="login">
      <div className="login__card">
        <Link to="/" className="login__brand" aria-label="Ir a la tienda">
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

        <Link to="/" className="login__back">
          ← Volver a la tienda
        </Link>
      </div>
    </main>
  )
}
