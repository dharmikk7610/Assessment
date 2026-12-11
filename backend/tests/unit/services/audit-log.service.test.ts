import {
  AuditLogService,
  type AuditLogCreateInput,
  type AuditLogRepository,
} from '../../../src/services/audit-log.service';

describe('AuditLogService', () => {
  it('strips sensitive credential keys from metadata before persisting', async () => {
    const createMock = jest.fn<Promise<void>, [AuditLogCreateInput]>().mockResolvedValue();
    const repo = { create: createMock } as unknown as AuditLogRepository;
    const service = new AuditLogService(repo);

    await service.record({
      actorId: 'user-1',
      actorEmail: 'asha@example.com',
      action: 'LOGIN_FAILED',
      entityType: 'AUTH',
      metadata: {
        reason: 'invalid_credentials',
        password: 'plain-password-123',
        token: 'jwt-secret-token',
        authorization: 'Bearer abc',
        passwordHash: '$2b$10$abc',
      },
      ipAddress: '127.0.0.1',
    });

    expect(createMock).toHaveBeenCalledWith({
      actorId: 'user-1',
      actorEmail: 'asha@example.com',
      action: 'LOGIN_FAILED',
      entityType: 'AUTH',
      entityId: null,
      metadata: { reason: 'invalid_credentials' },
      ipAddress: '127.0.0.1',
    });
  });

  it('never throws if audit persistence fails unexpectedly', async () => {
    const repo = {
      create: jest.fn().mockRejectedValue(new Error('DB transient error')),
    } as unknown as AuditLogRepository;
    const service = new AuditLogService(repo);

    await expect(
      service.record({
        action: 'LOGIN_SUCCESS',
        entityType: 'AUTH',
        actorEmail: 'asha@example.com',
      }),
    ).resolves.toBeUndefined();
  });
});
