import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, request, setAuthExpiredHandler, setAuthRefreshedHandler } from '../apiClient';
import { authStorage } from '../authStorage';
import { AuthTokenResponse } from '../../types';

function makeTokens(access = 'access-1', refresh = 'refresh-1'): AuthTokenResponse {
  return {
    access_token: access,
    refresh_token: refresh,
    token_type: 'bearer',
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    refresh_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    user: {
      id: 'user-1',
      username: 'atorres',
      email: 'atorres@example.com',
      full_name: 'Andrea Torres',
      primary_role: 'ADMIN',
      timezone: 'America/Santiago',
      is_active: true,
      is_system_admin: true,
    },
  };
}

describe('apiClient', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    setAuthExpiredHandler(null);
    setAuthRefreshedHandler(null);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setAuthExpiredHandler(null);
    setAuthRefreshedHandler(null);
    vi.restoreAllMocks();
  });

  it('injects Authorization Bearer header on protected endpoints and skips auth/login', async () => {
    authStorage.saveTokenResponse(makeTokens('access-active', 'refresh-active'), false);
    const fetchMock = vi.fn().mockImplementation(async () => {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    await request('projects');
    await request('auth/login', { method: 'POST', body: '{}' });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstHeaders = new Headers(fetchMock.mock.calls[0][1]?.headers);
    const secondHeaders = new Headers(fetchMock.mock.calls[1][1]?.headers);
    expect(firstHeaders.get('Authorization')).toBe('Bearer access-active');
    expect(secondHeaders.get('Authorization')).toBeNull();
  });

  it('parses ErrorResponse payload into ApiError with status, code, message, and detail', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid username/email or password',
          detail: { field: 'password' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    );
    globalThis.fetch = fetchMock as typeof fetch;

    let caught: unknown;
    try {
      await request('auth/login', { method: 'POST', body: '{}' });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ApiError);
    const apiErr = caught as ApiError;
    expect(apiErr.status).toBe(401);
    expect(apiErr.code).toBe('INVALID_CREDENTIALS');
    expect(apiErr.message).toBe('API Error [401]: Invalid username/email or password');
    expect(apiErr.detail).toEqual({ field: 'password' });
  });

  it('coalesces concurrent 401 responses into a single refresh call and retries each request once', async () => {
    authStorage.saveTokenResponse(makeTokens('access-old', 'refresh-old'), true);
    const refreshedSpy = vi.fn();
    setAuthRefreshedHandler(refreshedSpy);

    let refreshCount = 0;
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const authHeader = new Headers(init?.headers).get('Authorization');

      if (url.endsWith('/auth/refresh')) {
        refreshCount += 1;
        // Slight delay to guarantee both 401 requests wait on the same in-flight promise
        await new Promise((resolve) => setTimeout(resolve, 15));
        return new Response(JSON.stringify(makeTokens('access-new', 'refresh-new')), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (authHeader === 'Bearer access-old') {
        return new Response(
          JSON.stringify({ code: 'UNAUTHORIZED', message: 'Access token expired' }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (authHeader === 'Bearer access-new') {
        const resource = url.split('/api/v1/')[1];
        return new Response(JSON.stringify({ resource }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ code: 'UNAUTHORIZED', message: 'Missing auth' }), { status: 401 });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const [resA, resB] = await Promise.all([
      request<{ resource: string }>('projects'),
      request<{ resource: string }>('questions'),
    ]);

    expect(resA).toEqual({ resource: 'projects' });
    expect(resB).toEqual({ resource: 'questions' });
    expect(refreshCount).toBe(1);
    expect(refreshedSpy).toHaveBeenCalledTimes(1);
    expect(refreshedSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        access_token: 'access-new',
        refresh_token: 'refresh-new',
        remember_me: true,
      })
    );
    expect(authStorage.getAccessToken()).toBe('access-new');
    expect(authStorage.getRefreshToken()).toBe('refresh-new');
    expect(authStorage.getSession()?.remember_me).toBe(true);
    expect(window.localStorage.getItem('npf.auth.session')).not.toBeNull();
  });

  it('clears session and invokes authExpiredHandler when refresh returns 401 INVALID_REFRESH_TOKEN', async () => {
    authStorage.saveTokenResponse(makeTokens('access-old', 'refresh-revoked'), false);
    const expiredSpy = vi.fn();
    const refreshedSpy = vi.fn();
    setAuthExpiredHandler(expiredSpy);
    setAuthRefreshedHandler(refreshedSpy);

    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        return new Response(
          JSON.stringify({ code: 'INVALID_REFRESH_TOKEN', message: 'Refresh token has expired or been revoked' }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ code: 'UNAUTHORIZED', message: 'Access token expired' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    });
    globalThis.fetch = fetchMock as typeof fetch;

    await expect(request('projects')).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_REFRESH_TOKEN',
    });

    expect(authStorage.getSession()).toBeNull();
    expect(expiredSpy).toHaveBeenCalledTimes(1);
    expect(refreshedSpy).not.toHaveBeenCalled();
  });

  it('clears session and invokes authExpiredHandler when 401 occurs with no refresh_token', async () => {
    const expiredSpy = vi.fn();
    setAuthExpiredHandler(expiredSpy);

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: 'UNAUTHORIZED', message: 'Missing credentials' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await expect(request('projects')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
    });

    expect(authStorage.getSession()).toBeNull();
    expect(expiredSpy).toHaveBeenCalledTimes(1);
  });

  it('clears session and invokes authExpiredHandler when refresh returns 403 USER_INACTIVE', async () => {
    authStorage.saveTokenResponse(makeTokens('access-old', 'refresh-active'), false);
    const expiredSpy = vi.fn();
    setAuthExpiredHandler(expiredSpy);

    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        return new Response(
          JSON.stringify({ code: 'USER_INACTIVE', message: 'User account is inactive' }),
          { status: 403, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ code: 'UNAUTHORIZED', message: 'Access token expired' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    });
    globalThis.fetch = fetchMock as typeof fetch;

    await expect(request('projects')).rejects.toMatchObject({
      status: 403,
      code: 'USER_INACTIVE',
    });

    expect(authStorage.getSession()).toBeNull();
    expect(expiredSpy).toHaveBeenCalledTimes(1);
  });

  it('propagates 401 INVALID_CREDENTIALS on auth/change-password without refreshing or clearing session', async () => {
    authStorage.saveTokenResponse(makeTokens('access-valid', 'refresh-valid'), true);
    const expiredSpy = vi.fn();
    const refreshedSpy = vi.fn();
    setAuthExpiredHandler(expiredSpy);
    setAuthRefreshedHandler(refreshedSpy);

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ code: 'INVALID_CREDENTIALS', message: 'Current password is incorrect' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await expect(
      request('auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password: 'wrong', new_password: 'new-strong-password' }),
      })
    ).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
      message: 'API Error [401]: Current password is incorrect',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(authStorage.getAccessToken()).toBe('access-valid');
    expect(authStorage.getRefreshToken()).toBe('refresh-valid');
    expect(expiredSpy).not.toHaveBeenCalled();
    expect(refreshedSpy).not.toHaveBeenCalled();
  });

  it('propagates nested detail 401 INVALID_CREDENTIALS on auth/change-password without logout', async () => {
    authStorage.saveTokenResponse(makeTokens('access-valid', 'refresh-valid'), false);
    const expiredSpy = vi.fn();
    setAuthExpiredHandler(expiredSpy);

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ detail: { code: 'INVALID_CREDENTIALS', message: 'Current password mismatch' } }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await expect(
      request('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password: 'wrong', new_password: 'new-strong-password' }),
      })
    ).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(authStorage.getSession()).not.toBeNull();
    expect(expiredSpy).not.toHaveBeenCalled();
  });

  it('refreshes and retries once when auth/change-password returns 401 UNAUTHORIZED', async () => {
    authStorage.saveTokenResponse(makeTokens('access-old', 'refresh-old'), true);
    const expiredSpy = vi.fn();
    const refreshedSpy = vi.fn();
    setAuthExpiredHandler(expiredSpy);
    setAuthRefreshedHandler(refreshedSpy);

    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const authHeader = new Headers(init?.headers).get('Authorization');

      if (url.endsWith('/auth/refresh')) {
        return new Response(JSON.stringify(makeTokens('access-new', 'refresh-new')), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (authHeader === 'Bearer access-old') {
        return new Response(
          JSON.stringify({ code: 'UNAUTHORIZED', message: 'Access token expired' }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ status: 'password_updated' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await request<{ status: string }>('auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ current_password: 'current-password-1', new_password: 'new-strong-password' }),
    });

    expect(result).toEqual({ status: 'password_updated' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(refreshedSpy).toHaveBeenCalledTimes(1);
    expect(expiredSpy).not.toHaveBeenCalled();
    expect(authStorage.getAccessToken()).toBe('access-new');
  });

  it('does not log out if auth/change-password refreshes on UNAUTHORIZED and retry returns INVALID_CREDENTIALS', async () => {
    authStorage.saveTokenResponse(makeTokens('access-old', 'refresh-old'), true);
    const expiredSpy = vi.fn();
    setAuthExpiredHandler(expiredSpy);

    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const authHeader = new Headers(init?.headers).get('Authorization');

      if (url.endsWith('/auth/refresh')) {
        return new Response(JSON.stringify(makeTokens('access-new', 'refresh-new')), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (authHeader === 'Bearer access-old') {
        return new Response(
          JSON.stringify({ code: 'UNAUTHORIZED', message: 'Access token expired' }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({ code: 'INVALID_CREDENTIALS', message: 'Current password is incorrect' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    });
    globalThis.fetch = fetchMock as typeof fetch;

    await expect(
      request('auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password: 'wrong', new_password: 'new-strong-password' }),
      })
    ).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
    });

    expect(authStorage.getAccessToken()).toBe('access-new');
    expect(expiredSpy).not.toHaveBeenCalled();
  });
});
