import { useQuery } from '@tanstack/react-query';
import { projectsService } from '../services/projectsService';
import { useRealtimeRefetchInterval } from '../modules/realtime/RealtimeEventsContext';

export function useProjectDashboardQuery(projectKey: string, recentLimit = 30) {
  const refetchInterval = useRealtimeRefetchInterval(4000);
  return useQuery({
    queryKey: ['project_dashboard', projectKey, recentLimit],
    queryFn: () => projectsService.getProjectDashboard(projectKey, recentLimit),
    enabled: !!projectKey,
    refetchInterval,
  });
}
