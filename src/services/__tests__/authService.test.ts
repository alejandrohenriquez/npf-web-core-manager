import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authService } from '../authService';
import { authStorage } from '../authStorage';
import { AuthTokenResponse } from '../../types';

function makeAuthResponse(): AuthTokenResponse {
  return {
    access_token: 'access-abc',
    refresh_token: 'refresh-xyz',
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

describe('authService', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('sends identifier, password, and remember_me to POST /api/v1/auth/login', async () => {
    const tokenPayload = makeAuthResponse();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(tokenPayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await authService.login({
      identifier: 'atorres',
      password: 'super-secret-password',
      remember_me: true,
    });

    expect(result).toEqual(tokenPayload);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/v1\/auth\/login$/);
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({
      identifier: 'atorres',
      password: 'super-secret-password',
      remember_me: true,
    });
  });

  it('sends refresh_token to POST /api/v1/auth/refresh', async () => {
    const rotated = makeAuthResponse();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(rotated), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await authService.refresh('refresh-xyz');

    expect(result).toEqual(rotated);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/v1\/auth\/refresh$/);
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ refresh_token: 'refresh-xyz' });
  });

  it('calls POST /api/v1/auth/logout with bearer token and clears local storage on 204', async () => {
    authStorage.saveTokenResponse(makeAuthResponse(), true);
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    globalThis.fetch = fetchMock as typeof fetch;

    await authService.logout();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/v1\/auth\/logout$/);
    expect(init?.method).toBe('POST');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer access-abc');
    expect(JSON.parse(String(init?.body))).toEqual({ refresh_token: 'refresh-xyz' });
    expect(authStorage.getSession()).toBeNull();
  });

  it('clears stored session even when logout returns 401 or fails due to network error', async () => {
    authStorage.saveTokenResponse(makeAuthResponse(), false);
    const fetch401 = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: 'UNAUTHORIZED', message: 'Expired' }), { status: 401 })
    );
    globalThis.fetch = fetch401 as typeof fetch;

    await expect(authService.logout()).resolves.toBeUndefined();
    expect(authStorage.getSession()).toBeNull();

    authStorage.saveTokenResponse(makeAuthResponse(), true);
    const fetchNetworkErr = vi.fn().mockRejectedValue(new TypeError('Network failure'));
    globalThis.fetch = fetchNetworkErr as typeof fetch;

    await expect(authService.logout()).resolves.toBeUndefined();
    expect(authStorage.getSession()).toBeNull();
  });
});
