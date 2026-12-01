import { PartialType } from '@nestjs/mapped-types';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

// Montos en centavos y tarifas por minuto en milésimas de peso (la web convierte)
export class CreateEmployeeDto {
  @IsString()
  @IsNotEmpty({ message: 'Escribe el nombre' })
  @MaxLength(100)
  name: string;

  @IsString()
  @IsNotEmpty({ message: 'Escribe el cargo' })
  @MaxLength(60)
  position: string;

  @IsInt()
  @Min(0)
  @Max(100_000_000)
  weeklySalary: number;

  @IsInt()
  @Min(0)
  @Max(10_000_000)
  dailySalary: number;

  @IsInt()
  @Min(0)
  @Max(1_000_000)
  overtimeRate: number;

  @IsInt()
  @Min(0)
  @Max(1_000_000)
  lateRate: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000_000)
  absenceCost?: number;

  @IsOptional()
  @IsString()
  @MaxLength(18)
  curp?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  socialSecurityNo?: string;
}

export class UpdateEmployeeDto extends PartialType(CreateEmployeeDto) {
  // false = dar de baja (no se borra: las nóminas lo referencian)
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
