import type {
  ServiceOrigin,
  ServiceStatus,
  VisitWindow,
} from '../generated/prisma/client';

// Reglas puras de las órdenes de servicio (sin base de datos)

export function folio(id: number): string {
  return `OS-${String(id).padStart(6, '0')}`;
}

// Recibido → Asignado → En camino → En reparación → Listo → Entregado
export const STATUS_FLOW: ServiceStatus[] = [
  'RECIBIDO',
  'ASIGNADO',
  'EN_CAMINO',
  'EN_REPARACION',
  'LISTO',
  'ENTREGADO',
];

export function nextStatus(status: ServiceStatus): ServiceStatus | null {
  const i = STATUS_FLOW.indexOf(status);
  return i === -1 || i === STATUS_FLOW.length - 1 ? null : STATUS_FLOW[i + 1];
}

export function isOpen(status: ServiceStatus): boolean {
  return status !== 'ENTREGADO' && status !== 'CANCELADO';
}

const DAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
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

// Las fechas de visita son de calendario (sin hora): se leen en UTC
export function shortDate(date: Date): string {
  return `${DAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

export function windowLabel(window: VisitWindow): string {
  return window === 'MANANA' ? 'por la mañana' : 'por la tarde';
}

export interface MessageContext {
  origin?: ServiceOrigin;
  technicianName?: string | null;
  visitDate?: Date | null;
  visitWindow?: VisitWindow | null;
  cancelReason?: string | null;
}

// El texto de cada etapa en la línea de tiempo del cliente
export function customerMessage(
  status: ServiceStatus,
  ctx: MessageContext,
): string {
  switch (status) {
    case 'RECIBIDO':
      return ctx.origin === 'TALLER'
        ? 'Orden levantada en el taller'
        : 'Recibimos tu solicitud';
    case 'ASIGNADO': {
      const who = `Técnico: ${ctx.technicianName ?? 'por asignar'}`;
      if (!ctx.visitDate) return who;
      const when = `visita el ${shortDate(ctx.visitDate)}`;
      return ctx.visitWindow
        ? `${who} · ${when}, ${windowLabel(ctx.visitWindow)}`
        : `${who} · ${when}`;
    }
    case 'EN_CAMINO':
      return `${ctx.technicianName ?? 'Tu técnico'} va en camino`;
    case 'EN_REPARACION':
      return 'Estamos reparando tu aparato';
    case 'LISTO':
      return 'Tu aparato está listo';
    case 'ENTREGADO':
      return 'Entregado';
    case 'CANCELADO':
      return `Cancelado: ${ctx.cancelReason ?? 'sin motivo'}`;
  }
}

// México centro: UTC−6 fijo (sin horario de verano desde 2022)
const MEXICO_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

// "YYYY-MM-DD" de hoy en México
export function mexicoToday(now: Date = new Date()): string {
  return new Date(now.getTime() - MEXICO_OFFSET_MS).toISOString().slice(0, 10);
}

export const MAX_DAYS_AHEAD = 14;

// null si la fecha sirve; si no, el mensaje para el cliente
export function preferredDateError(
  date: string,
  now: Date = new Date(),
): string | null {
  const today = Date.parse(`${mexicoToday(now)}T00:00:00Z`);
  const chosen = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(chosen)) return 'Elige una fecha válida';
  if (chosen < today) return 'Elige una fecha de hoy en adelante';
  if (chosen > today + MAX_DAYS_AHEAD * DAY_MS) {
    return `Elige una fecha dentro de los próximos ${MAX_DAYS_AHEAD} días`;
  }
  return null;
}
