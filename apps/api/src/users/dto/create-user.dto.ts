import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { toNormalizedEmail } from '../../auth/session-user';

// Roles que se dan de alta desde Usuarios. CUSTOMER se registra solo al pedir
// un servicio. TECHNICIAN atiende servicios (entra con su teléfono).
export const STAFF_ROLES = ['ADMIN', 'SUPERADMIN', 'TECHNICIAN'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateUserDto {
  @IsString()
  @IsNotEmpty({ message: 'Escribe el nombre' })
  @MaxLength(80)
  name: string;

  // Obligatorio para admins y superusuarios; opcional para técnicos
  @IsOptional()
  @Transform(toNormalizedEmail)
  @IsEmail({}, { message: 'Escribe un correo válido' })
  email?: string;

  // Obligatorio para técnicos. Se limpia con normalizePhone en el servicio.
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @MaxLength(72)
  password: string;

  @IsOptional()
  @IsIn(STAFF_ROLES, {
    message: 'El rol debe ser ADMIN, SUPERADMIN o TECHNICIAN',
  })
  role?: StaffRole;

  // Solo técnicos: lo que ve el cliente cuando va en camino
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

  // Solo técnicos: servicios del catálogo que atiende
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsInt({ each: true })
  serviceIds?: number[];
}
