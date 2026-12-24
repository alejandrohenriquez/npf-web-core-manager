import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { setAuthExpiredHandler, setAuthRefreshedHandler } from '../../services/apiClient';
import { authService } from '../../services/authService';
import { authStorage } from '../../services/authStorage';
import { AuthUserSummary, LoginRequest, StoredAuthSession } from '../../types';

export interface AuthContextValue {
  user: AuthUserSummary | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  sessionNotice: string | null;
  login: (payload: LoginRequest) => Promise<StoredAuthSession>;
  logout: () => Promise<void>;
  updateUser: (user: Partial<AuthUserSummary>) => void;
  clearSessionNotice: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

interface LocationLike {
  pathname?: unknown;
  search?: unknown;
  hash?: unknown;
}

export function resolveSafeRedirectTarget(from: unknown): string {
  let candidate = '';

  if (typeof from === 'string') {
    candidate = from;
  } else if (from && typeof from === 'object') {
    const loc = from as LocationLike;
    const pathname = typeof loc.pathname === 'string' ? loc.pathname : '';
    const search = typeof loc.search === 'string' ? loc.search : '';
    const hash = typeof loc.hash === 'string' ? loc.hash : '';
    candidate = `${pathname}${search}${hash}`;
  }

  const trimmed = candidate.trim();
  if (
    !trimmed ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.includes('://') ||
    trimmed === '/login' ||
    trimmed.startsWith('/login?') ||
    trimmed === '/change-password' ||
    trimmed.startsWith('/change-password?')
  ) {
    return '/';
  }

  return trimmed;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<StoredAuthSession | null>(() => authStorage.getSession());
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  useEffect(() => {
    setAuthRefreshedHandler((refreshedSession) => {
      setSession(refreshedSession);
    });

    setAuthExpiredHandler((reason) => {
      authStorage.clearSession();
      setSession(null);
      queryClient.clear();
      setSessionNotice(
        reason?.code === 'USER_INACTIVE'
          ? 'Tu cuenta ha sido desactivada. Contacta al administrador de CORE MANAGER.'
          : 'Tu sesión ha expirado o fue revocada. Inicia sesión nuevamente.'
      );
    });

    return () => {
      setAuthRefreshedHandler(null);
      setAuthExpiredHandler(null);
    };
  }, [queryClient]);

  const login = useCallback(async (payload: LoginRequest): Promise<StoredAuthSession> => {
    setIsLoading(true);
    try {
      const tokens = await authService.login(payload);
      const stored = authStorage.saveTokenResponse(tokens, payload.remember_me);
      setSession(stored);
      setSessionNotice(null);
      return stored;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    try {
      const activeSession = authStorage.getSession();
      await authService.logout(
        activeSession?.access_token ?? session?.access_token,
        activeSession?.refresh_token ?? session?.refresh_token
      );
    } finally {
      authStorage.clearSession();
      setSession(null);
      setSessionNotice(null);
      queryClient.clear();
      setIsLoading(false);
    }
  }, [queryClient, session?.access_token, session?.refresh_token]);

  const updateUser = useCallback((user: Partial<AuthUserSummary>): void => {
    const updated = authStorage.updateUser(user);
    if (updated) {
      setSession(updated);
    }
  }, []);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      isAuthenticated: Boolean(session?.access_token && session?.user),
      isLoading,
      sessionNotice,
      login,
      logout,
      updateUser,
      clearSessionNotice,
    }),
    [session, isLoading, sessionNotice, login, logout, updateUser, clearSessionNotice]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
