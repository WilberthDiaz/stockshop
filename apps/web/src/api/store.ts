import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiGet, type Paginated, type StoreCategory, type StoreProduct } from './client'

export type StoreSort = 'newest' | 'price_asc' | 'price_desc'

export interface CatalogFilters {
  search?: string
  category?: string
  sort?: StoreSort
  page?: number
}

// Hooks de React Query: guardan en caché cada respuesta y manejan
// loading/error por nosotros. La "queryKey" identifica cada consulta.

export function useCatalog(filters: CatalogFilters) {
  const params = new URLSearchParams()
  if (filters.search) params.set('search', filters.search)
  if (filters.category) params.set('category', filters.category)
  if (filters.sort) params.set('sort', filters.sort)
  if (filters.page) params.set('page', String(filters.page))

  return useQuery({
    queryKey: ['store', 'products', filters],
    queryFn: () => apiGet<Paginated<StoreProduct>>(`/store/products?${params}`),
    // Mientras carga la siguiente página, sigue mostrando la anterior
    placeholderData: keepPreviousData,
  })
}

export function useProduct(slug: string) {
  return useQuery({
    queryKey: ['store', 'product', slug],
    queryFn: () => apiGet<StoreProduct>(`/store/products/${slug}`),
  })
}

export function useCategories() {
  return useQuery({
    queryKey: ['store', 'categories'],
    queryFn: () => apiGet<StoreCategory[]>('/store/categories'),
  })
}
