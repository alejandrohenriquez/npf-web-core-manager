import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authService } from '../authService';
import { authStorage } from '../authStorage';
import { usersService } from '../usersService';
import { AuthTokenResponse, UserProfileResponse, UserSessionResponse } from '../../types';

function makeTokens(): AuthTokenResponse {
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
      primary_role: 'Arquitecta',
      timezone: 'America/Santiago',
      is_active: true,
      is_system_admin: true,
    },
  };
}

function makeProfile(): UserProfileResponse {
  return {
    id: 'user-1',
    username: 'atorres',
    email: 'atorres@example.com',
    full_name: 'Andrea Torres',
    primary_role: 'Arquitecta',
    timezone: 'America/Santiago',
    is_active: true,
    is_system_admin: true,
    notify_blocking_questions: true,
    confirm_on_design_approval: false,
    project_memberships: [
      {
        project_id: 'proj-1',
        project_key: 'NPF',
        project_name: 'NP Factory',
        project_status: 'ACTIVE',
        role: 'OWNER',
      },
    ],
    created_at: '2026-01-01T10:00:00Z',
    updated_at: '2026-01-02T10:00:00Z',
  };
}

describe('usersService and authService.changePassword', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    authStorage.saveTokenResponse(makeTokens(), true);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('calls GET /api/v1/users/me with bearer token', async () => {
    const profile = makeProfile();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(profile), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await usersService.getMyProfile();

    expect(result).toEqual(profile);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/v1\/users\/me$/);
    const headers = new Headers(fetchMock.mock.calls[0][1]?.headers);
    expect(headers.get('Authorization')).toBe('Bearer access-abc');
  });

  it('calls PATCH /api/v1/users/me with update payload', async () => {
    const updated = { ...makeProfile(), full_name: 'Andrea T. Gómez', confirm_on_design_approval: true };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(updated), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const payload = {
      full_name: 'Andrea T. Gómez',
      email: 'atorres@example.com',
      primary_role: 'Arquitecta',
      timezone: 'America/Santiago',
      notify_blocking_questions: true,
      confirm_on_design_approval: true,
    };
    const result = await usersService.updateMyProfile(payload);

    expect(result).toEqual(updated);
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PATCH');
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/v1\/users\/me$/);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual(payload);
  });

  it('calls GET /api/v1/users/me/sessions and DELETE /api/v1/users/me/sessions/{id}', async () => {
    const sessions: UserSessionResponse[] = [
      {
        id: 'sess-current',
        user_id: 'user-1',
        remember_me: true,
        is_current: true,
        expires_at: '2026-12-21T12:00:00Z',
        refresh_expires_at: '2026-12-28T12:00:00Z',
        revoked_at: null,
        created_at: '2026-12-20T10:00:00Z',
        updated_at: '2026-12-20T10:00:00Z',
      },
    ];
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(sessions), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    globalThis.fetch = fetchMock as typeof fetch;

    const fetched = await usersService.getMySessions();
    expect(fetched).toEqual(sessions);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/v1\/users\/me\/sessions$/);

    await usersService.revokeMySession('sess/with space');
    expect(fetchMock.mock.calls[1][1]?.method).toBe('DELETE');
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/api\/v1\/users\/me\/sessions\/sess%2Fwith%20space$/);
  });

  it('calls POST /api/v1/auth/change-password with current and new password', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ status: 'password_updated' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const res = await authService.changePassword({
      current_password: 'old-password-123',
      new_password: 'new-password-456',
    });

    expect(res).toEqual({ status: 'password_updated' });
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST');
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/v1\/auth\/change-password$/);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      current_password: 'old-password-123',
      new_password: 'new-password-456',
    });
    const headers = new Headers(fetchMock.mock.calls[0][1]?.headers);
    expect(headers.get('Authorization')).toBe('Bearer access-abc');
  });

  it('calls GET /api/v1/users with pagination and filter query parameters', async () => {
    const page = {
      items: [makeProfile()],
      total: 1,
      limit: 20,
      offset: 0,
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(page), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await usersService.listUsers({
      limit: 20,
      offset: 0,
      q: 'atorres',
      is_active: true,
    });

    expect(result).toEqual(page);
    const calledUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(calledUrl.pathname).toMatch(/\/api\/v1\/users$/);
    expect(calledUrl.searchParams.get('limit')).toBe('20');
    expect(calledUrl.searchParams.get('offset')).toBe('0');
    expect(calledUrl.searchParams.get('q')).toBe('atorres');
    expect(calledUrl.searchParams.get('is_active')).toBe('true');
  });

  it('calls GET/POST/PATCH /api/v1/users and POST reset-password', async () => {
    const user = makeProfile();
    const resetResponse = {
      status: 'password_reset',
      user_id: user.id,
      revoked_sessions_count: 2,
      must_change_password: true,
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(user), { status: 200, headers: { 'Content-Type': 'application/json' } })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(user), { status: 201, headers: { 'Content-Type': 'application/json' } })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ...user, is_active: false }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(resetResponse), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
    globalThis.fetch = fetchMock as typeof fetch;

    const fetched = await usersService.getUser('user/1');
    expect(fetched).toEqual(user);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/v1\/users\/user%2F1$/);

    const createPayload = {
      username: 'snavarro',
      email: 'snavarro@example.com',
      password: 'TempPassword!2026',
      full_name: 'Sofía Navarro',
      primary_role: 'DEVELOPER',
      timezone: 'America/Santiago',
      is_active: true,
      is_system_admin: false,
      must_change_password: true,
    };
    await usersService.createUser(createPayload);
    expect(fetchMock.mock.calls[1][1]?.method).toBe('POST');
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/api\/v1\/users$/);
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual(createPayload);

    await usersService.updateUser('user-1', { is_active: false });
    expect(fetchMock.mock.calls[2][1]?.method).toBe('PATCH');
    expect(String(fetchMock.mock.calls[2][0])).toMatch(/\/api\/v1\/users\/user-1$/);
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({ is_active: false });

    const resetResult = await usersService.resetUserPassword('user-1', {
      new_password: 'NewTempPassword!2026',
      must_change_password: true,
    });
    expect(resetResult).toEqual(resetResponse);
    expect(fetchMock.mock.calls[3][1]?.method).toBe('POST');
    expect(String(fetchMock.mock.calls[3][0])).toMatch(/\/api\/v1\/users\/user-1\/reset-password$/);
    expect(JSON.parse(String(fetchMock.mock.calls[3][1]?.body))).toEqual({
      new_password: 'NewTempPassword!2026',
      must_change_password: true,
    });
  });
});
