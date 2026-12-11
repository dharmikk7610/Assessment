import {
  adminActivityLogsQuerySchema,
  adminBookingsQuerySchema,
  adminEventsQuerySchema,
  adminUsersQuerySchema,
} from '../../../src/validators/admin.validators';

describe('admin query validators', () => {
  describe('adminUsersQuerySchema', () => {
    it('applies pagination defaults and optional search/role filters', () => {
      expect(adminUsersQuerySchema.parse({})).toEqual({ page: 1, limit: 10 });
      expect(
        adminUsersQuerySchema.parse({ q: ' asha ', role: 'USER', page: '2', limit: '25' }),
      ).toEqual({
        q: 'asha',
        role: 'USER',
        page: 2,
        limit: 25,
      });
    });

    it('rejects invalid roles and out-of-range pagination', () => {
      expect(adminUsersQuerySchema.safeParse({ role: 'SUPERADMIN' }).success).toBe(false);
      expect(adminUsersQuerySchema.safeParse({ limit: '101' }).success).toBe(false);
    });
  });

  describe('adminEventsQuerySchema', () => {
    it('defaults status to all and validates allowed statuses', () => {
      expect(adminEventsQuerySchema.parse({})).toEqual({ page: 1, limit: 10, status: 'all' });
      expect(adminEventsQuerySchema.parse({ q: 'ROCK-01', status: 'sold_out' })).toMatchObject({
        q: 'ROCK-01',
        status: 'sold_out',
      });
      expect(adminEventsQuerySchema.safeParse({ status: 'archived' }).success).toBe(false);
    });
  });

  describe('adminBookingsQuerySchema', () => {
    it('validates status, eventId UUID, and date ranges', () => {
      const parsed = adminBookingsQuerySchema.parse({
        status: 'CONFIRMED',
        eventId: '6f605ac0-1289-4d06-8a1b-86b118a30e37',
        from: '2030-01-01T00:00:00Z',
        to: '2030-01-31T23:59:59Z',
      });
      expect(parsed.status).toBe('CONFIRMED');
      expect(parsed.from).toBeInstanceOf(Date);
    });

    it('rejects inverted date ranges and invalid eventId', () => {
      expect(
        adminBookingsQuerySchema.safeParse({
          from: '2030-02-01T00:00:00Z',
          to: '2030-01-01T00:00:00Z',
        }).success,
      ).toBe(false);
      expect(adminBookingsQuerySchema.safeParse({ eventId: 'not-uuid' }).success).toBe(false);
    });
  });

  describe('adminActivityLogsQuerySchema', () => {
    it('accepts valid action, entityType, actorId, and date range', () => {
      const parsed = adminActivityLogsQuerySchema.parse({
        action: 'LOGIN_FAILED',
        entityType: 'AUTH',
        actorId: '6f605ac0-1289-4d06-8a1b-86b118a30e37',
      });
      expect(parsed.action).toBe('LOGIN_FAILED');
      expect(parsed.entityType).toBe('AUTH');
    });

    it('rejects unknown action or inverted dates', () => {
      expect(adminActivityLogsQuerySchema.safeParse({ action: 'HACKED' }).success).toBe(false);
      expect(
        adminActivityLogsQuerySchema.safeParse({
          from: '2030-05-01T00:00:00Z',
          to: '2030-04-01T00:00:00Z',
        }).success,
      ).toBe(false);
    });
  });
});
