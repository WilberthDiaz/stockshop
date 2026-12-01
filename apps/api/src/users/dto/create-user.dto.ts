import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { toNormalizedEmail } from '../../auth/session-user';

// Roles que el superusuario puede asignar (CUSTOMER es para la tienda, después)
export const STAFF_ROLES = ['ADMIN', 'SUPERADMIN'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export class CreateUserDto {
  @IsString()
  @IsNotEmpty({ message: 'Escribe el nombre' })
  @MaxLength(80)
  name: string;

  @Transform(toNormalizedEmail)
  @IsEmail({}, { message: 'Escribe un correo válido' })
  email: string;

  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @MaxLength(72)
  password: string;

  @IsOptional()
  @IsIn(STAFF_ROLES, { message: 'El rol debe ser ADMIN o SUPERADMIN' })
  role?: StaffRole;
}
