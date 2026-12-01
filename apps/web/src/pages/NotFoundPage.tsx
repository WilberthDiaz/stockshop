import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <div className="empty">
      <p>Esta página no existe.</p>
      <Link to="/tienda">Ir al catálogo</Link>
    </div>
  )
}
