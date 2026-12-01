import { deltaFor, validateMovement } from './movement-rules';

describe('reglas de movimientos', () => {
  it.each([
    ['ENTRADA', 'VENTA'],
    ['SALIDA', 'COMPRA'],
    ['AJUSTE', 'MERMA'],
  ])('400 si %s lleva el motivo %s', (type, reason) => {
    expect(() =>
      validateMovement({ type, reason, quantity: 1 } as never),
    ).toThrow('El motivo no corresponde al tipo de movimiento');
  });

  it('400 si piden INVENTARIO_INICIAL por el endpoint', () => {
    expect(() =>
      validateMovement({
        type: 'ENTRADA',
        reason: 'INVENTARIO_INICIAL',
        quantity: 1,
      } as never),
    ).toThrow(
      'El inventario inicial solo se registra al dar de alta el producto',
    );
  });

  it.each(['USO_REPARACION', 'MERMA'])(
    '400 si %s no trae nota (o solo espacios)',
    (reason) => {
      expect(() =>
        validateMovement({
          type: 'SALIDA',
          reason,
          quantity: 1,
          note: '   ',
        } as never),
      ).toThrow('Escribe una nota para este motivo');
    },
  );

  it('el conteo físico también exige nota', () => {
    expect(() =>
      validateMovement({
        type: 'AJUSTE',
        reason: 'CONTEO_FISICO',
        countedStock: 3,
      } as never),
    ).toThrow('Escribe una nota para este motivo');
  });

  it('recorta la nota y la deja null si es opcional y viene vacía', () => {
    expect(
      validateMovement({
        type: 'ENTRADA',
        reason: 'COMPRA',
        quantity: 2,
        note: '  ',
      } as never),
    ).toEqual({ note: null });
    expect(
      validateMovement({
        type: 'ENTRADA',
        reason: 'COMPRA',
        quantity: 2,
        note: ' Fact A-1 ',
      } as never),
    ).toEqual({ note: 'Fact A-1' });
  });

  it('400 si entrada/salida no trae quantity, o ajuste no trae countedStock', () => {
    expect(() =>
      validateMovement({ type: 'SALIDA', reason: 'VENTA' } as never),
    ).toThrow('Indica la cantidad');
    expect(() =>
      validateMovement({
        type: 'AJUSTE',
        reason: 'CONTEO_FISICO',
        note: 'x',
      } as never),
    ).toThrow('Indica la existencia contada');
  });

  it('delta: entrada suma, salida resta, ajuste = contada − actual', () => {
    expect(deltaFor({ type: 'ENTRADA', quantity: 3 } as never, 5)).toBe(3);
    expect(deltaFor({ type: 'SALIDA', quantity: 2 } as never, 5)).toBe(-2);
    expect(deltaFor({ type: 'AJUSTE', countedStock: 4 } as never, 5)).toBe(-1);
    expect(() =>
      deltaFor({ type: 'AJUSTE', countedStock: 5 } as never, 5),
    ).toThrow('No hay diferencia con la existencia actual');
  });
});
