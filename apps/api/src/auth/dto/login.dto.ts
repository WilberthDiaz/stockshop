import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail({}, { message: 'Escribe un correo válido' })
  email: string;

  @IsString()
  @MinLength(1, { message: 'Escribe tu contraseña' })
  @MaxLength(72)
  password: string;
}
