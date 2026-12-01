import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { toNormalizedEmail } from '../session-user';

export class LoginDto {
  @Transform(toNormalizedEmail)
  @IsEmail({}, { message: 'Escribe un correo válido' })
  email: string;

  @IsString()
  @MinLength(1, { message: 'Escribe tu contraseña' })
  @MaxLength(72)
  password: string;
}
