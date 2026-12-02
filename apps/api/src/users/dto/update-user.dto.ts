import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { STAFF_ROLES, type StaffRole } from './create-user.dto';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

// El correo no se cambia: identifica a la persona en la auditoría
export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Escribe el nombre' })
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsIn(STAFF_ROLES, {
    message: 'El rol debe ser ADMIN, SUPERADMIN o TECHNICIAN',
  })
  role?: StaffRole;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  // Nueva contraseña (restablecer)
  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @MaxLength(72)
  password?: string;

  // Datos del técnico (un ADMIN también los puede cambiar)
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  vehicle?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  plates?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsInt({ each: true })
  serviceIds?: number[];
}
