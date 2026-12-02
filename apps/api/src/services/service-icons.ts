// Iconos que el admin puede elegir para un servicio. La web dibuja cada uno
// (apps/web/src/admin/services/ServiceIcon.tsx): si agregas uno aquí, dibújalo allá.
export const SERVICE_ICONS = [
  'mantenimiento',
  'llave',
  'minisplit',
  'lupa',
  'refrigerador',
  'lavadora',
  'rayo',
  'gota',
] as const;

export type ServiceIcon = (typeof SERVICE_ICONS)[number];
