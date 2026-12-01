import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateProductDto } from './create-product.dto';

// Todo editable menos el stock: para que el historial de inventario cuadre,
// el stock solo cambia con movimientos de entrada/salida (Tarea 9) y ventas.
export class UpdateProductDto extends PartialType(
  OmitType(CreateProductDto, ['stock'] as const),
) {}
