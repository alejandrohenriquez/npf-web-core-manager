import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationsService } from '../services/notificationsService';
import { useRealtimeRefetchInterval } from '../modules/realtime/RealtimeEventsContext';
import { ListNotificationsParams, NotificationCategory } from '../types';

export function useProjectNotificationsQuery(
  projectKey: string,
  params?: ListNotificationsParams,
) {
  const refetchInterval = useRealtimeRefetchInterval(4000);
  return useQuery({
    queryKey: ['notifications', projectKey, params ?? {}],
    queryFn: () => notificationsService.getProjectNotifications(projectKey, params),
    enabled: !!projectKey,
    refetchInterval,
  });
}

export function useProjectUnreadNotificationsCountQuery(projectKey?: string) {
  const refetchInterval = useRealtimeRefetchInterval(15000);
  return useQuery({
    queryKey: ['notifications', projectKey ?? '', 'unread-badge'],
    queryFn: async () => {
      const res = await notificationsService.getProjectNotifications(projectKey!, { limit: 1 });
      const rawUnread = res?.counts?.unread;
      return typeof rawUnread === 'number' && Number.isFinite(rawUnread)
        ? Math.max(0, Math.floor(rawUnread))
        : 0;
    },
    enabled: Boolean(projectKey),
    refetchInterval,
    retry: false,
  });
}

export function useMarkNotificationReadMutation(projectKey: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (notificationId: string) => notificationsService.markNotificationRead(notificationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications', projectKey] });
    },
  });
}

export function useMarkAllNotificationsReadMutation(projectKey: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (category?: NotificationCategory | null) =>
      notificationsService.markAllNotificationsRead(projectKey, category),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications', projectKey] });
    },
  });
}
