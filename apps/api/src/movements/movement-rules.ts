import { BadRequestException } from '@nestjs/common';
import { MovementReason, MovementType } from '../generated/prisma/client';
import { CreateMovementDto } from './dto/create-movement.dto';

// Qué motivo acepta cada tipo de movimiento
export const REASONS_BY_TYPE: Record<MovementType, MovementReason[]> = {
  ENTRADA: ['INVENTARIO_INICIAL', 'COMPRA', 'DEVOLUCION'],
  SALIDA: ['USO_REPARACION', 'VENTA', 'MERMA'],
  AJUSTE: ['CONTEO_FISICO'],
};

export const REASON_LABEL: Record<MovementReason, string> = {
  INVENTARIO_INICIAL: 'Inventario inicial',
  COMPRA: 'Compra a proveedor',
  DEVOLUCION: 'Devolución de cliente',
  USO_REPARACION: 'Uso en reparación',
  VENTA: 'Venta',
  MERMA: 'Merma',
  CONTEO_FISICO: 'Conteo físico',
};

// En estos motivos la auditoría necesita saber "para qué" o "por qué"
const NOTE_REQUIRED: MovementReason[] = [
  'USO_REPARACION',
  'MERMA',
  'CONTEO_FISICO',
];

// Revisa que el movimiento tenga sentido antes de tocar la base.
// Devuelve la nota ya limpia (o null).
export function validateMovement(dto: CreateMovementDto): {
  note: string | null;
} {
  if (!REASONS_BY_TYPE[dto.type].includes(dto.reason)) {
    throw new BadRequestException(
      'El motivo no corresponde al tipo de movimiento',
    );
  }
  if (dto.reason === 'INVENTARIO_INICIAL') {
    throw new BadRequestException(
      'El inventario inicial solo se registra al dar de alta el producto',
    );
  }
  if (dto.type === 'AJUSTE') {
    if (dto.countedStock === undefined) {
      throw new BadRequestException('Indica la existencia contada');
    }
  } else if (dto.quantity === undefined) {
    throw new BadRequestException('Indica la cantidad');
  }

  const note = dto.note?.trim() || null;
  if (!note && NOTE_REQUIRED.includes(dto.reason)) {
    throw new BadRequestException('Escribe una nota para este motivo');
  }
  return { note };
}

// Cuánto cambia la existencia. En el ajuste se calcula contra la existencia
// real (la que se leyó con la fila bloqueada), no la que vio el usuario.
export function deltaFor(dto: CreateMovementDto, currentStock: number): number {
  if (dto.type === 'ENTRADA') return dto.quantity ?? 0;
  if (dto.type === 'SALIDA') return -(dto.quantity ?? 0);

  const delta = (dto.countedStock ?? currentStock) - currentStock;
  if (delta === 0) {
    throw new BadRequestException('No hay diferencia con la existencia actual');
  }
  return delta;
}
