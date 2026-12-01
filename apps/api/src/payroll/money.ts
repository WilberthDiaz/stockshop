// Formatos para la auditoría y los resúmenes de nómina

// 145208 → "1452.08"
export const centsToText = (cents: number) => (cents / 100).toFixed(2);

// 830 → "0.830" (tarifas por minuto en milésimas de peso)
export const milliToText = (milli: number) => (milli / 1000).toFixed(3);

const currency = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
});

// 257266 → "$2,572.66"
export const formatMoney = (cents: number) => currency.format(cents / 100);

const MONTHS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

// Fechas guardadas sin hora (UTC): "26 oct al 1 nov 2026"
export function periodLabel(start: Date, end: Date): string {
  const day = (d: Date) => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  const startYear = start.getUTCFullYear();
  const endYear = end.getUTCFullYear();
  return startYear === endYear
    ? `${day(start)} al ${day(end)} ${endYear}`
    : `${day(start)} ${startYear} al ${day(end)} ${endYear}`;
}
