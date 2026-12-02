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

// Quién inició sesión (lo que devuelve /auth/me). Nunca trae la contraseña.
export type Role = 'SUPERADMIN' | 'ADMIN' | 'CUSTOMER' | 'TECHNICIAN'

export interface SessionUser {
  id: number
  name: string
  // Los clientes pueden no tener correo (entran con su teléfono)
  email: string | null
  phone: string | null
  role: Role
}

// Convierte la respuesta de error de Nest en un ApiError con su mensaje en español
async function toApiError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as {
    message?: string | string[]
  } | null
  const message = Array.isArray(body?.message)
    ? body.message.join(', ')
    : (body?.message ?? 'No se pudo conectar con la tienda')
  return new ApiError(response.status, message)
}

// Todas las peticiones pasan por aquí. "/api" lo reenvía Vite a Nest (vite.config.ts).
// Es el mismo origen, así que el navegador manda la cookie de sesión solo.
export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`/api${path}`)
  if (!response.ok) throw await toApiError(response)
  return response.json() as Promise<T>
}

// POST/PATCH/DELETE con cuerpo JSON. Un 204 (sin contenido) devuelve undefined.
export async function apiSend<T>(
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) throw await toApiError(response)
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}
