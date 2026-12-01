import { type FormEvent, useState } from 'react'
import { useMe } from '../../auth/auth'
import {
  type StaffRole,
  type StaffUser,
  useCreateUser,
  useUpdateUser,
  useUsers,
} from './users-api'

const ROLE_LABEL: Record<string, string> = {
  SUPERADMIN: 'Superusuario',
  ADMIN: 'Admin',
  CUSTOMER: 'Cliente',
}

const dateFormat = new Intl.DateTimeFormat('es-MX', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

function formatLastLogin(value: string | null): string {
  return value ? dateFormat.format(new Date(value)) : 'Nunca'
}

export function UsersPage() {
  const { data: users, isPending, isError, error } = useUsers()

  return (
    <>
      <header className="admin-page__head">
        <div>
          <h1 className="admin-page__title">Usuarios</h1>
          <p className="admin-page__lead">
            Quién puede entrar al panel. Los usuarios no se borran: se desactivan, y
            su historial se conserva para la auditoría.
          </p>
        </div>
      </header>

      <NewUserForm />

      <section className="panel" aria-labelledby="users-title">
        <h2 id="users-title" className="panel__title">
          Personal registrado
        </h2>
        {isPending && <p className="panel__note">Cargando…</p>}
        {isError && (
          <p className="form-error" role="alert">
            {error.message}
          </p>
        )}
        {users && (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Nombre</th>
                  <th scope="col">Correo</th>
                  <th scope="col">Rol</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Último acceso</th>
                  <th scope="col">
                    <span className="visually-hidden">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <UserRow key={user.id} user={user} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}

function NewUserForm() {
  const createUser = useCreateUser()
  const [created, setCreated] = useState<string | null>(null)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    setCreated(null)
    createUser.mutate(
      {
        name: String(form.get('name') ?? ''),
        email: String(form.get('email') ?? ''),
        password: String(form.get('password') ?? ''),
        role: String(form.get('role') ?? 'ADMIN') as StaffRole,
      },
      {
        onSuccess: (user) => {
          setCreated(`Listo: ${user.name} ya puede entrar con ${user.email}.`)
          formElement.reset()
        },
      },
    )
  }

  return (
    <section className="panel" aria-labelledby="new-user-title">
      <h2 id="new-user-title" className="panel__title">
        Nuevo usuario
      </h2>
      <form className="user-form" onSubmit={handleSubmit}>
        <label className="field">
          <span className="field__label">Nombre</span>
          <input className="field__input" name="name" required maxLength={80} />
        </label>
        <label className="field">
          <span className="field__label">Correo</span>
          <input
            className="field__input"
            name="email"
            type="email"
            required
            autoComplete="off"
          />
        </label>
        <label className="field">
          <span className="field__label">Contraseña temporal</span>
          <input
            className="field__input"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
          />
        </label>
        <label className="field">
          <span className="field__label">Rol</span>
          <select className="field__input" name="role" defaultValue="ADMIN">
            <option value="ADMIN">Admin</option>
            <option value="SUPERADMIN">Superusuario</option>
          </select>
        </label>
        <button type="submit" className="btn btn--primary" disabled={createUser.isPending}>
          {createUser.isPending ? 'Creando…' : 'Crear usuario'}
        </button>
      </form>
      {createUser.isError && (
        <p className="form-error" role="alert">
          {createUser.error.message}
        </p>
      )}
      {created && (
        <p className="form-ok" role="status">
          {created}
        </p>
      )}
    </section>
  )
}

function UserRow({ user }: { user: StaffUser }) {
  const { data: me } = useMe()
  const updateUser = useUpdateUser()
  const [resetting, setResetting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const isMe = me?.id === user.id

  function toggleActive() {
    setNotice(null)
    updateUser.mutate({ id: user.id, changes: { isActive: !user.isActive } })
  }

  function handleReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const password = String(new FormData(event.currentTarget).get('password') ?? '')
    updateUser.mutate(
      { id: user.id, changes: { password } },
      {
        onSuccess: () => {
          setResetting(false)
          setNotice('Contraseña restablecida.')
        },
      },
    )
  }

  return (
    <>
      <tr className={user.isActive ? undefined : 'data-table__row--off'}>
        <td className="data-table__strong">
          {user.name}
          {isMe && <span className="badge badge--soft">Tú</span>}
        </td>
        <td>{user.email}</td>
        <td>{ROLE_LABEL[user.role] ?? user.role}</td>
        <td>
          <span className={user.isActive ? 'badge badge--ok' : 'badge badge--off'}>
            {user.isActive ? 'Activo' : 'Desactivado'}
          </span>
        </td>
        <td>{formatLastLogin(user.lastLoginAt)}</td>
        <td className="data-table__actions">
          <div className="data-table__buttons">
            {!isMe && (
              <button
                type="button"
                className="btn btn--small"
                onClick={toggleActive}
                disabled={updateUser.isPending}
              >
                {user.isActive ? 'Desactivar' : 'Reactivar'}
              </button>
            )}
            <button
              type="button"
              className="btn btn--small"
              aria-expanded={resetting}
              onClick={() => {
                setNotice(null)
                updateUser.reset()
                setResetting((open) => !open)
              }}
            >
              Restablecer contraseña
            </button>
          </div>
        </td>
      </tr>
      {(resetting || notice || updateUser.isError) && (
        <tr className="data-table__detail">
          <td colSpan={6}>
            {resetting && (
              <form className="inline-form" onSubmit={handleReset}>
                <label className="field">
                  <span className="field__label">Nueva contraseña para {user.name}</span>
                  <input
                    className="field__input"
                    name="password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    autoFocus
                  />
                </label>
                <button
                  type="submit"
                  className="btn btn--primary btn--small"
                  disabled={updateUser.isPending}
                >
                  Guardar
                </button>
                <button
                  type="button"
                  className="btn btn--small"
                  onClick={() => setResetting(false)}
                >
                  Cancelar
                </button>
              </form>
            )}
            {updateUser.isError && (
              <p className="form-error" role="alert">
                {updateUser.error.message}
              </p>
            )}
            {notice && (
              <p className="form-ok" role="status">
                {notice}
              </p>
            )}
          </td>
        </tr>
      )}
    </>
  )
}
