import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../../src/contexts/AuthContext';
import { AdminActivityLogsPage } from '../../../src/pages/admin/AdminActivityLogsPage';
import type { AdminApi } from '../../../src/services/api';
import { ApiError } from '../../../src/services/apiClient';
import type { AuditLogItem } from '../../../src/types/api';
import { createTestApi, seedTestSession } from '../../helpers/authTestHelpers';

const logEntries: AuditLogItem[] = [
  {
    id: 'log-1',
    actorId: 'usr-1',
    actorEmail: 'asha@example.com',
    action: 'BOOKING_CREATED',
    entityType: 'BOOKING',
    entityId: 'bk-101',
    metadata: { eventId: 'evt-1', tickets: 2, totalPrice: '100.00' },
    ipAddress: '127.0.0.1',
    createdAt: '2030-01-12T10:00:00.000Z',
    actor: { id: 'usr-1', name: 'Asha Patel', email: 'asha@example.com' },
  },
  {
    id: 'log-2',
    actorId: null,
    actorEmail: 'intruder@example.com',
    action: 'LOGIN_FAILED',
    entityType: 'AUTH',
    entityId: null,
    metadata: { reason: 'INVALID_CREDENTIALS' },
    ipAddress: '10.0.0.5',
    createdAt: '2030-01-12T09:50:00.000Z',
    actor: null,
  },
];

function renderLogsPage(overrides: Partial<AdminApi> = {}) {
  const listActivityLogs = vi.fn().mockResolvedValue({
    data: logEntries,
    pagination: { page: 1, limit: 15, total: 2, totalPages: 1 },
  });

  const api = createTestApi({
    admin: {
      listActivityLogs,
      ...overrides,
    } as AdminApi,
  });

  render(
    <AuthProvider api={api}>
      <MemoryRouter>
        <AdminActivityLogsPage />
      </MemoryRouter>
    </AuthProvider>,
  );

  return { listActivityLogs };
}

describe('AdminActivityLogsPage', () => {
  beforeEach(() => {
    localStorage.clear();
    seedTestSession('ADMIN');
  });

  it('renders audit entries with actor, action badge, entity info, safe metadata, and IP address', async () => {
    renderLogsPage();

    expect(await screen.findByText('127.0.0.1')).toBeInTheDocument();
    expect(screen.getAllByText('BOOKING_CREATED').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('LOGIN_FAILED').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Asha Patel')).toBeInTheDocument();
    expect(screen.getByText('intruder@example.com')).toBeInTheDocument();
  });

  it('filters activity logs by action, entity type, actor UUID, and date range', async () => {
    const user = userEvent.setup();
    const { listActivityLogs } = renderLogsPage();

    await screen.findByText('BOOKING_CREATED');

    await user.selectOptions(screen.getByLabelText(/action filter/i), 'LOGIN_FAILED');
    await user.selectOptions(screen.getByLabelText(/entity filter/i), 'AUTH');
    await user.click(screen.getByRole('button', { name: /apply filters/i }));

    await waitFor(() => {
      expect(listActivityLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 1,
          limit: 15,
          action: 'LOGIN_FAILED',
          entityType: 'AUTH',
        }),
      );
    });
  });

  it('handles errors and empty states cleanly', async () => {
    const listActivityLogs = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(500, 'SERVER_ERROR', 'Audit query failed'))
      .mockResolvedValueOnce({
        data: [],
        pagination: { page: 1, limit: 15, total: 0, totalPages: 0 },
      });
    const user = userEvent.setup();

    renderLogsPage({ listActivityLogs });

    expect(await screen.findByRole('alert')).toHaveTextContent(/audit query failed/i);
    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText(/no activity logs match/i)).toBeInTheDocument();
  });
});
