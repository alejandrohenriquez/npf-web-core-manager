import { request } from './apiClient';
import {
  AdminResetPasswordRequest,
  AdminResetPasswordResponse,
  AdminUserCreateRequest,
  AdminUserUpdateRequest,
  ListUsersParams,
  PaginatedResponse,
  UserProfileResponse,
  UserProfileUpdateRequest,
  UserResponse,
  UserSessionResponse,
} from '../types';

function buildUsersQueryString(params?: ListUsersParams): string {
  if (!params) return '';
  const search = new URLSearchParams();
  if (typeof params.limit === 'number') {
    search.set('limit', String(params.limit));
  }
  if (typeof params.offset === 'number') {
    search.set('offset', String(params.offset));
  }
  if (params.q && params.q.trim() !== '') {
    search.set('q', params.q.trim());
  }
  if (typeof params.is_active === 'boolean') {
    search.set('is_active', String(params.is_active));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const usersService = {
  async getMyProfile(): Promise<UserProfileResponse> {
    return request<UserProfileResponse>('users/me');
  },

  async updateMyProfile(payload: UserProfileUpdateRequest): Promise<UserProfileResponse> {
    return request<UserProfileResponse>('users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async getMySessions(): Promise<UserSessionResponse[]> {
    return request<UserSessionResponse[]>('users/me/sessions');
  },

  async revokeMySession(sessionId: string): Promise<void> {
    await request<void>(`users/me/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    });
  },

  async listUsers(params?: ListUsersParams): Promise<PaginatedResponse<UserResponse>> {
    return request<PaginatedResponse<UserResponse>>(`users${buildUsersQueryString(params)}`);
  },

  async getUser(userId: string): Promise<UserResponse> {
    return request<UserResponse>(`users/${encodeURIComponent(userId)}`);
  },

  async createUser(payload: AdminUserCreateRequest): Promise<UserResponse> {
    return request<UserResponse>('users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateUser(userId: string, payload: AdminUserUpdateRequest): Promise<UserResponse> {
    return request<UserResponse>(`users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async resetUserPassword(
    userId: string,
    payload: AdminResetPasswordRequest
  ): Promise<AdminResetPasswordResponse> {
    return request<AdminResetPasswordResponse>(`users/${encodeURIComponent(userId)}/reset-password`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
