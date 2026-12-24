import { useQuery } from '@tanstack/react-query';
import { projectsService } from '../services/projectsService';
import { useRealtimeRefetchInterval } from '../modules/realtime/RealtimeEventsContext';
import { ListProjectsParams } from '../types';

export function useProjectsListQuery() {
  const refetchInterval = useRealtimeRefetchInterval(4000);
  return useQuery({
    queryKey: ['projects'],
    queryFn: projectsService.getProjects,
    refetchInterval,
  });
}

export function useProjectsPageQuery(params?: ListProjectsParams) {
  const refetchInterval = useRealtimeRefetchInterval(4000);
  return useQuery({
    queryKey: ['projects', 'page', params],
    queryFn: () => projectsService.getProjectsPage(params),
    refetchInterval,
  });
}
