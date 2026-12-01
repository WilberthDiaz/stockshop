import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { MovementReason } from '../../generated/prisma/client';

export class BatchItemDto {
  @IsInt()
  productId: number;

  @IsInt({ message: 'La cantidad debe ser un número entero' })
  @Min(1, { message: 'La cantidad debe ser al menos 1' })
  @Max(100000)
  quantity: number;
}

// POST /admin/movements/batch — lo que se escaneó con el lector.
// Solo entradas y salidas (un ajuste es un conteo, se hace pieza por pieza).
export class CreateBatchDto {
  @IsIn(['ENTRADA', 'SALIDA'], { message: 'Solo entradas o salidas' })
  type: 'ENTRADA' | 'SALIDA';

  @IsEnum(MovementReason, { message: 'Motivo inválido' })
  reason: MovementReason;

  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'La nota puede tener hasta 300 caracteres' })
  note?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Escanea al menos una pieza' })
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => BatchItemDto)
  items: BatchItemDto[];
}
