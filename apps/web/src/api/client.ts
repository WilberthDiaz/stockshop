// Tipos de lo que devuelve la API de la tienda (/store).
// cost, minStock y status no existen aquí: la API pública nunca los envía.

export interface StoreCategory {
  name: string
  slug: string
  productCount: number
}

// Una característica de la pieza: { label: 'Voltaje', value: '115 V' }
export interface ProductSpec {
  label: string
  value: string
}

export interface StoreProduct {
  id: number
  sku: string
  name: string
  slug: string
  description: string | null
  imageUrl: string | null
  specs: ProductSpec[] | null
  // Prisma manda los Decimal como texto ("599") para no perder precisión
  price: string
  stock: number
  category: { name: string; slug: string } | null
}

export interface Paginated<T> {
  data: T[]
  meta: { page: number; limit: number; total: number; totalPages: number }
}

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// Todas las peticiones pasan por aquí. "/api" lo reenvía Vite a Nest (vite.config.ts).
export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`/api${path}`)
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      message?: string | string[]
    } | null
    const message = Array.isArray(body?.message)
      ? body.message.join(', ')
      : (body?.message ?? 'No se pudo conectar con la tienda')
    throw new ApiError(response.status, message)
  }
  return response.json() as Promise<T>
}
