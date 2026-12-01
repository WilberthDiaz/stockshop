import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiGet, apiSend, type Paginated } from '../../api/client'

export type ProductStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
export type MovementType = 'ENTRADA' | 'SALIDA' | 'AJUSTE'
export type MovementReason =
  | 'INVENTARIO_INICIAL'
  | 'COMPRA'
  | 'DEVOLUCION'
  | 'USO_REPARACION'
  | 'VENTA'
  | 'MERMA'
  | 'CONTEO_FISICO'

export interface ProductSpec {
  label: string
  value: string
}

// Lo que devuelve /admin/products (incluye el costo: solo para el personal)
export interface AdminProduct {
  id: number
  sku: string
  name: string
  slug: string
  description: string | null
  imageUrl: string | null
  specs: ProductSpec[] | null
  // Prisma manda los Decimal como texto ("95")
  cost: string
  price: string
  stock: number
  minStock: number
  status: ProductStatus
  categoryId: number | null
  category: { id: number; name: string; slug: string } | null
}

export interface InventorySummary {
  total: number
  lowStock: number
  outOfStock: number
  published: number
}

export interface AdminCategory {
  id: number
  name: string
  slug: string
  description: string | null
  _count: { products: number }
}

export interface MovementView {
  id: number
  type: MovementType
  reason: MovementReason
  quantity: number
  stockBefore: number
  stockAfter: number
  note: string | null
  createdAt: string
  user: { id: number; name: string }
}

export interface InventoryFilters {
  search?: string
  categoryId?: string
  stock?: 'low' | 'out'
  page?: number
}

// Lo que se manda al crear/editar (la existencia solo al crear)
export interface ProductInput {
  sku?: string
  name?: string
  description?: string
  imageUrl?: string
  cost?: number
  price?: number
  stock?: number
  minStock?: number
  status?: ProductStatus
  categoryId?: number
  specs?: ProductSpec[]
}

export interface MovementInput {
  type: MovementType
  reason: MovementReason
  quantity?: number
  countedStock?: number
  note?: string
}

// Mismas reglas que la API (movement-rules.ts), para armar el formulario
export const REASONS_BY_TYPE: Record<MovementType, MovementReason[]> = {
  ENTRADA: ['COMPRA', 'DEVOLUCION'],
  SALIDA: ['USO_REPARACION', 'VENTA', 'MERMA'],
  AJUSTE: ['CONTEO_FISICO'],
}

export const REASON_LABEL: Record<MovementReason, string> = {
  INVENTARIO_INICIAL: 'Inventario inicial',
  COMPRA: 'Compra a proveedor',
  DEVOLUCION: 'Devolución de cliente',
  USO_REPARACION: 'Uso en reparación',
  VENTA: 'Venta',
  MERMA: 'Merma',
  CONTEO_FISICO: 'Conteo físico',
}

export const NOTE_REQUIRED: MovementReason[] = ['USO_REPARACION', 'MERMA', 'CONTEO_FISICO']

export const TYPE_LABEL: Record<MovementType, string> = {
  ENTRADA: 'Entrada',
  SALIDA: 'Salida',
  AJUSTE: 'Ajuste',
}

export const STATUS_LABEL: Record<ProductStatus, string> = {
  PUBLISHED: 'Publicado',
  DRAFT: 'Borrador',
  ARCHIVED: 'Archivado',
}

const productsKey = ['admin', 'products'] as const

export function useInventory(filters: InventoryFilters) {
  const params = new URLSearchParams()
  if (filters.search) params.set('search', filters.search)
  if (filters.categoryId) params.set('categoryId', filters.categoryId)
  if (filters.stock) params.set('stock', filters.stock)
  if (filters.page) params.set('page', String(filters.page))
  return useQuery({
    queryKey: [...productsKey, 'list', filters],
    queryFn: () => apiGet<Paginated<AdminProduct>>(`/admin/products?${params}`),
    placeholderData: keepPreviousData,
  })
}

export function useInventorySummary() {
  return useQuery({
    queryKey: [...productsKey, 'summary'],
    queryFn: () => apiGet<InventorySummary>('/admin/products/summary'),
  })
}

export function useAdminProduct(id: number | undefined) {
  return useQuery({
    queryKey: [...productsKey, 'one', id],
    queryFn: () => apiGet<AdminProduct>(`/admin/products/${id}`),
    enabled: id !== undefined,
  })
}

export function useMovements(productId: number, page: number) {
  return useQuery({
    queryKey: [...productsKey, 'movements', productId, page],
    queryFn: () =>
      apiGet<Paginated<MovementView>>(
        `/admin/products/${productId}/movements?page=${page}&limit=10`,
      ),
    placeholderData: keepPreviousData,
  })
}

// Al cambiar algo de inventario se refresca todo lo de productos (tabla, cifras, historial)
function useInvalidateProducts() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: productsKey })
}

export function useCreateProduct() {
  const invalidate = useInvalidateProducts()
  return useMutation({
    mutationFn: (input: ProductInput) => apiSend<AdminProduct>('POST', '/admin/products', input),
    onSuccess: invalidate,
  })
}

export function useUpdateProduct(id: number) {
  const invalidate = useInvalidateProducts()
  return useMutation({
    mutationFn: (input: ProductInput) =>
      apiSend<AdminProduct>('PATCH', `/admin/products/${id}`, input),
    onSuccess: invalidate,
  })
}

export function useRegisterMovement(productId: number) {
  const invalidate = useInvalidateProducts()
  return useMutation({
    mutationFn: (input: MovementInput) =>
      apiSend<MovementView>('POST', `/admin/products/${productId}/movements`, input),
    onSuccess: invalidate,
  })
}

// ---------- Categorías ----------
const categoriesKey = ['admin', 'categories'] as const

export function useAdminCategories() {
  return useQuery({
    queryKey: categoriesKey,
    queryFn: () => apiGet<AdminCategory[]>('/admin/categories'),
  })
}

function useInvalidateCategories() {
  const queryClient = useQueryClient()
  return () => {
    queryClient.invalidateQueries({ queryKey: categoriesKey })
    queryClient.invalidateQueries({ queryKey: productsKey })
    // La tienda pública también muestra categorías
    queryClient.invalidateQueries({ queryKey: ['store'] })
  }
}

export function useCreateCategory() {
  const invalidate = useInvalidateCategories()
  return useMutation({
    mutationFn: (input: { name: string; description?: string }) =>
      apiSend<AdminCategory>('POST', '/admin/categories', input),
    onSuccess: invalidate,
  })
}

export function useUpdateCategory() {
  const invalidate = useInvalidateCategories()
  return useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) =>
      apiSend<AdminCategory>('PATCH', `/admin/categories/${id}`, { name }),
    onSuccess: invalidate,
  })
}

export function useDeleteCategory() {
  const invalidate = useInvalidateCategories()
  return useMutation({
    mutationFn: (id: number) => apiSend<void>('DELETE', `/admin/categories/${id}`),
    onSuccess: invalidate,
  })
}
