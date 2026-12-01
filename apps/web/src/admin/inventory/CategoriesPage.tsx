import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import {
  type AdminCategory,
  useAdminCategories,
  useCreateCategory,
  useDeleteCategory,
  useUpdateCategory,
} from './inventory-api'

export function CategoriesPage() {
  const { data: categories, isPending, isError, error } = useAdminCategories()
  const create = useCreateCategory()

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const name = String(new FormData(formElement).get('name') ?? '').trim()
    create.mutate({ name }, { onSuccess: () => formElement.reset() })
  }

  return (
    <>
      <header className="admin-page__head">
        <div>
          <Link to="/admin/inventario" className="back-link">
            ← Inventario
          </Link>
          <h1 className="admin-page__title">Categorías</h1>
          <p className="admin-page__lead">
            Por aparato: el cliente busca “lo de mi lavadora”, no el tipo de pieza.
          </p>
        </div>
      </header>

      <section className="panel">
        <form className="inline-form" onSubmit={handleCreate}>
          <label className="field">
            <span className="field__label">Nueva categoría</span>
            <input className="field__input" name="name" required maxLength={80} />
          </label>
          <button type="submit" className="btn btn--primary" disabled={create.isPending}>
            Crear
          </button>
        </form>
        {create.isError && (
          <p className="form-error" role="alert">
            {create.error.message}
          </p>
        )}
      </section>

      <section className="panel panel--flush" aria-label="Categorías">
        {isPending && <p className="panel__note panel__pad">Cargando…</p>}
        {isError && (
          <p className="form-error panel__pad" role="alert">
            {error.message}
          </p>
        )}
        {categories && (
          <div className="table-wrap table-wrap--flush">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Nombre</th>
                  <th scope="col">Productos</th>
                  <th scope="col">
                    <span className="visually-hidden">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {categories.map((category) => (
                  <CategoryRow key={category.id} category={category} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}

function CategoryRow({ category }: { category: AdminCategory }) {
  const update = useUpdateCategory()
  const remove = useDeleteCategory()
  const [mode, setMode] = useState<'view' | 'edit' | 'delete'>('view')
  const count = category._count.products
  const error = update.error ?? remove.error

  function handleRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim()
    update.mutate({ id: category.id, name }, { onSuccess: () => setMode('view') })
  }

  return (
    <>
      <tr>
        <td className="data-table__strong">
          {mode === 'edit' ? (
            <form className="inline-form" onSubmit={handleRename}>
              <input
                className="field__input"
                name="name"
                aria-label={`Nuevo nombre para ${category.name}`}
                defaultValue={category.name}
                required
                maxLength={80}
                autoFocus
              />
              <button type="submit" className="btn btn--primary btn--small">
                Guardar
              </button>
              <button type="button" className="btn btn--small" onClick={() => setMode('view')}>
                Cancelar
              </button>
            </form>
          ) : (
            category.name
          )}
        </td>
        <td>{count}</td>
        <td className="data-table__actions">
          {mode === 'view' && (
            <div className="data-table__buttons">
              <button type="button" className="btn btn--small" onClick={() => setMode('edit')}>
                Renombrar
              </button>
              <button
                type="button"
                className="btn btn--small btn--danger"
                onClick={() => setMode('delete')}
              >
                Borrar
              </button>
            </div>
          )}
        </td>
      </tr>
      {(mode === 'delete' || error) && (
        <tr className="data-table__detail">
          <td colSpan={3}>
            {mode === 'delete' && (
              <div className="confirm" role="group" aria-label={`Borrar ${category.name}`}>
                <p>
                  ¿Borrar <strong>{category.name}</strong>?
                  {count > 0 &&
                    ` ${count === 1 ? '1 producto quedará' : `${count} productos quedarán`} sin categoría.`}
                </p>
                <div className="confirm__buttons">
                  <button
                    type="button"
                    className="btn btn--danger-solid btn--small"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(category.id)}
                  >
                    Sí, borrar
                  </button>
                  <button type="button" className="btn btn--small" onClick={() => setMode('view')}>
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
          </td>
        </tr>
      )}
    </>
  )
}
