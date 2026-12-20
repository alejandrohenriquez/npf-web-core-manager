import { authStorage } from './authStorage';
import { ApiErrorPayload, AuthTokenResponse, StoredAuthSession } from '../types';

declare global {
  interface Window {
    __NPF_CONFIG__?: {
      API_URL?: string;
      BACKEND_URL?: string;
    };
  }
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail?: unknown;

  constructor(status: number, code: string, message: string, detail?: unknown) {
    super(`API Error [${status}]: ${message}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

export type AuthExpiredHandler = (reason?: ApiError) => void;
export type AuthRefreshedHandler = (session: StoredAuthSession) => void;

let authExpiredHandler: AuthExpiredHandler | null = null;
let authRefreshedHandler: AuthRefreshedHandler | null = null;
let inFlightRefresh: Promise<StoredAuthSession> | null = null;

export function setAuthExpiredHandler(handler: AuthExpiredHandler | null): void {
  authExpiredHandler = handler;
}

export function setAuthRefreshedHandler(handler: AuthRefreshedHandler | null): void {
  authRefreshedHandler = handler;
}

function notifyAuthExpired(reason?: ApiError): void {
  authExpiredHandler?.(reason);
}

function notifyAuthRefreshed(session: StoredAuthSession): void {
  authRefreshedHandler?.(session);
}

function normalizeApiUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.endsWith('/api/v1')) return trimmed;
  if (trimmed.endsWith('/api')) return `${trimmed}/v1`;
  return `${trimmed}/api/v1`;
}

function resolveBaseUrl(): string {
  const runtimeCfg = typeof window !== 'undefined' ? window.__NPF_CONFIG__ : undefined;
  const runtimeRaw = runtimeCfg?.API_URL || runtimeCfg?.BACKEND_URL;
  if (runtimeRaw && runtimeRaw.trim() !== '') {
    return normalizeApiUrl(runtimeRaw);
  }

  const buildEnvUrl = import.meta.env.VITE_NPF_CORE_MANAGER_API_URL;
  if (buildEnvUrl && buildEnvUrl.trim() !== '' && buildEnvUrl.trim() !== '/api/v1') {
    return normalizeApiUrl(buildEnvUrl);
  }

  const host = typeof window !== 'undefined' && window.location.hostname ? window.location.hostname : '127.0.0.1';
  return `http://${host}:8010/api/v1`;
}

export const BASE_URL = resolveBaseUrl();

export function getBackendDisplayHost(): string {
  try {
    const u = new URL(BASE_URL, typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:8010');
    return u.host;
  } catch {
    return BASE_URL;
  }
}

function normalizeEndpointPath(endpoint: string): string {
  return endpoint.replace(/^\/+/, '').split('?')[0];
}

function isPublicAuthEndpoint(endpoint: string): boolean {
  const path = normalizeEndpointPath(endpoint);
  return path === 'auth/login' || path === 'auth/refresh';
}

function isAuthLifecycleEndpoint(endpoint: string): boolean {
  const path = normalizeEndpointPath(endpoint);
  return isPublicAuthEndpoint(path) || path === 'auth/logout';
}

async function extractErrorCodeFromClone(response: Response): Promise<string | null> {
  try {
    const errJson = (await response.clone().json()) as Partial<ApiErrorPayload> & {
      detail?: unknown;
    };
    if (!errJson || typeof errJson !== 'object') return null;

    if (typeof errJson.code === 'string' && errJson.code.trim() !== '') {
      return errJson.code;
    }

    const nestedDetail =
      errJson.detail && typeof errJson.detail === 'object'
        ? (errJson.detail as Partial<ApiErrorPayload>)
        : undefined;

    if (typeof nestedDetail?.code === 'string' && nestedDetail.code.trim() !== '') {
      return nestedDetail.code;
    }

    return null;
  } catch {
    return null;
  }
}

async function buildApiError(response: Response): Promise<ApiError> {
  let code = 'HTTP_ERROR';
  let message = response.statusText || 'Unknown error';
  let detail: unknown = undefined;

  try {
    const errJson = (await response.json()) as Partial<ApiErrorPayload> & {
      detail?: unknown;
    };
    if (errJson && typeof errJson === 'object') {
      const nestedDetail =
        errJson.detail && typeof errJson.detail === 'object'
          ? (errJson.detail as Partial<ApiErrorPayload>)
          : undefined;

      if (typeof errJson.code === 'string' && errJson.code.trim() !== '') {
        code = errJson.code;
      } else if (typeof nestedDetail?.code === 'string' && nestedDetail.code.trim() !== '') {
        code = nestedDetail.code;
      }

      if (typeof errJson.message === 'string' && errJson.message.trim() !== '') {
        message = errJson.message;
      } else if (typeof nestedDetail?.message === 'string' && nestedDetail.message.trim() !== '') {
        message = nestedDetail.message;
      } else {
        message = JSON.stringify(errJson);
      }

      detail = errJson.detail;
    }
  } catch {
    // Non-JSON error body; keep statusText fallback.
  }

  return new ApiError(response.status, code, message, detail);
}

async function performSingleFlightRefresh(): Promise<StoredAuthSession> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async () => {
    const currentSession = authStorage.getSession();
    if (!currentSession?.refresh_token) {
      const missingErr = new ApiError(401, 'UNAUTHORIZED', 'No refresh token available');
      authStorage.clearSession();
      notifyAuthExpired(missingErr);
      throw missingErr;
    }

    const refreshUrl = `${BASE_URL.replace(/\/$/, '')}/auth/refresh`;
    const refreshResponse = await fetch(refreshUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: currentSession.refresh_token }),
    });

    if (!refreshResponse.ok) {
      const refreshError = await buildApiError(refreshResponse);
      if (refreshResponse.status === 401 || refreshResponse.status === 403) {
        authStorage.clearSession();
        notifyAuthExpired(refreshError);
      }
      throw refreshError;
    }

    const tokens = (await refreshResponse.json()) as AuthTokenResponse;
    if (!authStorage.getSession()) {
      const revokedErr = new ApiError(401, 'UNAUTHORIZED', 'Session was cleared during refresh');
      notifyAuthExpired(revokedErr);
      throw revokedErr;
    }
    const updatedSession = authStorage.saveTokenResponse(tokens, currentSession.remember_me);
    notifyAuthRefreshed(updatedSession);
    return updatedSession;
  })();

  try {
    return await inFlightRefresh;
  } finally {
    inFlightRefresh = null;
  }
}

