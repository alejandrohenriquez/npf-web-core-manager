import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../services/apiClient';
import { usersService } from '../services/usersService';
import {
  AdminResetPasswordRequest,
  AdminUserCreateRequest,
  AdminUserUpdateRequest,
  ListUsersParams,
} from '../types';

export const ADMIN_USERS_QUERY_KEY = ['admin', 'users'] as const;

function shouldRetryAdminQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
    return false;
  }
  return failureCount < 1;
}

export function useAdminUsersQuery(params: ListUsersParams, enabled: boolean) {
  return useQuery({
    queryKey: [...ADMIN_USERS_QUERY_KEY, params],
    queryFn: () => usersService.listUsers(params),
    enabled,
    retry: shouldRetryAdminQuery,
  });
}

export function useAdminActiveUsersCountQuery(enabled: boolean) {
  return useQuery({
    queryKey: [...ADMIN_USERS_QUERY_KEY, 'active-count'],
    queryFn: () => usersService.listUsers({ is_active: true, limit: 1, offset: 0 }),
    enabled,
    retry: shouldRetryAdminQuery,
    select: (data) => data.total,
  });
}

export function useCreateLocalUserMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AdminUserCreateRequest) => usersService.createUser(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_USERS_QUERY_KEY });
    },
  });
}

export function useUpdateLocalUserMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, payload }: { userId: string; payload: AdminUserUpdateRequest }) =>
      usersService.updateUser(userId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_USERS_QUERY_KEY });
    },
  });
}

export function useResetUserPasswordMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, payload }: { userId: string; payload: AdminResetPasswordRequest }) =>
      usersService.resetUserPassword(userId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_USERS_QUERY_KEY });
    },
  });
}
