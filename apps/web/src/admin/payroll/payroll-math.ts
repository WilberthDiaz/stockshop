// Copia del cálculo de la API (apps/api/src/payroll/payroll-math.ts) para mostrar
// el neto en vivo mientras se captura. La API vuelve a calcular al guardar:
// lo que manda es lo que dice la API.

export interface LineInput {
  weeklySalary: number
  overtimeMinutes: number
  overtimeRate: number
  bonus: number
  proportionalPay: number
  lateMinutes: number
  lateRate: number
  absences: number
  absenceCost: number
  imss: number
  isr: number
  advance: number
  notWorked: boolean
}

const perMinute = (minutes: number, rateMilli: number) => Math.round((minutes * rateMilli) / 10)

export function computeLine(input: LineInput) {
  if (input.notWorked) {
    return {
      overtimePay: 0,
      lateDeduction: 0,
      absenceDeduction: 0,
      totalPerceptions: 0,
      totalDeductions: 0,
      netPay: 0,
    }
  }
  const overtimePay = perMinute(input.overtimeMinutes, input.overtimeRate)
  const lateDeduction = perMinute(input.lateMinutes, input.lateRate)
  const absenceDeduction = input.absences * input.absenceCost
  const totalPerceptions = input.weeklySalary + overtimePay + input.bonus + input.proportionalPay
  const totalDeductions = input.imss + input.isr + absenceDeduction + lateDeduction + input.advance
  return {
    overtimePay,
    lateDeduction,
    absenceDeduction,
    totalPerceptions,
    totalDeductions,
    netPay: totalPerceptions - totalDeductions,
  }
}

const UNITS = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE']
const TEENS = ['DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE']
const TWENTIES = ['VEINTE', 'VEINTIÚN', 'VEINTIDÓS', 'VEINTITRÉS', 'VEINTICUATRO', 'VEINTICINCO', 'VEINTISÉIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE']
const TENS = ['', '', '', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA']
const HUNDREDS = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS']

function below100(n: number): string {
  if (n < 10) return UNITS[n]
  if (n < 20) return TEENS[n - 10]
  if (n < 30) return TWENTIES[n - 20]
  const unit = n % 10
  return TENS[Math.floor(n / 10)] + (unit ? ` Y ${UNITS[unit]}` : '')
}

function below1000(n: number): string {
  if (n === 100) return 'CIEN'
  const rest = n % 100
  return [HUNDREDS[Math.floor(n / 100)], rest ? below100(rest) : ''].filter(Boolean).join(' ')
}

function integerInWords(n: number): string {
  if (n === 0) return 'CERO'
  const millions = Math.floor(n / 1_000_000)
  const thousands = Math.floor((n % 1_000_000) / 1000)
  const rest = n % 1000
  const parts: string[] = []
  if (millions) parts.push(millions === 1 ? 'UN MILLÓN' : `${below1000(millions)} MILLONES`)
  if (thousands) parts.push(thousands === 1 ? 'MIL' : `${below1000(thousands)} MIL`)
  if (rest) parts.push(below1000(rest))
  return parts.join(' ')
}

// 180766 → "MIL OCHOCIENTOS SIETE PESOS 66/100 M.N."
export function amountInWords(cents: number): string {
  const pesos = Math.floor(cents / 100)
  const centavos = String(cents % 100).padStart(2, '0')
  const unit =
    pesos === 1 ? 'PESO' : pesos >= 1_000_000 && pesos % 1_000_000 === 0 ? 'DE PESOS' : 'PESOS'
  return `${integerInWords(pesos)} ${unit} ${centavos}/100 M.N.`
}

export function autoObservation(c: { absences: number; lateMinutes: number; overtimeMinutes: number }) {
  const parts: string[] = []
  if (c.absences) parts.push(c.absences === 1 ? '1 falta' : `${c.absences} faltas`)
  if (c.lateMinutes) parts.push(`${c.lateMinutes} min de retardo`)
  if (c.overtimeMinutes) parts.push(`${c.overtimeMinutes} min extra`)
  return parts.length > 0 ? parts.join(' · ') : 'Sin incidencias'
}

// Conversión entre lo que se escribe (pesos) y lo que se guarda (centavos / milésimas)
export const toCents = (pesos: string | number) => Math.round(Number(pesos || 0) * 100)
export const toMilli = (pesos: string | number) => Math.round(Number(pesos || 0) * 1000)
export const centsToInput = (cents: number) => (cents / 100).toFixed(2)
export const milliToInput = (milli: number) => (milli / 1000).toFixed(3)
