import { useQuery } from '@tanstack/react-query';
import { storiesService } from '../services/storiesService';
import { useRealtimeRefetchInterval } from '../modules/realtime/RealtimeEventsContext';
import { StoriesListParams } from '../types';

export function useStoriesBoardQuery(projectKey: string, filters?: StoriesListParams) {
  const refetchInterval = useRealtimeRefetchInterval(4000);
  return useQuery({
    queryKey: ['stories', projectKey, filters ?? {}],
    queryFn: () => storiesService.getStories(projectKey, filters),
    enabled: !!projectKey,
    refetchInterval,
  });
}
