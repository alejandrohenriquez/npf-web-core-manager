import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRealtimeRefetchInterval } from '../modules/realtime/RealtimeEventsContext';
import { projectsService } from '../services/projectsService';
import { GitHubSyncRequest, ListRepositoriesParams, RepositoryUpdatePayload } from '../types';

function hasActiveFilter(params?: ListRepositoriesParams): boolean {
  if (!params) return false;
  const trimmedQ = params.q?.trim() ?? '';
  const hasStatus = Boolean(params.github_status && params.github_status !== 'ALL');
  return trimmedQ.length > 0 || hasStatus;
}

function invalidateAfterGitHubSync(
  queryClient: ReturnType<typeof useQueryClient>,
  projectKey: string,
) {
  const keys: ReadonlyArray<readonly string[]> = [
    ['repositories', projectKey],
    ['repositories_summary', projectKey],
    ['repository_detail', projectKey],
    ['repository_graph', projectKey],
    ['project', projectKey],
    ['notifications', projectKey],
  ];
  for (const queryKey of keys) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

export function useRepositoriesMapQuery(
  projectKey?: string,
  params?: ListRepositoriesParams,
) {
  const refetchInterval = useRealtimeRefetchInterval(8000);
  const normalizedQ = params?.q?.trim() ?? '';
  const normalizedStatus = params?.github_status ?? 'ALL';
  const queryKey = hasActiveFilter({ q: normalizedQ, github_status: normalizedStatus })
    ? (['repositories', projectKey, { q: normalizedQ, github_status: normalizedStatus }] as const)
    : (['repositories', projectKey] as const);

  return useQuery({
    queryKey,
    queryFn: () =>
      projectsService.getRepositories(projectKey!, {
        q: normalizedQ || undefined,
        github_status: normalizedStatus,
      }),
    enabled: Boolean(projectKey),
    refetchInterval,
  });
}

export function useRepositoriesSummaryQuery(projectKey?: string) {
  const refetchInterval = useRealtimeRefetchInterval(8000);
  return useQuery({
    queryKey: ['repositories_summary', projectKey],
    queryFn: () => projectsService.getRepositoryMapSummary(projectKey!),
    enabled: Boolean(projectKey),
    refetchInterval,
  });
}

export function useRepositoryDetailQuery(projectKey?: string, repoRef?: string) {
  const refetchInterval = useRealtimeRefetchInterval(8000);
  return useQuery({
    queryKey: ['repository_detail', projectKey, repoRef],
    queryFn: () => projectsService.getRepositoryDetail(projectKey!, repoRef!),
    enabled: Boolean(projectKey && repoRef),
    refetchInterval,
  });
}

export function useSyncProjectGitHubMutation(projectKey: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: GitHubSyncRequest = { include_packages: true }) =>
      projectsService.syncProjectGitHub(projectKey, payload),
    onSettled: () => {
      invalidateAfterGitHubSync(queryClient, projectKey);
    },
  });
}

export function useSyncRepositoryGitHubMutation(projectKey: string, repoRef: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: GitHubSyncRequest = { include_packages: true }) =>
      projectsService.syncRepositoryGitHub(projectKey, repoRef, payload),
    onSettled: () => {
      invalidateAfterGitHubSync(queryClient, projectKey);
    },
  });
}

export function useUpdateRepositoryMutation(projectKey: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      repoRef,
      payload,
    }: {
      repoRef: string;
      payload: RepositoryUpdatePayload;
    }) => projectsService.updateRepository(projectKey, repoRef, payload),
    onSuccess: () => {
      const keys: ReadonlyArray<readonly string[]> = [
        ['repositories', projectKey],
        ['repository_detail', projectKey],
        ['project', projectKey],
        ['projects'],
      ];
      for (const queryKey of keys) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}
