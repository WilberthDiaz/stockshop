import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { STAFF_ROLES, type StaffRole } from './create-user.dto';

// El correo no se cambia: identifica a la persona en la auditoría
export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Escribe el nombre' })
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsIn(STAFF_ROLES, { message: 'El rol debe ser ADMIN o SUPERADMIN' })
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
}
