import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../../src/contexts/AuthContext';
import { AdminSettingsPage } from '../../../src/pages/admin/AdminSettingsPage';
import { ApiError } from '../../../src/services/apiClient';
import { createTestApi, seedTestSession } from '../../helpers/authTestHelpers';

describe('AdminSettingsPage', () => {
  beforeEach(() => {
    localStorage.clear();
    seedTestSession('ADMIN');
  });

  it('displays live backend/database health status, active admin account, and RBAC security posture', async () => {
    const health = vi.fn().mockResolvedValue({
      status: 'ok',
      database: 'up',
      checkedAt: '2030-01-15T12:00:00.000Z',
    });

    const api = createTestApi({ health });
    render(
      <AuthProvider api={api}>
        <MemoryRouter>
          <AdminSettingsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText(/operational/i)).toBeInTheDocument();
    expect(screen.getByText(/connected \(up\)/i)).toBeInTheDocument();
    expect(screen.getByText('admin@example.com')).toBeInTheDocument();
    expect(screen.getByText(/append-only audit trail/i)).toBeInTheDocument();
  });

  it('handles degraded or unreachable health check responses cleanly', async () => {
    const health = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(503, 'HEALTH_FAIL', 'Database probe timed out'))
      .mockResolvedValueOnce({
        status: 'ok',
        database: 'up',
        checkedAt: '2030-01-15T12:01:00.000Z',
      });
    const user = userEvent.setup();

    const api = createTestApi({ health });
    render(
      <AuthProvider api={api}>
        <MemoryRouter>
          <AdminSettingsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(/database probe timed out/i);
    await user.click(screen.getByRole('button', { name: /re-check health/i }));
    expect(await screen.findByText(/operational/i)).toBeInTheDocument();
  });
});
