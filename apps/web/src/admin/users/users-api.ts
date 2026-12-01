import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiGet, apiSend, type Role } from '../../api/client'

// Lo que devuelve /admin/users (nunca la contraseña)
export interface StaffUser {
  id: number
  name: string
  email: string
  role: Role
  isActive: boolean
  lastLoginAt: string | null
  createdAt: string
}

export type StaffRole = Extract<Role, 'ADMIN' | 'SUPERADMIN'>

export interface NewUser {
  name: string
  email: string
  password: string
  role: StaffRole
}

export interface UserChanges {
  name?: string
  role?: StaffRole
  isActive?: boolean
  password?: string
}

const usersKey = ['admin', 'users'] as const

export function useUsers() {
  return useQuery({
    queryKey: usersKey,
    queryFn: () => apiGet<StaffUser[]>('/admin/users'),
  })
}

export function useCreateUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (user: NewUser) => apiSend<StaffUser>('POST', '/admin/users', user),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: usersKey }),
  })
}

export function useUpdateUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, changes }: { id: number; changes: UserChanges }) =>
      apiSend<StaffUser>('PATCH', `/admin/users/${id}`, changes),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: usersKey }),
  })
}

// Solo el superusuario: la persona sale de la lista y ya no entra
export function useDeleteUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiSend<void>('DELETE', `/admin/users/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: usersKey }),
  })
}
