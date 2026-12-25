import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRealtimeRefetchInterval } from '../modules/realtime/RealtimeEventsContext';
import { projectsService } from '../services/projectsService';
import {
  ConstitutionAmendmentCreateRequest,
  ConstitutionCategoryFilter,
  GetProjectConstitutionParams,
} from '../types';

export function useProjectConstitutionQuery(
  projectKey?: string,
  params?: GetProjectConstitutionParams,
) {
  const refetchInterval = useRealtimeRefetchInterval(15000);
  const normCategory: ConstitutionCategoryFilter = params?.category ?? 'ALL';
  const normQ = params?.q?.trim() ?? '';
  const normSection = params?.section?.trim() ?? '';

  const requestParams: GetProjectConstitutionParams = {
    category: normCategory,
    ...(normQ ? { q: normQ } : {}),
    ...(normSection ? { section: normSection } : {}),
  };

  return useQuery({
    queryKey: [
      'project_constitution',
      projectKey,
      {
        category: normCategory,
        q: normQ,
        ...(normSection ? { section: normSection } : {}),
      },
    ],
    queryFn: () => projectsService.getProjectConstitution(projectKey!, requestParams),
    enabled: Boolean(projectKey),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
    refetchInterval,
  });
}

export function useCreateConstitutionAmendmentMutation(projectKey: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ConstitutionAmendmentCreateRequest) =>
      projectsService.createConstitutionAmendment(projectKey, payload),
    onSuccess: (_data, variables) => {
      const keys: ReadonlyArray<readonly string[]> = [
        ['changes', projectKey],
        ['project_dashboard', projectKey],
        ['projects'],
        ['projects_summary'],
      ];
      for (const queryKey of keys) {
        void queryClient.invalidateQueries({ queryKey });
      }
      if (variables.story_ref && variables.story_ref.trim() !== '') {
        void queryClient.invalidateQueries({ queryKey: ['stories', projectKey] });
        void queryClient.invalidateQueries({ queryKey: ['story'] });
      }
    },
  });
}
