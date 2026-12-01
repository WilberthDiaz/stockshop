import {
  amountInWords,
  autoObservation,
  computeLine,
  LineInput,
} from './payroll-math';

// La semana del 26 de oct al 1 de nov de 2026, tal como está en el Excel.
// Montos en centavos; tarifas por minuto en milésimas de peso.
const base: LineInput = {
  weeklySalary: 145208,
  overtimeMinutes: 0,
  overtimeRate: 0,
  bonus: 0,
  proportionalPay: 0,
  lateMinutes: 0,
  lateRate: 0,
  absences: 0,
  absenceCost: 0,
  imss: 0,
  isr: 0,
  advance: 0,
  notWorked: false,
};

describe('computeLine: igual que el Excel, al centavo', () => {
  it.each([
    // empleado, tiempo extra (min, tarifa), bono, retardo (min, tarifa), faltas, percepciones, deducciones, neto
    ['Empleado A', 50, 650, 34792, 54, 460, 2, 183250, 2484, 180766],
    ['Empleado B', 710, 830, 54792, 32, 520, 1, 258930, 1664, 257266],
    ['Empleado C', 80, 750, 34792, 54, 520, 6, 186000, 2808, 183192],
    ['Empleado E', 670, 600, 14792, 3, 460, 7, 200200, 138, 200062],
  ])(
    '%s',
    (
      _name,
      otMin,
      otRate,
      bonus,
      lateMin,
      lateRate,
      absences,
      perc,
      ded,
      net,
    ) => {
      const result = computeLine({
        ...base,
        overtimeMinutes: otMin,
        overtimeRate: otRate,
        bonus,
        lateMinutes: lateMin,
        lateRate,
        absences,
      });
      expect(result.totalPerceptions).toBe(perc);
      expect(result.totalDeductions).toBe(ded);
      expect(result.netPay).toBe(net);
    },
  );

  it('detalle del Empleado B: 710 min × $0.83 = $589.30 y 32 min × $0.52 = $16.64', () => {
    const result = computeLine({
      ...base,
      overtimeMinutes: 710,
      overtimeRate: 830,
      lateMinutes: 32,
      lateRate: 520,
    });
    expect(result.overtimePay).toBe(58930);
    expect(result.lateDeduction).toBe(1664);
  });

  it('Empleado D: "no trabajó" deja todo en cero', () => {
    const result = computeLine({ ...base, bonus: 5000, notWorked: true });
    expect(result).toEqual({
      overtimePay: 0,
      lateDeduction: 0,
      absenceDeduction: 0,
      totalPerceptions: 0,
      totalDeductions: 0,
      netPay: 0,
    });
  });

  it('las faltas se descuentan solo si el empleado tiene costo por falta', () => {
    expect(computeLine({ ...base, absences: 2 }).absenceDeduction).toBe(0);
    expect(
      computeLine({ ...base, absences: 2, absenceCost: 20744 })
        .absenceDeduction,
    ).toBe(41488);
  });

  it('IMSS, ISR y anticipo se restan; el pago proporcional se suma', () => {
    const result = computeLine({
      ...base,
      proportionalPay: 1000,
      imss: 500,
      isr: 300,
      advance: 20000,
    });
    expect(result.totalPerceptions).toBe(146208);
    expect(result.totalDeductions).toBe(20800);
    expect(result.netPay).toBe(125408);
  });

  it('el total de la semana del Excel es $8,212.86', () => {
    const nets = [180766, 257266, 183192, 0, 200062];
    expect(nets.reduce((a, b) => a + b, 0)).toBe(821286);
  });
});

describe('amountInWords', () => {
  it.each([
    [180766, 'MIL OCHOCIENTOS SIETE PESOS 66/100 M.N.'],
    [257266, 'DOS MIL QUINIENTOS SETENTA Y DOS PESOS 66/100 M.N.'],
    [183192, 'MIL OCHOCIENTOS TREINTA Y UN PESOS 92/100 M.N.'],
    [200062, 'DOS MIL PESOS 62/100 M.N.'],
    [100100, 'MIL UN PESOS 00/100 M.N.'],
    [2100, 'VEINTIÚN PESOS 00/100 M.N.'],
    [10000, 'CIEN PESOS 00/100 M.N.'],
    [11600, 'CIENTO DIECISÉIS PESOS 00/100 M.N.'],
    [100, 'UN PESO 00/100 M.N.'],
    [0, 'CERO PESOS 00/100 M.N.'],
    [2100000, 'VEINTIÚN MIL PESOS 00/100 M.N.'],
    [100000000, 'UN MILLÓN DE PESOS 00/100 M.N.'],
    [250050005, 'DOS MILLONES QUINIENTOS MIL QUINIENTOS PESOS 05/100 M.N.'],
  ])('%i centavos → %s', (cents, words) => {
    expect(amountInWords(cents)).toBe(words);
  });
});

describe('autoObservation', () => {
  it('describe lo que pasó en la semana', () => {
    expect(
      autoObservation({ absences: 2, lateMinutes: 54, overtimeMinutes: 50 }),
    ).toBe('2 faltas · 54 min de retardo · 50 min extra');
    expect(
      autoObservation({ absences: 1, lateMinutes: 0, overtimeMinutes: 0 }),
    ).toBe('1 falta');
    expect(
      autoObservation({ absences: 0, lateMinutes: 0, overtimeMinutes: 0 }),
    ).toBe('Sin incidencias');
  });
});
