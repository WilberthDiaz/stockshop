import { Link } from 'react-router'
import { useCategories } from '../api/store'

// Mosaicos de categorías (cada uno abre la tienda filtrada). Sin categorías no dibuja nada.
export function CategoryTileList() {
  const { data: categories } = useCategories()
  if (!categories || categories.length === 0) return null

  return (
    <ul className="tiles">
      {categories.map((category) => (
        <li key={category.slug}>
          <Link to={`/tienda?category=${category.slug}`} className="tile">
            <span className="tile__name">{category.name}</span>
            <span className="tile__count">
              {category.productCount === 1
                ? '1 producto'
                : `${category.productCount} productos`}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

// "Compra por categoría": los mosaicos con su título, en la portada de la tienda
export function CategoryTiles() {
  const { data: categories } = useCategories()
  if (!categories || categories.length === 0) return null

  return (
    <section className="band" aria-labelledby="tiles-title">
      <div className="band__inner">
        <h2 id="tiles-title" className="section-title">
          Compra por categoría
        </h2>
        <CategoryTileList />
      </div>
    </section>
  )
}
