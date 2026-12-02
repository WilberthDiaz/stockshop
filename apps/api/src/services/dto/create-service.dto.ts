import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { SERVICE_ICONS, type ServiceIcon } from '../service-icons';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateServiceDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Escribe el nombre del servicio' })
  @MaxLength(60)
  name: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Escribe una descripción corta' })
  @MaxLength(200)
  description: string;

  @IsIn(SERVICE_ICONS, { message: 'Elige un icono de la lista' })
  icon: ServiceIcon;

  // "650" o "650.50". null quita el precio ("Precio después del diagnóstico")
  @IsOptional()
  @ValidateIf((_o, value) => value !== null)
  @Matches(/^\d{1,7}(\.\d{1,2})?$/, {
    message: 'El precio debe ser un número, por ejemplo 650 o 650.50',
  })
  priceFrom?: string | null;

  @IsOptional()
  @IsBoolean()
  visible?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}
