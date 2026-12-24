import { useQuery } from '@tanstack/react-query';
import { changesService } from '../services/changesService';
import { useRealtimeRefetchInterval } from '../modules/realtime/RealtimeEventsContext';

export function useChangeDetailQuery(changeRef?: string | null) {
  const refetchInterval = useRealtimeRefetchInterval(4000);
  const trimmedRef = changeRef?.trim() ?? '';

  return useQuery({
    queryKey: ['change_detail', trimmedRef],
    queryFn: () => changesService.getChange(trimmedRef),
    enabled: Boolean(trimmedRef),
    refetchInterval,
  });
}
