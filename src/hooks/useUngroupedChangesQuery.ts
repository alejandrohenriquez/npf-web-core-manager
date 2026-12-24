import { useQuery } from '@tanstack/react-query';
import { changesService } from '../services/changesService';
import { useRealtimeRefetchInterval } from '../modules/realtime/RealtimeEventsContext';
import { ListChangesParams } from '../types';

export function useUngroupedChangesQuery(projectKey: string, filters?: ListChangesParams) {
  const refetchInterval = useRealtimeRefetchInterval(4000);
  const normalizedFilters: ListChangesParams = {
    ...(filters || {}),
    ungrouped: true,
  };
  return useQuery({
    queryKey: ['changes', projectKey, 'ungrouped', normalizedFilters],
    queryFn: () => changesService.getChanges(projectKey, normalizedFilters),
    enabled: Boolean(projectKey),
    refetchInterval,
  });
}
