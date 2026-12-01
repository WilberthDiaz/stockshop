import { type FormEvent, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import {
  type AdminProduct,
  type ProductInput,
  type ProductSpec,
  type ProductStatus,
  STATUS_LABEL,
  useAdminCategories,
  useAdminProduct,
  useCreateProduct,
  useUpdateProduct,
} from './inventory-api'
import { MovementDialog } from './MovementDialog'
import { MovementHistory } from './MovementHistory'
import { SpecsEditor } from './SpecsEditor'

// /admin/inventario/nuevo  → alta
// /admin/inventario/:id    → edición + historial de movimientos
export function ProductFormPage() {
  const { id } = useParams()
  const productId = id ? Number(id) : undefined
  const { data: product, isPending, isError, error } = useAdminProduct(productId)

  if (productId === undefined) return <ProductForm />
  if (isPending) return <p className="panel__note">Cargando…</p>
  if (isError) {
    return (
      <p className="form-error" role="alert">
        {error.message}
      </p>
    )
  }
  // key: si cambia el producto, el formulario arranca de nuevo con sus datos
  return <ProductForm key={product.id} product={product} />
}

function ProductForm({ product }: { product?: AdminProduct }) {
  const navigate = useNavigate()
  const isNew = !product
  // Viene de "Dar de alta producto nuevo" en Escanear: el código ya va puesto
  const [searchParams] = useSearchParams()
  const barcodeFromScan = searchParams.get('barcode') ?? ''
  const { data: categories } = useAdminCategories()
  const create = useCreateProduct()
  const update = useUpdateProduct(product?.id ?? 0)
  const save = isNew ? create : update
  const [specs, setSpecs] = useState<ProductSpec[]>(product?.specs ?? [])
  const [imageUrl, setImageUrl] = useState(product?.imageUrl ?? '')
  const [saved, setSaved] = useState(false)
  const [moving, setMoving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    const categoryId = text('categoryId')
    const input: ProductInput = {
      sku: text('sku').toUpperCase(),
      // Vacío = sin código de fábrica (al editar, null lo borra)
      barcode: text('barcode') || (isNew ? undefined : null),
      name: text('name'),
      description: text('description') || undefined,
      imageUrl: imageUrl.trim() || undefined,
      cost: Number(text('cost')),
      price: Number(text('price')),
      minStock: Number(text('minStock')),
      status: text('status') as ProductStatus,
      categoryId: categoryId ? Number(categoryId) : undefined,
      specs: specs.map((spec) => ({ label: spec.label.trim(), value: spec.value.trim() })),
      ...(isNew && { stock: Number(text('stock') || 0) }),
    }
    setSaved(false)
    setNotice(null)
    save.mutate(input, {
      onSuccess: (result) => {
        if (isNew) navigate(`/admin/inventario/${result.id}`, { replace: true })
        else setSaved(true)
      },
    })
  }

  return (
    <>
      <header className="admin-page__head">
        <div>
          <Link to="/admin/inventario" className="back-link">
            ← Inventario
          </Link>
          <h1 className="admin-page__title">{isNew ? 'Nuevo producto' : product.name}</h1>
          {!isNew && <p className="admin-page__lead">SKU {product.sku}</p>}
        </div>
      </header>

      {!isNew && (
        <section className="panel stock-panel" aria-label="Existencia">
          <div>
            <span className="stat__label">Existencia</span>
            <span className="stat__value">{product.stock}</span>
            <span className="panel__note">
              Mínimo {product.minStock}. Solo cambia con entradas, salidas o ajustes.
            </span>
          </div>
          <div className="admin-page__actions">
            <Link to={`/admin/inventario/etiquetas?ids=${product.id}`} className="btn">
              Imprimir etiqueta
            </Link>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                setNotice(null)
                setMoving(true)
              }}
            >
              Registrar movimiento
            </button>
          </div>
        </section>
      )}
      {notice && (
        <p className="form-ok" role="status">
          {notice}
        </p>
      )}

      <form className="panel product-form" onSubmit={handleSubmit}>
        <h2 className="panel__title">Datos del producto</h2>
        <div className="product-form__grid">
          <label className="field">
            <span className="field__label">SKU</span>
            <input
              className="field__input"
              name="sku"
              required
              pattern="[A-Za-z0-9\-]{3,30}"
              title="3 a 30 caracteres: letras, números o guiones"
              defaultValue={product?.sku}
              style={{ textTransform: 'uppercase' }}
            />
          </label>
          <label className="field">
            <span className="field__label">Código de barras de fábrica (opcional)</span>
            <input
              className="field__input"
              name="barcode"
              maxLength={64}
              placeholder="Escanéalo aquí con el lector"
              autoComplete="off"
              defaultValue={product?.barcode ?? barcodeFromScan}
              // El lector presiona Enter al terminar: que no envíe el formulario
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.preventDefault()
              }}
            />
          </label>
          <label className="field product-form__wide">
            <span className="field__label">Nombre</span>
            <input
              className="field__input"
              name="name"
              required
              maxLength={120}
              defaultValue={product?.name}
            />
          </label>
          <label className="field">
            <span className="field__label">Categoría</span>
            <select
              className="field__input"
              name="categoryId"
              defaultValue={product?.categoryId ?? ''}
            >
              <option value="">Sin categoría</option>
              {categories?.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Estado</span>
            <select
              className="field__input"
              name="status"
              defaultValue={product?.status ?? 'DRAFT'}
            >
              {(['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const).map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABEL[status]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Costo (lo que te cuesta)</span>
            <input
              className="field__input"
              name="cost"
              type="number"
              min="0"
              step="0.01"
              required
              defaultValue={product?.cost}
            />
          </label>
          <label className="field">
            <span className="field__label">Precio de venta</span>
            <input
              className="field__input"
              name="price"
              type="number"
              min="0.01"
              step="0.01"
              required
              defaultValue={product?.price}
            />
          </label>
          <label className="field">
            <span className="field__label">Stock mínimo (aviso)</span>
            <input
              className="field__input"
              name="minStock"
              type="number"
              min="0"
              step="1"
              required
              defaultValue={product?.minStock ?? 5}
            />
          </label>
          {isNew && (
            <label className="field">
              <span className="field__label">Existencia inicial</span>
              <input
                className="field__input"
                name="stock"
                type="number"
                min="0"
                step="1"
                defaultValue={0}
              />
            </label>
          )}
          <label className="field product-form__wide">
            <span className="field__label">Descripción</span>
            <textarea
              className="field__input field__input--area"
              name="description"
              maxLength={2000}
              rows={3}
              defaultValue={product?.description ?? ''}
            />
          </label>
          <label className="field product-form__wide">
            <span className="field__label">Imagen (URL o ruta como /productos/pieza.svg)</span>
            <input
              className="field__input"
              name="imageUrl"
              maxLength={500}
              value={imageUrl}
              onChange={(event) => setImageUrl(event.target.value)}
            />
          </label>
          {imageUrl.trim() && (
            <img className="product-form__preview" src={imageUrl.trim()} alt="Vista previa" />
          )}
        </div>

        <SpecsEditor specs={specs} onChange={setSpecs} />

        {save.isError && (
          <p className="form-error" role="alert">
            {save.error.message}
          </p>
        )}
        {saved && (
          <p className="form-ok" role="status">
            Guardado.
          </p>
        )}
        <div className="product-form__actions">
          <Link to="/admin/inventario" className="btn">
            Cancelar
          </Link>
          <button type="submit" className="btn btn--primary" disabled={save.isPending}>
            {save.isPending ? 'Guardando…' : isNew ? 'Dar de alta' : 'Guardar cambios'}
          </button>
        </div>
      </form>

      {!isNew && <MovementHistory productId={product.id} />}

      {moving && product && (
        <MovementDialog
          product={product}
          onClose={(registered) => {
            if (registered) setNotice('Movimiento registrado.')
            setMoving(false)
          }}
        />
      )}
    </>
  )
}
