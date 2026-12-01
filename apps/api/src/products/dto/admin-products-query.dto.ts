import { Type } from 'class-transformer';
import {
  IsIn,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination';
import { ProductStatus } from '../../generated/prisma/client';

// GET /admin/products?search=cargador&status=PUBLISHED&stock=low&page=1
export class AdminProductsQueryDto extends PaginationQueryDto {
  // Busca en nombre y SKU
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  categoryId?: number;

  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus;

  // low: hay piezas pero igual o menos que su mínimo · out: agotados
  @IsOptional()
  @IsIn(['low', 'out'], { message: 'stock debe ser low u out' })
  stock?: 'low' | 'out';
}
