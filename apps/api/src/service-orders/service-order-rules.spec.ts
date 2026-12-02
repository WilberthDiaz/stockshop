import {
  customerMessage,
  folio,
  isOpen,
  nextStatus,
  preferredDateError,
} from './service-order-rules';

describe('reglas de las órdenes de servicio', () => {
  it('folio: OS- y el id con 6 dígitos', () => {
    expect(folio(312)).toBe('OS-000312');
    expect(folio(1234567)).toBe('OS-1234567');
  });

  it('las etapas avanzan en orden y se detienen al entregar o cancelar', () => {
    expect(nextStatus('RECIBIDO')).toBe('ASIGNADO');
    expect(nextStatus('ASIGNADO')).toBe('EN_CAMINO');
    expect(nextStatus('EN_CAMINO')).toBe('EN_REPARACION');
    expect(nextStatus('EN_REPARACION')).toBe('LISTO');
    expect(nextStatus('LISTO')).toBe('ENTREGADO');
    expect(nextStatus('ENTREGADO')).toBeNull();
    expect(nextStatus('CANCELADO')).toBeNull();
  });

  it('abierta = ni entregada ni cancelada', () => {
    expect(isOpen('EN_CAMINO')).toBe(true);
    expect(isOpen('ENTREGADO')).toBe(false);
    expect(isOpen('CANCELADO')).toBe(false);
  });

  it('mensajes que ve el cliente en cada etapa', () => {
    expect(customerMessage('RECIBIDO', {})).toBe('Recibimos tu solicitud');
    expect(customerMessage('RECIBIDO', { origin: 'TALLER' })).toBe(
      'Orden levantada en el taller',
    );
    expect(
      customerMessage('ASIGNADO', {
        technicianName: 'Amador',
        visitDate: new Date('2026-12-04T00:00:00Z'),
        visitWindow: 'MANANA',
      }),
    ).toBe('Técnico: Amador · visita el vie 4 dic, por la mañana');
    expect(customerMessage('EN_CAMINO', { technicianName: 'Amador' })).toBe(
      'Amador va en camino',
    );
    expect(customerMessage('LISTO', {})).toBe('Tu aparato está listo');
    expect(
      customerMessage('CANCELADO', { cancelReason: 'Fuera de zona' }),
    ).toBe('Cancelado: Fuera de zona');
  });

  describe('fecha preferida: de hoy (hora de México) a 14 días', () => {
    // 1 dic 2026, 23:30 en México = 2 dic 05:30 UTC: "hoy" sigue siendo el 1
    const now = new Date('2026-12-02T05:30:00Z');
    it.each(['2026-12-01', '2026-12-08', '2026-12-15'])('%s es válida', (d) => {
      expect(preferredDateError(d, now)).toBeNull();
    });
    it('ayer no', () => {
      expect(preferredDateError('2026-11-30', now)).toBe(
        'Elige una fecha de hoy en adelante',
      );
    });
    it('a más de 14 días no', () => {
      expect(preferredDateError('2026-12-16', now)).toBe(
        'Elige una fecha dentro de los próximos 14 días',
      );
    });
  });
});
