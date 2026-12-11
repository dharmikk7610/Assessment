import axios, { type AxiosAdapter, type AxiosInstance } from 'axios';
import type { ApiErrorPayload, ApiFieldIssue } from '../types/api';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: ApiFieldIssue[];

  constructor(status: number, code: string, message: string, details?: ApiFieldIssue[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function extractApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (axios.isAxiosError<ApiErrorPayload>(error) && error.response) {
    const status = error.response.status;
    const payload = error.response.data?.error;
    if (payload && typeof payload.message === 'string') {
      return new ApiError(status, payload.code || 'API_ERROR', payload.message, payload.details);
    }
    return new ApiError(status, 'API_ERROR', `Request failed with status ${status}`);
  }

  return new ApiError(
    0,
    'NETWORK_ERROR',
    'Unable to reach the server. Please check your connection and try again.',
  );
}

export interface ApiClientConfig {
  baseURL?: string;
  getToken: () => string | null;
  onUnauthorized?: () => void;
  adapter?: AxiosAdapter;
}

export function createApiClient({
  baseURL = '',
  getToken,
  onUnauthorized,
  adapter,
}: ApiClientConfig): AxiosInstance {
  const instance = axios.create({
    baseURL,
    headers: { 'Content-Type': 'application/json' },
    ...(adapter ? { adapter } : {}),
  });

  instance.interceptors.request.use((config) => {
    const token = getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });

  instance.interceptors.response.use(
    (response) => response,
    (error: unknown) => {
      const apiError = extractApiError(error);
      if (apiError.status === 401 && getToken()) {
        onUnauthorized?.();
      }
      return Promise.reject(apiError);
    },
  );

  return instance;
}
