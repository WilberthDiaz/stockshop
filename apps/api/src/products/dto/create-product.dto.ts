import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ProductStatus } from '../../generated/prisma/client';

// Una característica de la pieza: "Voltaje" → "115 V"
export class ProductSpecDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  label: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  value: string;
}

export class CreateProductDto {
  // Ej. "ELEC-003": mayúsculas, números y guiones
  @Matches(/^[A-Z0-9-]{3,30}$/, {
    message: 'sku debe tener 3 a 30 caracteres: mayúsculas, números o guiones',
  })
  sku: string;

  // Código de fábrica para el lector (EAN/UPC…). Se guarda sin espacios.
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @Matches(/^[A-Za-z0-9._/+-]{1,64}$/, {
    message:
      'El código de barras solo lleva letras, números y - . / + _ (hasta 64)',
  })
  barcode?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  // Si no se manda, se genera a partir del nombre
  @IsOptional()
  @IsString()
  @MaxLength(140)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  // Una URL completa (https://…) o una imagen de la web: /productos/ref-cmp15.svg
  @IsOptional()
  @Matches(/^(https?:\/\/|\/)\S+$/, {
    message:
      'imageUrl debe ser una URL (https://…) o una ruta que empiece con /',
  })
  @MaxLength(500)
  imageUrl?: string;

  // Lista completa de características. Al editar se reemplaza entera;
  // mandar [] las borra.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ProductSpecDto)
  specs?: ProductSpecDto[];

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  cost: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  price: number;

  // Stock inicial. Después solo cambia con entradas/salidas (Tarea 9) y ventas.
  @IsOptional()
  @IsInt()
  @Min(0)
  stock?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  minStock?: number;

  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus;

  @IsOptional()
  @IsInt()
  categoryId?: number;
}
