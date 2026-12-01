import { hashPassword, verifyPassword } from './password';

describe('password', () => {
  it('no guarda la contraseña en claro y usa sal distinta cada vez', async () => {
    const a = await hashPassword('secreta123');
    const b = await hashPassword('secreta123');
    expect(a).not.toContain('secreta123');
    expect(a).not.toBe(b);
    expect(a).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
  });

  it('verifica la correcta y rechaza la incorrecta', async () => {
    const h = await hashPassword('secreta123');
    await expect(verifyPassword('secreta123', h)).resolves.toBe(true);
    await expect(verifyPassword('secreta124', h)).resolves.toBe(false);
  });

  it('devuelve false con un hash mal formado', async () => {
    await expect(verifyPassword('x', 'basura')).resolves.toBe(false);
  });
});
