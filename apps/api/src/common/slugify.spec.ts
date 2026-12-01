import { slugify } from './slugify';

describe('slugify', () => {
  it('quita acentos, mayúsculas y símbolos', () => {
    expect(slugify('Audífonos Inalámbricos!')).toBe('audifonos-inalambricos');
  });

  it('junta espacios y guiones repetidos', () => {
    expect(slugify('  Cargador   USB-C  30W ')).toBe('cargador-usb-c-30w');
  });

  it('convierte la ñ en n', () => {
    expect(slugify('Diseño Pequeño')).toBe('diseno-pequeno');
  });
});
