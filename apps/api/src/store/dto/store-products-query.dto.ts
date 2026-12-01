import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination';

export const STORE_SORTS = ['newest', 'price_asc', 'price_desc'] as const;
export type StoreSort = (typeof STORE_SORTS)[number];

// GET /store/products?search=audifonos&category=electronica&sort=price_asc&page=1
export class StoreProductsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  // Slug de la categoría, ej. "electronica"
  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsIn(STORE_SORTS)
  sort: StoreSort = 'newest';
}
