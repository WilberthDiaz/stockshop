import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateUserDto } from '../../users/dto/create-user.dto';
import { LoginDto } from './login.dto';

// Igual que el ValidationPipe global: transforma y luego valida
async function check<T extends object>(cls: new () => T, body: object) {
  const dto = plainToInstance(cls, body);
  return { dto, errors: await validate(dto) };
}

describe('correo con espacios o mayúsculas', () => {
  it('LoginDto lo acepta y lo deja limpio', async () => {
    const { dto, errors } = await check(LoginDto, {
      email: '  Maria@Taller.com ',
      password: 'x',
    });
    expect(errors).toHaveLength(0);
    expect(dto.email).toBe('maria@taller.com');
  });

  it('CreateUserDto lo acepta y lo deja limpio', async () => {
    const { dto, errors } = await check(CreateUserDto, {
      name: 'María',
      email: ' Maria@Taller.com',
      password: 'secreta123',
    });
    expect(errors).toHaveLength(0);
    expect(dto.email).toBe('maria@taller.com');
  });
});
