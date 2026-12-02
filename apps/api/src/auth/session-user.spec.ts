import { normalizePhone, sessionHours } from './session-user';

describe('normalizePhone', () => {
  it.each([
    ['9235550192', '9235550192'],
    ['923 555-0192', '9235550192'],
    ['(923) 555 01 92', '9235550192'],
    ['+52 923 555 0192', '9235550192'],
    ['529235550192', '9235550192'],
  ])('"%s" → "%s"', (raw, expected) => {
    expect(normalizePhone(raw)).toBe(expected);
  });

  it.each(['12345', '', '92355501921', 'abc', '+1 923 555 0192'])(
    '"%s" no es un teléfono de 10 dígitos → null',
    (raw) => {
      expect(normalizePhone(raw)).toBeNull();
    },
  );
});

describe('sessionHours', () => {
  it('el cliente queda conectado 30 días; el personal, 8 horas', () => {
    expect(sessionHours('CUSTOMER')).toBe(720);
    expect(sessionHours('ADMIN')).toBe(8);
    expect(sessionHours('SUPERADMIN')).toBe(8);
    expect(sessionHours('TECHNICIAN')).toBe(8);
  });
});
