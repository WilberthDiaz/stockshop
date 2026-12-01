import { Link } from 'react-router'

// Una dirección del panel que no existe: se queda dentro del panel
// (no manda a la tienda con su encabezado y "Ir al catálogo").
export function AdminNotFoundPage() {
  return (
    <header className="admin-page__head">
      <div>
        <h1 className="admin-page__title">Página no encontrada</h1>
        <p className="admin-page__lead">Esta sección del panel no existe.</p>
        <Link to="/admin/inventario" className="btn btn--primary admin-notfound__back">
          Ir al inventario
        </Link>
      </div>
    </header>
  )
}
