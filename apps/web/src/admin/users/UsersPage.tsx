import { type FormEvent, useState } from 'react'
import { useMe } from '../../auth/auth'
import {
  type StaffRole,
  type StaffUser,
  useCreateUser,
  useDeleteUser,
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

// Quién puede hacer qué (la API aplica las mismas reglas):
// - Superusuario: crea admins y superusuarios, desactiva, restablece y elimina.
// - Admin: crea admins y restablece la contraseña de otros admins.
export function UsersPage() {
  const { data: me } = useMe()
  const { data: users, isPending, isError, error } = useUsers()
  const isSuper = me?.role === 'SUPERADMIN'

  return (
    <>
      <header className="admin-page__head">
        <div>
          <h1 className="admin-page__title">Usuarios</h1>
          <p className="admin-page__lead">
            {isSuper
              ? 'Quién puede entrar al panel. Al eliminar a alguien ya no puede entrar, pero lo que hizo se conserva en la auditoría.'
              : 'Quién puede entrar al panel. Puedes dar de alta admins y restablecer su contraseña.'}
          </p>
        </div>
      </header>

      <NewUserForm canCreateSuperadmin={isSuper} />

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

function NewUserForm({ canCreateSuperadmin }: { canCreateSuperadmin: boolean }) {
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
        {canCreateSuperadmin ? 'Nuevo usuario' : 'Nuevo admin'}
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
        {canCreateSuperadmin ? (
          <label className="field">
            <span className="field__label">Rol</span>
            <select className="field__input" name="role" defaultValue="ADMIN">
              <option value="ADMIN">Admin</option>
              <option value="SUPERADMIN">Superusuario</option>
            </select>
          </label>
        ) : (
          <input type="hidden" name="role" value="ADMIN" />
        )}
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

type Panel = 'none' | 'reset' | 'delete'

function UserRow({ user }: { user: StaffUser }) {
  const { data: me } = useMe()
  const updateUser = useUpdateUser()
  const deleteUser = useDeleteUser()
  const [panel, setPanel] = useState<Panel>('none')
  const [notice, setNotice] = useState<string | null>(null)

  const isMe = me?.id === user.id
  const isSuper = me?.role === 'SUPERADMIN'
  // Un admin solo puede restablecer la contraseña de otro admin
  const canReset = isSuper || user.role === 'ADMIN'
  const canToggle = isSuper && !isMe
  const canDelete = isSuper && !isMe
  const error = updateUser.error ?? deleteUser.error

  function open(next: Panel) {
    setNotice(null)
    updateUser.reset()
    deleteUser.reset()
    setPanel((current) => (current === next ? 'none' : next))
  }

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
          setPanel('none')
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
            {canToggle && (
              <button
                type="button"
                className="btn btn--small"
                onClick={toggleActive}
                disabled={updateUser.isPending}
              >
                {user.isActive ? 'Desactivar' : 'Reactivar'}
              </button>
            )}
            {canReset && (
              <button
                type="button"
                className="btn btn--small"
                aria-expanded={panel === 'reset'}
                onClick={() => open('reset')}
              >
                Restablecer contraseña
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                className="btn btn--small btn--danger"
                aria-expanded={panel === 'delete'}
                onClick={() => open('delete')}
              >
                Eliminar
              </button>
            )}
          </div>
        </td>
      </tr>
      {(panel !== 'none' || notice || error) && (
        <tr className="data-table__detail">
          <td colSpan={6}>
            {panel === 'reset' && (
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
                <button type="button" className="btn btn--small" onClick={() => setPanel('none')}>
                  Cancelar
                </button>
              </form>
            )}
            {panel === 'delete' && (
              // Confirmación dentro de la página (sin ventanas emergentes del navegador)
              <div className="confirm" role="group" aria-label={`Eliminar a ${user.name}`}>
                <p>
                  ¿Eliminar a <strong>{user.name}</strong>? Ya no podrá entrar ni aparecerá en
                  esta lista. Lo que hizo seguirá en la auditoría.
                </p>
                <div className="confirm__buttons">
                  <button
                    type="button"
                    className="btn btn--danger-solid btn--small"
                    disabled={deleteUser.isPending}
                    onClick={() => deleteUser.mutate(user.id)}
                  >
                    {deleteUser.isPending ? 'Eliminando…' : 'Sí, eliminar'}
                  </button>
                  <button type="button" className="btn btn--small" onClick={() => setPanel('none')}>
                    Cancelar
                  </button>
                </div>
              </div>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error.message}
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
