import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { changesService, DEFAULT_CHANGES_LIMIT } from '../services/changesService';
import { useRealtimeRefetchInterval } from '../modules/realtime/RealtimeEventsContext';
import { ListChangesParams } from '../types';
import { useRepositoriesSummaryQuery } from './useRepositoriesQuery';

export function normalizeChangesCatalogParams(params?: ListChangesParams): ListChangesParams {
  const normalized: ListChangesParams = {
    limit:
      typeof params?.limit === 'number' && Number.isFinite(params.limit)
        ? Math.min(200, Math.max(1, Math.floor(params.limit)))
        : DEFAULT_CHANGES_LIMIT,
    offset:
      typeof params?.offset === 'number' && Number.isFinite(params.offset)
        ? Math.max(0, Math.floor(params.offset))
        : 0,
  };

  if (typeof params?.ungrouped === 'boolean') {
    normalized.ungrouped = params.ungrouped;
  }
  if (params?.repository_name && params.repository_name.trim() !== '') {
    normalized.repository_name = params.repository_name.trim();
  }
  if (params?.origin) {
    normalized.origin = params.origin;
  }
  if (params?.phase) {
    normalized.phase = params.phase;
  }
  if (params?.q && params.q.trim() !== '') {
    normalized.q = params.q.trim();
  }

  return normalized;
}

export function useChangesCatalogQuery(projectKey: string, params?: ListChangesParams) {
  const refetchInterval = useRealtimeRefetchInterval(4000);
  const normalizedParams = normalizeChangesCatalogParams(params);

  return useQuery({
    queryKey: ['changes', projectKey, 'catalog', normalizedParams],
    queryFn: () => changesService.getChanges(projectKey, normalizedParams),
    enabled: Boolean(projectKey),
    placeholderData: keepPreviousData,
    refetchInterval,
  });
}

export function useChangesCatalogKpisQuery(projectKey: string) {
  const refetchInterval = useRealtimeRefetchInterval(4000);

  const totalQuery = useQuery({
    queryKey: ['changes', projectKey, 'kpi', 'total'],
    queryFn: () => changesService.getChanges(projectKey, { limit: 1, offset: 0 }),
    enabled: Boolean(projectKey),
    refetchInterval,
  });

  const applyingQuery = useQuery({
    queryKey: ['changes', projectKey, 'kpi', 'applying'],
    queryFn: () =>
      changesService.getChanges(projectKey, { phase: 'APPLYING', limit: 1, offset: 0 }),
    enabled: Boolean(projectKey),
    refetchInterval,
  });

  const readyQuery = useQuery({
    queryKey: ['changes', projectKey, 'kpi', 'ready'],
    queryFn: () => changesService.getChanges(projectKey, { phase: 'READY', limit: 1, offset: 0 }),
    enabled: Boolean(projectKey),
    refetchInterval,
  });

  const ungroupedQuery = useQuery({
    queryKey: ['changes', projectKey, 'kpi', 'ungrouped'],
    queryFn: () =>
      changesService.getChanges(projectKey, { ungrouped: true, limit: 1, offset: 0 }),
    enabled: Boolean(projectKey),
    refetchInterval,
  });

  const reposSummaryQuery = useRepositoriesSummaryQuery(projectKey);

  const refetchAll = async () => {
    await Promise.all([
      totalQuery.refetch(),
      applyingQuery.refetch(),
      readyQuery.refetch(),
      ungroupedQuery.refetch(),
      reposSummaryQuery.refetch(),
    ]);
  };

  const totalRepositories = reposSummaryQuery.data?.total_repositories_count ?? 0;
  const syncedRepositories = reposSummaryQuery.data?.synced_repositories_count ?? 0;
  const coveragePct =
    totalRepositories > 0 ? Math.round((syncedRepositories / totalRepositories) * 100) : null;

  return {
    total: totalQuery.data?.total ?? null,
    applying: applyingQuery.data?.total ?? null,
    ready: readyQuery.data?.total ?? null,
    ungrouped: ungroupedQuery.data?.total ?? null,
    totalRepositories,
    syncedRepositories,
    coveragePct,
    isLoading:
      totalQuery.isLoading ||
      applyingQuery.isLoading ||
      readyQuery.isLoading ||
      ungroupedQuery.isLoading ||
      reposSummaryQuery.isLoading,
    isError:
      totalQuery.isError ||
      applyingQuery.isError ||
      readyQuery.isError ||
      ungroupedQuery.isError,
    isFetching:
      totalQuery.isFetching ||
      applyingQuery.isFetching ||
      readyQuery.isFetching ||
      ungroupedQuery.isFetching ||
      reposSummaryQuery.isFetching,
    refetchAll,
  };
}
