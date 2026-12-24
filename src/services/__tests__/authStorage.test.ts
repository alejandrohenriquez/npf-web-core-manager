import { beforeEach, describe, expect, it } from 'vitest';
import { AUTH_STORAGE_KEY, authStorage } from '../authStorage';
import { AuthTokenResponse, StoredAuthSession } from '../../types';

function buildTokenResponse(overrides?: Partial<AuthTokenResponse>): AuthTokenResponse {
  const futureAccess = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const futureRefresh = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  return {
    access_token: 'access-123',
    refresh_token: 'refresh-456',
    token_type: 'bearer',
    expires_at: futureAccess,
    refresh_expires_at: futureRefresh,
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
    ...overrides,
  };
}

describe('authStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('persists session in localStorage and clears sessionStorage when remember_me is true', () => {
    const staleSession: StoredAuthSession = {
      ...buildTokenResponse({ access_token: 'old-session' }),
      remember_me: false,
    };
    window.sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(staleSession));

    const saved = authStorage.saveTokenResponse(buildTokenResponse(), true);

    expect(saved.remember_me).toBe(true);
    expect(window.localStorage.getItem(AUTH_STORAGE_KEY)).not.toBeNull();
    expect(window.sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
    expect(authStorage.getSession()).toEqual(saved);
  });

  it('persists session in sessionStorage and clears localStorage when remember_me is false', () => {
    const staleLocal: StoredAuthSession = {
      ...buildTokenResponse({ access_token: 'old-local' }),
      remember_me: true,
    };
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(staleLocal));

    const saved = authStorage.saveTokenResponse(buildTokenResponse(), false);

    expect(saved.remember_me).toBe(false);
    expect(window.sessionStorage.getItem(AUTH_STORAGE_KEY)).not.toBeNull();
    expect(window.localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
    expect(authStorage.getSession()).toEqual(saved);
  });

  it('prioritizes sessionStorage over localStorage when reading', () => {
    const sessionToken: StoredAuthSession = {
      ...buildTokenResponse({ access_token: 'tab-token' }),
      remember_me: false,
    };
    const localToken: StoredAuthSession = {
      ...buildTokenResponse({ access_token: 'persistent-token' }),
      remember_me: true,
    };
    window.sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(sessionToken));
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(localToken));

    expect(authStorage.getAccessToken()).toBe('tab-token');
  });

  it('discards corrupted JSON entries and falls back cleanly', () => {
    window.sessionStorage.setItem(AUTH_STORAGE_KEY, '{not-valid-json');
    const localToken: StoredAuthSession = {
      ...buildTokenResponse({ access_token: 'valid-local' }),
      remember_me: true,
    };
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(localToken));

    const loaded = authStorage.getSession();

    expect(loaded).toEqual(localToken);
    expect(window.sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });

  it('discards sessions whose refresh_expires_at is expired', () => {
    const expiredSession: StoredAuthSession = {
      ...buildTokenResponse({
        refresh_expires_at: new Date(Date.now() - 60_000).toISOString(),
      }),
      remember_me: true,
    };
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(expiredSession));

    expect(authStorage.getSession()).toBeNull();
    expect(window.localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });

  it('clearSession removes entries from both storages', () => {
    window.sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ ...buildTokenResponse(), remember_me: false }));
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ ...buildTokenResponse(), remember_me: true }));

    authStorage.clearSession();

    expect(window.sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
    expect(authStorage.getAccessToken()).toBeNull();
    expect(authStorage.getRefreshToken()).toBeNull();
  });

  it('updateUser updates user fields in localStorage when remember_me is true without altering tokens', () => {
    const saved = authStorage.saveTokenResponse(buildTokenResponse(), true);

    const updated = authStorage.updateUser({
      full_name: 'Andrea Modificada',
      email: 'nueva@example.com',
      notify_blocking_questions: false,
      confirm_on_design_approval: true,
    });

    expect(updated).not.toBeNull();
    expect(updated?.remember_me).toBe(true);
    expect(updated?.access_token).toBe(saved.access_token);
    expect(updated?.refresh_token).toBe(saved.refresh_token);
    expect(updated?.expires_at).toBe(saved.expires_at);
    expect(updated?.refresh_expires_at).toBe(saved.refresh_expires_at);
    expect(updated?.user.full_name).toBe('Andrea Modificada');
    expect(updated?.user.email).toBe('nueva@example.com');
    expect(updated?.user.notify_blocking_questions).toBe(false);
    expect(updated?.user.confirm_on_design_approval).toBe(true);
    expect(window.localStorage.getItem(AUTH_STORAGE_KEY)).not.toBeNull();
    expect(window.sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });

  it('updateUser preserves sessionStorage tier when remember_me is false and strips extra profile fields', () => {
    const saved = authStorage.saveTokenResponse(buildTokenResponse(), false);

    const payloadWithExtras = {
      full_name: 'Andrea Session',
      project_memberships: [{ project_key: 'NPF' }],
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-02T00:00:00Z',
    };

    const updated = authStorage.updateUser(payloadWithExtras as Partial<AuthTokenResponse['user']>);

    expect(updated?.remember_me).toBe(false);
    expect(updated?.access_token).toBe(saved.access_token);
    expect(updated?.user.full_name).toBe('Andrea Session');
    expect(window.sessionStorage.getItem(AUTH_STORAGE_KEY)).not.toBeNull();
    expect(window.localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();

    const rawStored = JSON.parse(window.sessionStorage.getItem(AUTH_STORAGE_KEY)!) as Record<string, unknown>;
    const storedUser = rawStored.user as Record<string, unknown>;
    expect(storedUser).not.toHaveProperty('project_memberships');
    expect(storedUser).not.toHaveProperty('created_at');
    expect(storedUser).not.toHaveProperty('updated_at');
  });

  it('updateUser returns null when no active session exists', () => {
    expect(authStorage.updateUser({ full_name: 'No Session' })).toBeNull();
    expect(window.localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
    expect(window.sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });

  it('preserves must_change_password across saveTokenResponse, getSession, and updateUser', () => {
    const tokens = buildTokenResponse();
    tokens.user.must_change_password = true;

    const saved = authStorage.saveTokenResponse(tokens, true);
    expect(saved.user.must_change_password).toBe(true);
    expect(authStorage.getSession()?.user.must_change_password).toBe(true);

    // Updating another field keeps must_change_password=true
    const afterName = authStorage.updateUser({ full_name: 'Andrea Cambio Pendiente' });
    expect(afterName?.user.must_change_password).toBe(true);

    // Clearing must_change_password persists false
    const cleared = authStorage.updateUser({ must_change_password: false });
    expect(cleared?.user.must_change_password).toBe(false);
    expect(authStorage.getSession()?.user.must_change_password).toBe(false);
  });

  it('loads legacy sessions without must_change_password cleanly', () => {
    const saved = authStorage.saveTokenResponse(buildTokenResponse(), false);
    expect(saved.user.must_change_password).toBeUndefined();
    const updated = authStorage.updateUser({ full_name: 'Legacy User' });
    expect(updated?.user.must_change_password).toBeUndefined();
  });
});
