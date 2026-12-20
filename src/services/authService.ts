import { BASE_URL, request } from './apiClient';
import { authStorage } from './authStorage';
import {
  AuthTokenResponse,
  ChangePasswordRequest,
  ChangePasswordResponse,
  LoginRequest,
  LogoutRequest,
  RefreshRequest,
} from '../types';

export const authService = {
  async login(payload: LoginRequest): Promise<AuthTokenResponse> {
    return request<AuthTokenResponse>('auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async refresh(refreshToken: string): Promise<AuthTokenResponse> {
    const body: RefreshRequest = { refresh_token: refreshToken };
    return request<AuthTokenResponse>('auth/refresh', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async changePassword(payload: ChangePasswordRequest): Promise<ChangePasswordResponse> {
    return request<ChangePasswordResponse>('auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async logout(accessToken?: string | null, refreshToken?: string | null): Promise<void> {
    const stored = authStorage.getSession();
    const token = accessToken ?? stored?.access_token ?? null;
    const refresh = refreshToken ?? stored?.refresh_token ?? null;

    try {
      if (token) {
        const url = `${BASE_URL.replace(/\/$/, '')}/auth/logout`;
        const body: LogoutRequest = { refresh_token: refresh };
        await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(body),
        });
      }
    } catch {
      // Logout must always complete locally even if the network request fails.
    } finally {
      authStorage.clearSession();
    }
  },
};
