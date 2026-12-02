import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  // Teléfono o correo: si trae "@" es correo; si no, teléfono
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'Escribe tu teléfono o correo' })
  @MaxLength(120)
  identifier: string;

  @IsString()
  @MinLength(1, { message: 'Escribe tu contraseña' })
  @MaxLength(72)
  password: string;
}
