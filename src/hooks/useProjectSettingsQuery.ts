import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { projectsService } from '../services/projectsService';
import { Project, ProjectSettingsUpdate } from '../types';

export function useProjectSettingsQuery(projectKey: string) {
  return useQuery({
    queryKey: ['project_settings', projectKey],
    queryFn: () => projectsService.getProjectSettings(projectKey),
    enabled: !!projectKey,
  });
}

export function useUpdateProjectSettingsMutation(projectKey: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ProjectSettingsUpdate) =>
      projectsService.updateProjectSettings(projectKey, payload),
    onSuccess: (updatedSettings) => {
      queryClient.setQueryData(['project_settings', projectKey], updatedSettings);
      queryClient.invalidateQueries({ queryKey: ['project_settings', projectKey] });
      queryClient.invalidateQueries({ queryKey: ['project_dashboard', projectKey] });
    },
  });
}

export function useTestProjectTelegramMutation(projectKey: string) {
  return useMutation({
    mutationFn: () => projectsService.testProjectTelegram(projectKey),
    retry: false,
  });
}

export function useUpdateProjectMutation(projectKey: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      payload: Partial<Omit<Project, 'workspace_path'>> & { workspace_path?: string | null },
    ) => projectsService.updateProject(projectKey, payload),
    onSuccess: (updatedProject, variables) => {
      queryClient.setQueryData(['project', projectKey], updatedProject);
      queryClient.invalidateQueries({ queryKey: ['project', projectKey] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      if (variables.name !== undefined || variables.status !== undefined) {
        queryClient.invalidateQueries({ queryKey: ['project_dashboard', projectKey] });
      }
    },
  });
}
