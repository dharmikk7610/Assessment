import type { AxiosAdapter, AxiosResponse } from 'axios';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient, extractApiError } from '../../src/services/apiClient';

function mockAdapter(
  handler: (config: Parameters<AxiosAdapter>[0]) => Promise<AxiosResponse> | AxiosResponse,
): AxiosAdapter {
  return async (config) => handler(config);
}

describe('apiClient', () => {
  it('attaches Bearer token when token getter returns a token', async () => {
    let seenAuthHeader: unknown;
    const client = createApiClient({
      baseURL: 'http://api.test',
      getToken: () => 'jwt-token-123',
      onUnauthorized: vi.fn(),
      adapter: mockAdapter((config) => {
        seenAuthHeader = config.headers?.Authorization;
        return {
          data: { ok: true },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        };
      }),
    });

    const response = await client.get<{ ok: boolean }>('/api/events');

    expect(response.data).toEqual({ ok: true });
    expect(seenAuthHeader).toBe('Bearer jwt-token-123');
  });

  it('invokes onUnauthorized when a request with a token receives 401', async () => {
    const onUnauthorized = vi.fn();
    const client = createApiClient({
      baseURL: 'http://api.test',
      getToken: () => 'expired-token',
      onUnauthorized,
      adapter: mockAdapter((config) =>
        Promise.reject({
          isAxiosError: true,
          response: {
            status: 401,
            data: { error: { code: 'INVALID_TOKEN', message: 'Invalid or expired token' } },
          },
          config,
        }),
      ),
    });

    await expect(client.get('/api/bookings/me')).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      code: 'INVALID_TOKEN',
      message: 'Invalid or expired token',
    });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('does not invoke onUnauthorized on unauthenticated 401 login failures', async () => {
    const onUnauthorized = vi.fn();
    const client = createApiClient({
      baseURL: 'http://api.test',
      getToken: () => null,
      onUnauthorized,
      adapter: mockAdapter((config) =>
        Promise.reject({
          isAxiosError: true,
          response: {
            status: 401,
            data: { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } },
          },
          config,
        }),
      ),
    });

    await expect(client.post('/api/auth/login', {})).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('extracts field details from validation errors and falls back gracefully on network errors', () => {
    const validationErr = extractApiError({
      isAxiosError: true,
      response: {
        status: 400,
        data: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Request validation failed',
            details: [{ field: 'tickets', message: 'tickets must be at least 1' }],
          },
        },
      },
    });

    expect(validationErr.details).toEqual([
      { field: 'tickets', message: 'tickets must be at least 1' },
    ]);

    const networkErr = extractApiError(new Error('Network Error'));
    expect(networkErr.status).toBe(0);
    expect(networkErr.code).toBe('NETWORK_ERROR');
  });

  it('configures a finite request timeout and maps ECONNABORTED to REQUEST_TIMEOUT', () => {
    const client = createApiClient({
      baseURL: 'http://api.test',
      getToken: () => null,
    });
    expect(client.defaults.timeout).toBeGreaterThan(0);

    const timeoutErr = extractApiError({
      isAxiosError: true,
      code: 'ECONNABORTED',
      message: 'timeout of 65000ms exceeded',
    });
    expect(timeoutErr.status).toBe(0);
    expect(timeoutErr.code).toBe('REQUEST_TIMEOUT');
    expect(timeoutErr.message.toLowerCase()).toContain('waking up');
  });
});
