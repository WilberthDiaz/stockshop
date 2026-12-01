import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreatePayrollWeekDto {
  // Lunes de la semana, AAAA-MM-DD
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'La fecha de inicio debe ser AAAA-MM-DD',
  })
  startDate: string;
}

const MAX_MINUTES = 10_080; // minutos de una semana
const MAX_CENTS = 100_000_000;

// Lo que se captura de un empleado en la semana (montos en centavos)
export class UpdatePayrollLineDto {
  @IsOptional()
  @IsBoolean()
  notWorked?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(7)
  days?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_MINUTES)
  overtimeMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  bonus?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  proportionalPay?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_MINUTES)
  lateMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(7)
  absences?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  advance?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  imss?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  isr?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  comments?: string;
}

export class ReceiptSettingsDto {
  @IsString()
  @MaxLength(120)
  businessName: string;

  @IsString()
  @MaxLength(200)
  ownerLine: string;
}
