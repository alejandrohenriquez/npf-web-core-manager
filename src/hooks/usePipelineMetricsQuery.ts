import { useQuery } from '@tanstack/react-query';
import { ApiError } from '../services/apiClient';
import { projectsService } from '../services/projectsService';
import { PipelineTelemetryWindow } from '../types';
import { useRealtimeRefetchInterval } from '../modules/realtime/RealtimeEventsContext';

const NON_RETRYABLE_STATUS_CODES = new Set([401, 403, 404, 422]);

export function usePipelineMetricsQuery(
  projectKey: string,
  windowDays: PipelineTelemetryWindow = '30',
) {
  const refetchInterval = useRealtimeRefetchInterval(30_000);
  return useQuery({
    queryKey: ['pipeline_metrics', projectKey, windowDays],
    queryFn: () => projectsService.getProjectPipelineMetrics(projectKey, windowDays),
    enabled: Boolean(projectKey),
    staleTime: 10_000,
    refetchInterval,
    retry: (failureCount, error) => {
      if (error instanceof ApiError && NON_RETRYABLE_STATUS_CODES.has(error.status)) {
        return false;
      }
      return failureCount < 1;
    },
  });
}
