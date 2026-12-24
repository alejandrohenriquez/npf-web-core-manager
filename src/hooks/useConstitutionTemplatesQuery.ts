import { useQuery } from '@tanstack/react-query';
import { projectsService } from '../services/projectsService';

export function useConstitutionTemplatesQuery(enabled = true) {
  return useQuery({
    queryKey: ['constitution_templates'],
    queryFn: projectsService.getConstitutionTemplates,
    staleTime: 5 * 60 * 1000,
    enabled,
  });
}
