import type { AppApi } from '../../src/services/api';
import type { User, UserRole } from '../../src/types/api';

export function seedTestSession(role: UserRole = 'ADMIN', overrides: Partial<User> = {}): User {
  const user: User = {
    id: role === 'ADMIN' ? 'admin-1' : 'user-1',
    name: role === 'ADMIN' ? 'System Admin' : 'Regular User',
    email: role === 'ADMIN' ? 'admin@example.com' : 'user@example.com',
    role,
    createdAt: '2030-01-01T00:00:00.000Z',
    ...overrides,
  };
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const body = btoa(JSON.stringify({ sub: user.id, role: user.role, exp }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  localStorage.setItem(
    'etb_auth_session',
    JSON.stringify({ token: `${header}.${body}.sig`, user }),
  );
  return user;
}

export function createTestApi(overrides: Partial<AppApi> = {}): AppApi {
  return {
    auth: {
      register: async () => {
        throw new Error('register not mocked');
      },
      login: async () => {
        throw new Error('login not mocked');
      },
    },
    events: {
      list: async () => ({ data: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } }),
      search: async () => ({
        data: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      }),
      getById: async () => {
        throw new Error('getById not mocked');
      },
      create: async () => {
        throw new Error('create not mocked');
      },
      update: async () => {
        throw new Error('update not mocked');
      },
      remove: async () => undefined,
      addSeats: async () => {
        throw new Error('addSeats not mocked');
      },
    },
    bookings: {
      book: async () => {
        throw new Error('book not mocked');
      },
      listMine: async () => ({
        data: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      }),
      cancel: async () => {
        throw new Error('cancel not mocked');
      },
    },
    ...overrides,
  };
}
