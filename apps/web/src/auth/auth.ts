import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, apiGet, apiSend, type SessionUser } from '../api/client'

export const meKey = ['me'] as const

// ¿Hay sesión? null = no. La cookie es httpOnly: JavaScript no puede leerla,
// así que se le pregunta a la API.
export function useMe() {
  return useQuery({
    queryKey: meKey,
    queryFn: async (): Promise<SessionUser | null> => {
      try {
        return await apiGet<SessionUser>('/auth/me')
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      }
    },
    retry: false,
    staleTime: 5 * 60_000,
  })
}

export function useLogin() {
  const queryClient = useQueryClient()
  return useMutation({
    // La API acepta teléfono o correo en "identifier"
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      apiSend<SessionUser>('POST', '/auth/login', { identifier: email, password }),
    onSuccess: (user) => queryClient.setQueryData(meKey, user),
  })
}

export function useLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => apiSend<void>('POST', '/auth/logout'),
    onSettled: () => {
      queryClient.setQueryData(meKey, null)
      // Lo que se cargó en el admin no se queda en memoria para el siguiente
      queryClient.removeQueries({ queryKey: ['admin'] })
    },
  })
}
