import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination';
import {
  ApplianceType,
  ServiceStatus,
  VisitWindow,
} from '../../generated/prisma/client';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

// ?status=RECIBIDO&technicianId=4&q=OS-000312&page=1
export class AdminOrdersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(ServiceStatus)
  status?: ServiceStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  technicianId?: number;

  // Folio, nombre o teléfono
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  q?: string;
}

export class AssignOrderDto {
  @Type(() => Number)
  @IsInt({ message: 'Elige un técnico' })
  technicianId: number;

  @IsDateString({ strict: true }, { message: 'Elige el día de la visita' })
  visitDate: string;

  @IsEnum(VisitWindow, { message: 'Elige mañana o tarde' })
  visitWindow: VisitWindow;
}

export class CancelOrderDto {
  // Se revisa en el servicio que no quede vacío (con espacios cuenta como vacío)
  @IsString({ message: 'Escribe el motivo de la cancelación' })
  @MaxLength(200)
  reason: string;
}

export class OrderNoteDto {
  @IsString()
  @MaxLength(1000)
  internalNote: string;
}

// "Nueva orden de servicio" en el taller: todo opcional menos el servicio.
// Lo que falte se escribe a mano en la hoja impresa o se captura después.
export class CreateShopOrderDto {
  @Type(() => Number)
  @IsInt({ message: 'Elige un servicio' })
  serviceId: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  contactName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  contactPhone?: string;

  @IsOptional()
  @IsEnum(ApplianceType)
  appliance?: ApplianceType;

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

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  faults?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  street?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  colonia?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  references?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  technicianId?: number;

  @IsOptional()
  @IsDateString({ strict: true })
  visitDate?: string;

  @IsOptional()
  @IsEnum(VisitWindow)
  visitWindow?: VisitWindow;
}
