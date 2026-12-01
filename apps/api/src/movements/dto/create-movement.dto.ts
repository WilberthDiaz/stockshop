import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { MovementReason, MovementType } from '../../generated/prisma/client';

// POST /admin/products/:id/movements
// Entrada/Salida: quantity (positiva; el servidor pone el signo).
// Ajuste: countedStock (lo que se contó en el anaquel).
export class CreateMovementDto {
  @IsEnum(MovementType, { message: 'Tipo de movimiento inválido' })
  type: MovementType;

  @IsEnum(MovementReason, { message: 'Motivo inválido' })
  reason: MovementReason;

  @IsOptional()
  @IsInt({ message: 'La cantidad debe ser un número entero' })
  @Min(1, { message: 'La cantidad debe ser al menos 1' })
  @Max(100000)
  quantity?: number;

  @IsOptional()
  @IsInt({ message: 'La existencia contada debe ser un número entero' })
  @Min(0, { message: 'La existencia contada no puede ser negativa' })
  @Max(100000)
  countedStock?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'La nota puede tener hasta 300 caracteres' })
  note?: string;
}
