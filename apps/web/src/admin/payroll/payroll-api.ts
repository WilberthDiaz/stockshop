import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiGet, apiSend } from '../../api/client'

// Montos en centavos y tarifas por minuto en milésimas de peso
export interface Employee {
  id: number
  name: string
  position: string
  weeklySalary: number
  dailySalary: number
  overtimeRate: number
  lateRate: number
  absenceCost: number
  curp: string | null
  socialSecurityNo: string | null
  active: boolean
}

export type EmployeeInput = Partial<Omit<Employee, 'id'>>

export interface PayrollWeekSummary {
  id: number
  startDate: string
  endDate: string
  status: 'OPEN' | 'CLOSED'
  period: string
  employees: number
  total: number
}

export interface PayrollLine {
  id: number
  weekId: number
  employeeId: number
  employee: {
    id: number
    name: string
    position: string
    curp: string | null
    socialSecurityNo: string | null
  }
  weeklySalary: number
  dailySalary: number
  overtimeRate: number
  lateRate: number
  absenceCost: number
  notWorked: boolean
  days: number
  overtimeMinutes: number
  bonus: number
  proportionalPay: number
  lateMinutes: number
  absences: number
  advance: number
  imss: number
  isr: number
  comments: string | null
  overtimePay: number
  lateDeduction: number
  absenceDeduction: number
  totalPerceptions: number
  totalDeductions: number
  netPay: number
}

export interface PayrollWeek extends Omit<PayrollWeekSummary, 'employees'> {
  closedAt: string | null
  lines: PayrollLine[]
}

export type LineCapture = Partial<
  Pick<
    PayrollLine,
    | 'notWorked'
    | 'days'
    | 'overtimeMinutes'
    | 'bonus'
    | 'proportionalPay'
    | 'lateMinutes'
    | 'absences'
    | 'advance'
    | 'imss'
    | 'isr'
  > & { comments: string }
>

export interface ReceiptSettings {
  businessName: string
  ownerLine: string
}

const payrollKey = ['admin', 'payroll'] as const
const employeesKey = ['admin', 'employees'] as const

export function usePayrollWeeks() {
  return useQuery({
    queryKey: [...payrollKey, 'list'],
    queryFn: () => apiGet<PayrollWeekSummary[]>('/admin/payroll'),
  })
}

export function usePayrollWeek(id: number) {
  return useQuery({
    queryKey: [...payrollKey, 'week', id],
    queryFn: () => apiGet<PayrollWeek>(`/admin/payroll/${id}`),
  })
}

export function useReceiptSettings() {
  return useQuery({
    queryKey: [...payrollKey, 'settings'],
    queryFn: () => apiGet<ReceiptSettings>('/admin/payroll-settings'),
  })
}

function useInvalidatePayroll() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: payrollKey })
}

export function useCreateWeek() {
  const invalidate = useInvalidatePayroll()
  return useMutation({
    mutationFn: (startDate: string) =>
      apiSend<{ id: number }>('POST', '/admin/payroll', { startDate }),
    onSuccess: invalidate,
  })
}

export function useSaveLine(weekId: number) {
  const invalidate = useInvalidatePayroll()
  return useMutation({
    mutationFn: ({ lineId, capture }: { lineId: number; capture: LineCapture }) =>
      apiSend<PayrollLine>('PATCH', `/admin/payroll/${weekId}/lines/${lineId}`, capture),
    onSuccess: invalidate,
  })
}

export function useSetWeekStatus(weekId: number) {
  const invalidate = useInvalidatePayroll()
  return useMutation({
    mutationFn: (action: 'close' | 'reopen') =>
      apiSend('POST', `/admin/payroll/${weekId}/${action}`),
    onSuccess: invalidate,
  })
}

export function useSaveReceiptSettings() {
  const invalidate = useInvalidatePayroll()
  return useMutation({
    mutationFn: (settings: ReceiptSettings) =>
      apiSend<ReceiptSettings>('PUT', '/admin/payroll-settings', settings),
    onSuccess: invalidate,
  })
}

export function useEmployees() {
  return useQuery({
    queryKey: employeesKey,
    queryFn: () => apiGet<Employee[]>('/admin/employees'),
  })
}

export function useSaveEmployee() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: number; input: EmployeeInput }) =>
      id
        ? apiSend<Employee>('PATCH', `/admin/employees/${id}`, input)
        : apiSend<Employee>('POST', '/admin/employees', input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: employeesKey }),
  })
}
