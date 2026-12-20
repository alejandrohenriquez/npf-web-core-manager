import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authService } from '../services/authService';
import { usersService } from '../services/usersService';
import { ChangePasswordRequest, UserProfileUpdateRequest } from '../types';

export const USER_PROFILE_QUERY_KEY = ['users', 'me'] as const;
export const USER_SESSIONS_QUERY_KEY = ['users', 'me', 'sessions'] as const;

export function useUserProfileQuery() {
  return useQuery({
    queryKey: USER_PROFILE_QUERY_KEY,
    queryFn: () => usersService.getMyProfile(),
  });
}

export function useUserSessionsQuery() {
  return useQuery({
    queryKey: USER_SESSIONS_QUERY_KEY,
    queryFn: () => usersService.getMySessions(),
  });
}

export function useUpdateUserProfileMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UserProfileUpdateRequest) => usersService.updateMyProfile(payload),
    onSuccess: (updatedProfile) => {
      queryClient.setQueryData(USER_PROFILE_QUERY_KEY, updatedProfile);
      queryClient.invalidateQueries({ queryKey: USER_PROFILE_QUERY_KEY });
    },
  });
}

export function useRevokeUserSessionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => usersService.revokeMySession(sessionId),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: USER_SESSIONS_QUERY_KEY });
    },
  });
}

export function useChangePasswordMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ChangePasswordRequest) => authService.changePassword(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: USER_SESSIONS_QUERY_KEY });
    },
  });
}
