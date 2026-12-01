// Cálculo de la nómina semanal, igual que el Excel del taller.
// Todo en enteros: montos en centavos y tarifas por minuto en milésimas de peso.
// (minutos × milésimas) / 10 = centavos. Así no aparecen cosas como 2572.6600000000003.

export interface LineInput {
  weeklySalary: number;
  overtimeMinutes: number;
  overtimeRate: number;
  bonus: number;
  proportionalPay: number;
  lateMinutes: number;
  lateRate: number;
  absences: number;
  absenceCost: number;
  imss: number;
  isr: number;
  advance: number;
  // "No trabajó esta semana": la fila queda en cero (el caso del Empleado D)
  notWorked: boolean;
}

export interface LineTotals {
  overtimePay: number;
  lateDeduction: number;
  absenceDeduction: number;
  totalPerceptions: number;
  totalDeductions: number;
  netPay: number;
}

// minutos × milésimas de peso → centavos, redondeando la mitad hacia arriba
const perMinute = (minutes: number, rateMilli: number) =>
  Math.round((minutes * rateMilli) / 10);

export function computeLine(input: LineInput): LineTotals {
  if (input.notWorked) {
    return {
      overtimePay: 0,
      lateDeduction: 0,
      absenceDeduction: 0,
      totalPerceptions: 0,
      totalDeductions: 0,
      netPay: 0,
    };
  }

  const overtimePay = perMinute(input.overtimeMinutes, input.overtimeRate);
  const lateDeduction = perMinute(input.lateMinutes, input.lateRate);
  const absenceDeduction = input.absences * input.absenceCost;

  // Percepciones: salario + tiempo extra + bono + pago proporcional
  const totalPerceptions =
    input.weeklySalary + overtimePay + input.bonus + input.proportionalPay;
  // Deducciones: IMSS + ISR + faltas + retardos + anticipo
  const totalDeductions =
    input.imss + input.isr + absenceDeduction + lateDeduction + input.advance;

  return {
    overtimePay,
    lateDeduction,
    absenceDeduction,
    totalPerceptions,
    totalDeductions,
    netPay: totalPerceptions - totalDeductions,
  };
}

// ---------- Importe en letra ----------
// "MIL OCHOCIENTOS SIETE PESOS 66/100 M.N." (con "UN"/"VEINTIÚN" antes de PESOS/MIL)

const UNITS = [
  '',
  'UN',
  'DOS',
  'TRES',
  'CUATRO',
  'CINCO',
  'SEIS',
  'SIETE',
  'OCHO',
  'NUEVE',
];
const TEENS = [
  'DIEZ',
  'ONCE',
  'DOCE',
  'TRECE',
  'CATORCE',
  'QUINCE',
  'DIECISÉIS',
  'DIECISIETE',
  'DIECIOCHO',
  'DIECINUEVE',
];
const TWENTIES = [
  'VEINTE',
  'VEINTIÚN',
  'VEINTIDÓS',
  'VEINTITRÉS',
  'VEINTICUATRO',
  'VEINTICINCO',
  'VEINTISÉIS',
  'VEINTISIETE',
  'VEINTIOCHO',
  'VEINTINUEVE',
];
const TENS = [
  '',
  '',
  '',
  'TREINTA',
  'CUARENTA',
  'CINCUENTA',
  'SESENTA',
  'SETENTA',
  'OCHENTA',
  'NOVENTA',
];
const HUNDREDS = [
  '',
  'CIENTO',
  'DOSCIENTOS',
  'TRESCIENTOS',
  'CUATROCIENTOS',
  'QUINIENTOS',
  'SEISCIENTOS',
  'SETECIENTOS',
  'OCHOCIENTOS',
  'NOVECIENTOS',
];

function below100(n: number): string {
  if (n < 10) return UNITS[n];
  if (n < 20) return TEENS[n - 10];
  if (n < 30) return TWENTIES[n - 20];
  const unit = n % 10;
  return TENS[Math.floor(n / 10)] + (unit ? ` Y ${UNITS[unit]}` : '');
}

function below1000(n: number): string {
  if (n === 100) return 'CIEN';
  const rest = n % 100;
  const hundreds = HUNDREDS[Math.floor(n / 100)];
  return [hundreds, rest ? below100(rest) : ''].filter(Boolean).join(' ');
}

function integerInWords(n: number): string {
  if (n === 0) return 'CERO';
  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const rest = n % 1000;
  const parts: string[] = [];
  if (millions)
    parts.push(
      millions === 1 ? 'UN MILLÓN' : `${below1000(millions)} MILLONES`,
    );
  if (thousands)
    parts.push(thousands === 1 ? 'MIL' : `${below1000(thousands)} MIL`);
  if (rest) parts.push(below1000(rest));
  return parts.join(' ');
}

export function amountInWords(cents: number): string {
  const pesos = Math.floor(cents / 100);
  const centavos = String(cents % 100).padStart(2, '0');
  // "UN MILLÓN DE PESOS", pero "UN MILLÓN CIEN PESOS"
  const unit =
    pesos === 1
      ? 'PESO'
      : pesos >= 1_000_000 && pesos % 1_000_000 === 0
        ? 'DE PESOS'
        : 'PESOS';
  return `${integerInWords(pesos)} ${unit} ${centavos}/100 M.N.`;
}

// Observación automática para el recibo: "2 faltas · 54 min de retardo · 50 min extra"
export function autoObservation(counts: {
  absences: number;
  lateMinutes: number;
  overtimeMinutes: number;
}): string {
  const parts: string[] = [];
  if (counts.absences) {
    parts.push(counts.absences === 1 ? '1 falta' : `${counts.absences} faltas`);
  }
  if (counts.lateMinutes) parts.push(`${counts.lateMinutes} min de retardo`);
  if (counts.overtimeMinutes) parts.push(`${counts.overtimeMinutes} min extra`);
  return parts.length > 0 ? parts.join(' · ') : 'Sin incidencias';
}
