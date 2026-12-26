import { request } from './apiClient';
import {
  ConstitutionAmendmentCreateRequest,
  ConstitutionAmendmentResponse,
  ConstitutionTemplateResponse,
  GetProjectConstitutionParams,
  GitHubProjectSyncResponse,
  GitHubRepositorySyncResult,
  GitHubSyncRequest,
  ListProjectsParams,
  ListRepositoriesParams,
  PaginatedResponse,
  PipelineMetricsResponse,
  PipelineTelemetryWindow,
  Project,
  ProjectBootstrapRequest,
  ProjectBootstrapResponse,
  ProjectConstitutionResponse,
  ProjectDashboardResponse,
  ProjectRepository,
  ProjectSettingsResponse,
  ProjectSettingsUpdate,
  ProjectsSummaryResponse,
  RepositoryDetailResponse,
  RepositoryMapSummaryResponse,
  RepositoryUpdatePayload,
  TelegramTestResponse,
  Epic,
  RepositoryGraphResponse,
  RepositoryServiceAlias,
} from '../types';

function buildProjectsQueryString(params?: ListProjectsParams): string {
  if (!params) return '';
  const search = new URLSearchParams();
  if (typeof params.limit === 'number') {
    search.set('limit', String(params.limit));
  }
  if (typeof params.offset === 'number') {
    search.set('offset', String(params.offset));
  }
  if (params.q && params.q.trim() !== '') {
    search.set('q', params.q.trim());
  }
  if (params.status) {
    search.set('status', params.status);
  }
  if (typeof params.openspec_outdated === 'boolean') {
    search.set('openspec_outdated', String(params.openspec_outdated));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

function buildRepositoriesQueryString(params?: ListRepositoriesParams): string {
  if (!params) return '';
  const search = new URLSearchParams();
  if (params.q && params.q.trim() !== '') {
    search.set('q', params.q.trim());
  }
  if (params.github_status && params.github_status !== 'ALL') {
    search.set('github_status', params.github_status);
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

function buildConstitutionQueryString(
  paramsOrSection?: string | GetProjectConstitutionParams,
): string {
  if (!paramsOrSection) return '';
  const params: GetProjectConstitutionParams =
    typeof paramsOrSection === 'string' ? { section: paramsOrSection } : paramsOrSection;
  const search = new URLSearchParams();
  if (params.section && params.section.trim() !== '') {
    search.set('section', params.section.trim());
  }
  if (params.category && params.category !== 'ALL') {
    search.set('category', params.category);
  }
  if (params.q && params.q.trim() !== '') {
    search.set('q', params.q.trim());
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

function buildConstitutionAmendmentPayload(
  payload: ConstitutionAmendmentCreateRequest,
): ConstitutionAmendmentCreateRequest {
  const body: ConstitutionAmendmentCreateRequest = {
    title: payload.title.trim(),
    rationale: payload.rationale.trim(),
    proposed_change: payload.proposed_change.trim(),
  };
  const slug = payload.change_slug?.trim();
  if (slug) {
    body.change_slug = slug;
  }
  const targetSection = payload.target_section?.trim();
  if (targetSection) {
    body.target_section = targetSection;
  }
  if (payload.target_principles && payload.target_principles.length > 0) {
    const cleaned = payload.target_principles.map((p) => p.trim()).filter(Boolean);
    if (cleaned.length > 0) {
      body.target_principles = cleaned;
    }
  }
  const storyRef = payload.story_ref?.trim();
  if (storyRef) {
    body.story_ref = storyRef;
  }
  return body;
}

export const projectsService = {
  getProjects: async () => {
    const res = await request<{ items?: Project[]; data?: Project[] }>('projects');
    return res.items || res.data || [];
  },

  getProjectsPage: async (params?: ListProjectsParams): Promise<PaginatedResponse<Project>> => {
    const res = await request<Partial<PaginatedResponse<Project>> & { data?: Project[] }>(
      `projects${buildProjectsQueryString(params)}`,
    );
    const items = Array.isArray(res.items)
      ? res.items
      : Array.isArray(res.data)
        ? res.data
        : [];
    return {
      items,
      total: typeof res.total === 'number' ? res.total : items.length,
      limit: typeof res.limit === 'number' ? res.limit : (params?.limit ?? 50),
      offset: typeof res.offset === 'number' ? res.offset : (params?.offset ?? 0),
    };
  },

  getProjectsSummary: async (): Promise<ProjectsSummaryResponse> => {
    return request<ProjectsSummaryResponse>('projects/summary');
  },

  getProject: async (projectRef: string) => {
    return request<Project>(`projects/${projectRef}`);
  },

  getProjectDashboard: async (projectRef: string, recentLimit = 10) => {
    return request<ProjectDashboardResponse>(
      `projects/${encodeURIComponent(projectRef)}/dashboard?recent_limit=${recentLimit}`,
    );
  },

  getProjectPipelineMetrics: async (
    projectRef: string,
    windowDays: PipelineTelemetryWindow = '30',
  ): Promise<PipelineMetricsResponse> => {
    return request<PipelineMetricsResponse>(
      `projects/${encodeURIComponent(projectRef)}/pipeline-metrics?window_days=${encodeURIComponent(windowDays)}`,
    );
  },

  getConstitutionTemplates: async (): Promise<ConstitutionTemplateResponse[]> => {
    return request<ConstitutionTemplateResponse[]>('constitution-templates');
  },

  bootstrapProject: async (
    payload: ProjectBootstrapRequest,
  ): Promise<ProjectBootstrapResponse> => {
    return request<ProjectBootstrapResponse>('projects/bootstrap', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  createProject: async (payload: {
    key: string;
    name: string;
    description?: string;
    workspace_path?: string;
    stitch_project_url?: string | null;
  }) => {
    return request<Project>('projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateProject: async (
    projectRef: string,
    payload: Partial<Omit<Project, 'workspace_path' | 'stitch_project_url'>> & {
      workspace_path?: string | null;
      stitch_project_url?: string | null;
    },
  ) => {
    return request<Project>(`projects/${projectRef}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getProjectSettings: async (projectRef: string) => {
    return request<ProjectSettingsResponse>(
      `projects/${encodeURIComponent(projectRef)}/settings`,
    );
  },

  updateProjectSettings: async (projectRef: string, payload: ProjectSettingsUpdate) => {
    return request<ProjectSettingsResponse>(
      `projects/${encodeURIComponent(projectRef)}/settings`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  },

  testProjectTelegram: async (projectRef: string) => {
    return request<TelegramTestResponse>(
      `projects/${encodeURIComponent(projectRef)}/settings/test-telegram`,
      {
        method: 'POST',
      },
    );
  },

  getRepositories: async (projectRef: string, params?: ListRepositoriesParams) => {
    const encodedProject = encodeURIComponent(projectRef);
    return request<ProjectRepository[]>(
      `projects/${encodedProject}/repositories${buildRepositoriesQueryString(params)}`,
    );
  },

  getRepositoryMapSummary: async (projectRef: string): Promise<RepositoryMapSummaryResponse> => {
    const encodedProject = encodeURIComponent(projectRef);
    return request<RepositoryMapSummaryResponse>(
      `projects/${encodedProject}/repositories/summary`,
    );
  },

  getRepositoryDetail: async (
    projectRef: string,
    repoRef: string,
  ): Promise<RepositoryDetailResponse> => {
    const encodedProject = encodeURIComponent(projectRef);
    const encodedRepo = encodeURIComponent(repoRef);
    return request<RepositoryDetailResponse>(
      `projects/${encodedProject}/repositories/${encodedRepo}`,
    );
  },

  updateRepository: async (
    projectRef: string,
    repoRef: string,
    payload: RepositoryUpdatePayload,
  ): Promise<ProjectRepository> => {
    const encodedProject = encodeURIComponent(projectRef);
    const encodedRepo = encodeURIComponent(repoRef);
    const body: RepositoryUpdatePayload = {};
    if (Object.prototype.hasOwnProperty.call(payload, 'exclude_from_graph')) {
      body.exclude_from_graph = payload.exclude_from_graph;
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'repo_type')) {
      body.repo_type = payload.repo_type;
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'stitch_project_id')) {
      body.stitch_project_id = payload.stitch_project_id;
    }
    return request<ProjectRepository>(
      `projects/${encodedProject}/repositories/${encodedRepo}`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      },
    );
  },

  syncProjectGitHub: async (
    projectRef: string,
    payload: GitHubSyncRequest = { include_packages: true },
  ): Promise<GitHubProjectSyncResponse> => {
    const encodedProject = encodeURIComponent(projectRef);
    return request<GitHubProjectSyncResponse>(`projects/${encodedProject}/github/sync`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  syncRepositoryGitHub: async (
    projectRef: string,
    repoRef: string,
    payload: GitHubSyncRequest = { include_packages: true },
  ): Promise<GitHubRepositorySyncResult> => {
    const encodedProject = encodeURIComponent(projectRef);
    const encodedRepo = encodeURIComponent(repoRef);
    return request<GitHubRepositorySyncResult>(
      `projects/${encodedProject}/repositories/${encodedRepo}/github/sync`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  getProjectConstitution: async (
    projectRef: string,
    paramsOrSection?: string | GetProjectConstitutionParams,
  ) => {
    const encodedProject = encodeURIComponent(projectRef);
    return request<ProjectConstitutionResponse>(
      `projects/${encodedProject}/constitution${buildConstitutionQueryString(paramsOrSection)}`,
    );
  },

  createConstitutionAmendment: async (
    projectRef: string,
    payload: ConstitutionAmendmentCreateRequest,
  ): Promise<ConstitutionAmendmentResponse> => {
    const encodedProject = encodeURIComponent(projectRef);
    return request<ConstitutionAmendmentResponse>(
      `projects/${encodedProject}/constitution/amendments`,
      {
        method: 'POST',
        body: JSON.stringify(buildConstitutionAmendmentPayload(payload)),
      },
    );
  },

  setConstitutionRepository: async (projectRef: string, repositoryRef: string | null) => {
    return request<Project>(`projects/${projectRef}/constitution-repository`, {
      method: 'PUT',
      body: JSON.stringify({ repository_ref: repositoryRef }),
    });
  },

  getRepositoryGraph: async (projectRef: string, excludeTypes = 'LIB,TEMPLATE,TOOL') => {
    const query = excludeTypes ? `?exclude_types=${encodeURIComponent(excludeTypes)}` : '';
    return request<RepositoryGraphResponse>(`projects/${projectRef}/repository-graph${query}`);
  },

  upsertRepositoryAlias: async (
    projectRef: string,
    payload: { service_key: string; target_repository: string },
  ) => {
    return request<RepositoryServiceAlias>(`projects/${projectRef}/repository-aliases`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteRepositoryAlias: async (projectRef: string, serviceKey: string) => {
    return request<void>(
      `projects/${projectRef}/repository-aliases/${encodeURIComponent(serviceKey)}`,
      { method: 'DELETE' },
    );
  },

  getEpics: async (projectRef: string) => {
    return request<Epic[]>(`projects/${projectRef}/epics`);
  },

  createEpic: async (projectRef: string, payload: { title: string; description?: string; color?: string }) => {
    return request<Epic>(`projects/${projectRef}/epics`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
