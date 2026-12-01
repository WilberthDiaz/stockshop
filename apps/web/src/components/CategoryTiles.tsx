import { Link } from 'react-router'
import { useCategories } from '../api/store'

// "Compra por categoría": las mismas categorías de la API, en mosaicos
export function CategoryTiles() {
  const { data: categories } = useCategories()
  if (!categories || categories.length === 0) return null

  return (
    <section className="band" aria-labelledby="tiles-title">
      <div className="band__inner">
        <h2 id="tiles-title" className="section-title">
          Compra por categoría
        </h2>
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
      </div>
    </section>
  )
}
