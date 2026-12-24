import { AuthTokenResponse, AuthUserSummary, StoredAuthSession } from '../types';

export const AUTH_STORAGE_KEY = 'npf.auth.session';

type StorageKind = 'session' | 'local';

function getStorage(kind: StorageKind): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return kind === 'session' ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

function isValidStoredSession(value: unknown): value is StoredAuthSession {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;

  if (
    typeof candidate.access_token !== 'string' ||
    candidate.access_token.trim() === '' ||
    typeof candidate.refresh_token !== 'string' ||
    candidate.refresh_token.trim() === '' ||
    typeof candidate.token_type !== 'string' ||
    typeof candidate.expires_at !== 'string' ||
    typeof candidate.refresh_expires_at !== 'string' ||
    typeof candidate.remember_me !== 'boolean'
  ) {
    return false;
  }

  const user = candidate.user;
  if (!user || typeof user !== 'object') return false;
  const userObj = user as Record<string, unknown>;
  if (typeof userObj.id !== 'string' || typeof userObj.username !== 'string') {
    return false;
  }

  return true;
}

function isRefreshExpired(refreshExpiresAt: string): boolean {
  const parsed = Date.parse(refreshExpiresAt);
  if (Number.isNaN(parsed)) return true;
  return parsed <= Date.now();
}

function readFromStorage(kind: StorageKind): StoredAuthSession | null {
  const storage = getStorage(kind);
  if (!storage) return null;

  let raw: string | null = null;
  try {
    raw = storage.getItem(AUTH_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isValidStoredSession(parsed) || isRefreshExpired(parsed.refresh_expires_at)) {
      storage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    try {
      storage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore storage cleanup errors in restricted environments
    }
    return null;
  }
}

function pickAuthUserSummary(
  base: AuthUserSummary,
  patch: Partial<AuthUserSummary>
): AuthUserSummary {
  const merged = { ...base, ...patch };
  const summary: AuthUserSummary = {
    id: merged.id,
    username: merged.username,
    email: merged.email,
    full_name: merged.full_name,
    primary_role: merged.primary_role,
    timezone: merged.timezone,
    is_active: merged.is_active,
    is_system_admin: merged.is_system_admin,
  };
  if (typeof merged.notify_blocking_questions === 'boolean') {
    summary.notify_blocking_questions = merged.notify_blocking_questions;
  }
  if (typeof merged.confirm_on_design_approval === 'boolean') {
    summary.confirm_on_design_approval = merged.confirm_on_design_approval;
  }
  if (typeof merged.must_change_password === 'boolean') {
    summary.must_change_password = merged.must_change_password;
  }
  return summary;
}

export const authStorage = {
  getSession(): StoredAuthSession | null {
    return readFromStorage('session') ?? readFromStorage('local');
  },

  setSession(session: StoredAuthSession): void {
    const targetKind: StorageKind = session.remember_me ? 'local' : 'session';
    const otherKind: StorageKind = session.remember_me ? 'session' : 'local';

    const target = getStorage(targetKind);
    const other = getStorage(otherKind);

    try {
      other?.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore cleanup errors
    }

    try {
      target?.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Ignore persistence errors
    }
  },

  saveTokenResponse(tokens: AuthTokenResponse, rememberMe: boolean): StoredAuthSession {
    const stored: StoredAuthSession = {
      ...tokens,
      remember_me: rememberMe,
    };
    this.setSession(stored);
    return stored;
  },

  updateUser(user: Partial<AuthUserSummary>): StoredAuthSession | null {
    const current = this.getSession();
    if (!current) return null;

    const updated: StoredAuthSession = {
      ...current,
      user: pickAuthUserSummary(current.user, user),
    };
    this.setSession(updated);
    return updated;
  },

  clearSession(): void {
    try {
      getStorage('session')?.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore
    }
    try {
      getStorage('local')?.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore
    }
  },

  getAccessToken(): string | null {
    return this.getSession()?.access_token ?? null;
  },

  getRefreshToken(): string | null {
    return this.getSession()?.refresh_token ?? null;
  },
};
