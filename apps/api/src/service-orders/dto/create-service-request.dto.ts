import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { toNormalizedEmail } from '../../auth/session-user';
import { ApplianceType, VisitWindow } from '../../generated/prisma/client';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

// Datos para crear la cuenta del cliente junto con su primera solicitud
export class NewCustomerDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Escribe tu nombre' })
  @MaxLength(80)
  name: string;

  // Se valida y limpia en el servicio (normalizePhone)
  @IsString()
  @IsNotEmpty({ message: 'Escribe tu teléfono' })
  @MaxLength(20)
  phone: string;

  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @MaxLength(72)
  password: string;

  @IsOptional()
  @Transform(toNormalizedEmail)
  @IsEmail({}, { message: 'Escribe un correo válido' })
  email?: string;
}

// Lo que envía /servicios al pedir un servicio
export class CreateServiceRequestDto {
  @Type(() => Number)
  @IsInt({ message: 'Elige un servicio' })
  serviceId: number;

  @IsEnum(ApplianceType, { message: 'Elige el aparato' })
  appliance: ApplianceType;

  // "2 puertas", "1 tina" u "Otro: horno de microondas"
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  applianceDetail?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  brand?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  model?: string;

  // Fallas elegidas con un toque ("No centrifuga", …)
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  faults: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Escribe la calle y el número' })
  @MaxLength(120)
  street: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Escribe la colonia' })
  @MaxLength(80)
  colonia: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  references?: string;

  // "YYYY-MM-DD" (día de calendario; el rango se valida en el servicio)
  @IsDateString({ strict: true }, { message: 'Elige una fecha válida' })
  preferredDate: string;

  @IsEnum(VisitWindow, { message: 'Elige mañana o tarde' })
  preferredWindow: VisitWindow;

  // Solo sin sesión: con estos datos se crea la cuenta
  @IsOptional()
  @ValidateNested()
  @Type(() => NewCustomerDto)
  account?: NewCustomerDto;
}