function normalizeHeaders(input?: HeadersInit): Record<string, string> {
  const result: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (!input) return result;
  if (input instanceof Headers) {
    input.forEach((value, key) => {
      result[key] = value;
    });
  } else if (Array.isArray(input)) {
    for (const [key, value] of input) {
      result[key] = value;
    }
  } else {
    Object.assign(result, input);
  }
  return result;
}

function hasHeader(headers: Record<string, string>, target: string): boolean {
  const lower = target.toLowerCase();
  return Object.keys(headers).some((k) => k.toLowerCase() === lower);
}

async function executeRequest<T>(
  endpoint: string,
  options: RequestInit | undefined,
  hasRetried: boolean
): Promise<T> {
  const url = `${BASE_URL.replace(/\/$/, '')}/${endpoint.replace(/^\//, '')}`;
  const publicAuth = isPublicAuthEndpoint(endpoint);
  const authLifecycle = isAuthLifecycleEndpoint(endpoint);

  const headers = normalizeHeaders(options?.headers);

  let sentAccessToken: string | null = null;
  if (!publicAuth && !hasHeader(headers, 'Authorization')) {
    sentAccessToken = authStorage.getAccessToken();
    if (sentAccessToken) {
      headers.Authorization = `Bearer ${sentAccessToken}`;
    }
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (response.status === 401 && !authLifecycle) {
    if (normalizeEndpointPath(endpoint) === 'auth/change-password') {
      const errorCode = await extractErrorCodeFromClone(response);
      if (errorCode === 'INVALID_CREDENTIALS') {
        throw await buildApiError(response);
      }
    }

    if (!hasRetried) {
      const latestAccessToken = authStorage.getAccessToken();
      if (latestAccessToken && sentAccessToken && latestAccessToken !== sentAccessToken) {
        const retryHeaders = normalizeHeaders(options?.headers);
        retryHeaders.Authorization = `Bearer ${latestAccessToken}`;
        return executeRequest<T>(endpoint, { ...options, headers: retryHeaders }, true);
      }

      const refreshedSession = await performSingleFlightRefresh();
      const retryHeaders = normalizeHeaders(options?.headers);
      retryHeaders.Authorization = `Bearer ${refreshedSession.access_token}`;
      return executeRequest<T>(endpoint, { ...options, headers: retryHeaders }, true);
    }

    const retryError = await buildApiError(response);
    authStorage.clearSession();
    notifyAuthExpired(retryError);
    throw retryError;
  }

  if (!response.ok) {
    const apiError = await buildApiError(response);
    if (!authLifecycle && response.status === 403 && apiError.code === 'USER_INACTIVE') {
      authStorage.clearSession();
      notifyAuthExpired(apiError);
    }
    throw apiError;
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json();
}

export async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  return executeRequest<T>(endpoint, options, false);
}
