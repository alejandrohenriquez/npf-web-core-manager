import { request } from './apiClient';
import {
  UserProfileResponse,
  UserProfileUpdateRequest,
  UserSessionResponse,
} from '../types';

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
};
