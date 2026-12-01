import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

// scrypt viene con Node: no hace falta instalar bcrypt/argon2 (que necesitan compilar).
const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

const KEY_LENGTH = 64;

// Se guarda como "scrypt$<sal>$<hash>" en hexadecimal.
// La sal es distinta por usuario: dos contraseñas iguales dan hashes distintos.
export async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(plain, salt, KEY_LENGTH);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export async function verifyPassword(
  plain: string,
  stored: string,
): Promise<boolean> {
  const [algorithm, saltHex, hashHex] = stored.split('$');
  if (algorithm !== 'scrypt' || !saltHex || !hashHex) return false;

  const expected = Buffer.from(hashHex, 'hex');
  if (expected.length !== KEY_LENGTH) return false;

  const actual = await scryptAsync(
    plain,
    Buffer.from(saltHex, 'hex'),
    KEY_LENGTH,
  );
  // Compara en tiempo constante: no revela cuántos bytes coinciden
  return timingSafeEqual(actual, expected);
}
