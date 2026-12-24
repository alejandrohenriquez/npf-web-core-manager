import { request } from './apiClient';
import {
  ListNotificationsParams,
  NotificationCategory,
  NotificationItem,
  NotificationReadAllResponse,
  NotificationsListResponse,
} from '../types';

function buildNotificationsQueryString(params?: ListNotificationsParams): string {
  if (!params) return '';
  const search = new URLSearchParams();
  if (params.category) {
    search.set('category', params.category);
  }
  if (typeof params.unread_only === 'boolean') {
    search.set('unread_only', String(params.unread_only));
  }
  if (params.q && params.q.trim() !== '') {
    search.set('q', params.q.trim());
  }
  if (typeof params.limit === 'number') {
    search.set('limit', String(params.limit));
  }
  if (typeof params.offset === 'number') {
    search.set('offset', String(params.offset));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const notificationsService = {
  getProjectNotifications: async (
    projectRef: string,
    params?: ListNotificationsParams,
  ): Promise<NotificationsListResponse> => {
    const encodedRef = encodeURIComponent(projectRef);
    const qs = buildNotificationsQueryString(params);
    return request<NotificationsListResponse>(`projects/${encodedRef}/notifications${qs}`);
  },

  markNotificationRead: async (notificationId: string): Promise<NotificationItem> => {
    const encodedId = encodeURIComponent(notificationId);
    return request<NotificationItem>(`notifications/${encodedId}/read`, {
      method: 'PATCH',
    });
  },

  markAllNotificationsRead: async (
    projectRef: string,
    category?: NotificationCategory | null,
  ): Promise<NotificationReadAllResponse> => {
    const encodedRef = encodeURIComponent(projectRef);
    const payload = category ? { category } : {};
    return request<NotificationReadAllResponse>(`projects/${encodedRef}/notifications/read-all`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
