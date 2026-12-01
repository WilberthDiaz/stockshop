import { AuditService } from './audit.service';

describe('AuditService', () => {
  const service = new AuditService();
  const tx = { auditLog: { create: jest.fn() } };

  beforeEach(() => jest.clearAllMocks());

  it('nunca guarda passwordHash ni password en changes', async () => {
    await service.record(tx as never, {
      userId: 1,
      action: 'USER_UPDATED',
      entityType: 'user',
      entityId: 2,
      summary: 'Editó a María',
      changes: {
        name: { from: 'Maria', to: 'María' },
        passwordHash: { from: 'a', to: 'b' },
        password: { from: 'c', to: 'd' },
      },
    });

    expect(tx.auditLog.create.mock.calls[0][0].data.changes).toEqual({
      name: { from: 'Maria', to: 'María' },
    });
  });

  it('omite changes cuando solo traía contraseñas', async () => {
    await service.record(tx as never, {
      userId: 1,
      action: 'USER_PASSWORD_RESET',
      entityType: 'user',
      entityId: 2,
      summary: 'Restableció la contraseña de María',
      changes: { passwordHash: { from: 'a', to: 'b' } },
    });

    expect(tx.auditLog.create.mock.calls[0][0].data).not.toHaveProperty(
      'changes',
    );
  });
});
