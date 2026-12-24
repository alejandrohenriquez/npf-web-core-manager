import { useQuery } from '@tanstack/react-query';
import { projectsService } from '../services/projectsService';
import { useRealtimeRefetchInterval } from '../modules/realtime/RealtimeEventsContext';

export function useProjectsSummaryQuery() {
  const refetchInterval = useRealtimeRefetchInterval(4000);
  return useQuery({
    queryKey: ['projects_summary'],
    queryFn: projectsService.getProjectsSummary,
    refetchInterval,
  });
}
