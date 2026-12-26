import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../services/apiClient';
import { projectsService } from '../../../services/projectsService';
import { usersService } from '../../../services/usersService';
import {
  GitHubProjectSyncResponse,
  Project,
  ProjectRepository,
  RepositoryMapSummaryResponse,
  UserProfileResponse,
} from '../../../types';
import { RepositoriesMapView } from '../RepositoriesMapView';

vi.mock('../ProjectRepositoryGraph', () => ({
  ProjectRepositoryGraph: ({
    projectKey,
    repositories,
  }: {
    projectKey: string;
    repositories: ProjectRepository[];
  }) => (
    <div data-container="repo-graph">
      Grafo mock {projectKey} ({repositories.length})
    </div>
  ),
}));

function makeProject(overrides?: Partial<Project>): Project {
  return {
    id: 'proj-1',
    key: 'NPF',
    name: 'NP Factory',
    status: 'ACTIVE',
    story_sequence: 28,
    epic_sequence: 5,
    progress_pct: 60,
    ungrouped_changes_count: 0,
    open_questions_count: 0,
    constitution_repository_id: 'repo-doc',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  };
}

function makeProfile(
  role: 'OWNER' | 'ARCHITECT' | 'DEVELOPER' | 'VIEWER' = 'DEVELOPER',
  isSystemAdmin = false,
): UserProfileResponse {
  return {
    id: 'u-1',
    username: 'atorres',
    email: 'atorres@example.com',
    full_name: 'Andrea Torres',
    primary_role: role,
    timezone: 'America/Santiago',
    is_active: true,
    is_system_admin: isSystemAdmin,
    notify_blocking_questions: true,
    confirm_on_design_approval: true,
    project_memberships: [
      {
        project_id: 'proj-1',
        project_key: 'NPF',
        project_name: 'NP Factory',
        project_status: 'ACTIVE',
        role,
      },
    ],
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
  };
}

function makeSummary(
  overrides?: Partial<RepositoryMapSummaryResponse>,
): RepositoryMapSummaryResponse {
  return {
    total_repositories_count: 5,
    active_repositories_count: 4,
    synced_repositories_count: 3,
    applied_changes_total: 14,
    applied_changes_in_main: 10,
    applied_changes_in_pr: 4,
    applied_changes_today: 2,
    latest_artifact: {
      artifact_type: 'CONTAINER',
      name: 'npf-svc-core-manager',
      version: 'v0.14.2',
      published_at: '2026-12-24T03:00:00Z',
    },
    github_status_counts: {
      CONNECTED: 3,
      SYNCING: 1,
      ERROR: 1,
      NOT_CONNECTED: 0,
    },
    ...overrides,
  };
}

function makeRepos(): ProjectRepository[] {
  return [
    {
      id: 'repo-1',
      project_id: 'proj-1',
      name: 'npf-svc-core-manager',
      repo_type: 'SERVICE',
      specs_count: 10,
      specs_inventory: ['projects', 'repositories'],
      description: 'Servicio central REST/SSE',
      default_branch: 'main',
      github_status: 'CONNECTED',
      last_commit_sha: 'abcdef1234567890',
      last_commit_at: '2026-12-24T03:30:00Z',
      applied_changes: { total: 6, in_main: 5, in_pr: 1, applied_today: 1 },
      recent_applied_changes: [
        {
          id: 'ch-1',
          key: 'NPF-17.1',
          change_slug: 'github-sync-svc',
          phase: 'ARCHIVED',
          origin: 'NATIVE',
        },
      ],
      latest_artifact: {
        artifact_type: 'CONTAINER',
        name: 'ghcr.io/npf/core-manager',
        version: 'v0.14.2',
        url: 'javascript:alert(1)',
        published_at: '2026-12-24T03:00:00Z',
      },
      created_at: '2026-12-01T00:00:00Z',
    },
    {
      id: 'repo-doc',
      project_id: 'proj-1',
      name: 'npf-doc-constitution',
      repo_type: 'DOC',
      specs_count: 1,
      specs_inventory: ['constitution'],
      github_status: 'NOT_CONNECTED',
      applied_changes: { total: 1, in_main: 1, in_pr: 0, applied_today: 0 },
      recent_applied_changes: [],
      latest_artifact: null,
      created_at: '2026-12-01T00:00:00Z',
    },
  ];
}

function renderView(projectKey = 'NPF') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/projects/${projectKey}/repositories`]}>
        <RepositoriesMapView projectKey={projectKey} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...utils, queryClient, invalidateSpy };
}

describe('RepositoriesMapView', () => {
  beforeEach(() => {
    vi.spyOn(projectsService, 'getProject').mockResolvedValue(makeProject());
    vi.spyOn(projectsService, 'getRepositoryMapSummary').mockResolvedValue(makeSummary());
    vi.spyOn(projectsService, 'getRepositories').mockResolvedValue(makeRepos());
    vi.spyOn(usersService, 'getMyProfile').mockResolvedValue(makeProfile('DEVELOPER'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders real KPIs, constitution badge, safe artifact URLs and detail links', async () => {
    renderView('NPF');

    const kpis = await screen.findByText('v0.14.2', { selector: 'span.text-lg' });
    expect(kpis).toBeInTheDocument();

    const kpiContainer = document.querySelector('[data-container="repositories-kpis"]')!;
    expect(kpiContainer).toHaveTextContent('4 / 5');
    expect(kpiContainer).toHaveTextContent('3 sincronizados con OpenSpec');
    expect(kpiContainer).toHaveTextContent('14');
    expect(kpiContainer).toHaveTextContent('10 en main · 4 en PR · 2 hoy');
    expect(kpiContainer).toHaveTextContent('GHCR');
    expect(kpiContainer).toHaveTextContent('1 sync');
    expect(kpiContainer).toHaveTextContent('1 error');

    const matrix = await screen.findByText('npf-svc-core-manager');
    expect(matrix.closest('a')).toHaveAttribute(
      'href',
      '/projects/NPF/repositories/npf-svc-core-manager',
    );
    const matrixEl = document.querySelector('[data-container="repo-matrix"]') as HTMLElement;
    expect(within(matrixEl).getByText('abcdef1')).toBeInTheDocument();
    expect(within(matrixEl).getByText('NPF-17.1')).toBeInTheDocument();
    expect(within(matrixEl).getByText('Constitución')).toBeInTheDocument();

    const unsafeLinks = document.querySelectorAll('a[href^="javascript:"]');
    expect(unsafeLinks).toHaveLength(0);
    expect(screen.getByRole('link', { name: 'Constitución' })).toHaveAttribute(
      'href',
      '/projects/NPF/constitution',
    );
    expect(screen.queryByRole('button', { name: /Sincronizar GitHub/i })).toBeEnabled();
  });

  it('filters by q (250ms debounce) and github_status using only valid backend enum values', async () => {
    renderView('NPF');

    const select = await screen.findByLabelText('Filtrar por estado GitHub');
    const optionValues = within(select)
      .getAllByRole('option')
      .map((opt) => (opt as HTMLOptionElement).value);
    expect(optionValues).toEqual(['ALL', 'CONNECTED', 'SYNCING', 'ERROR', 'NOT_CONNECTED']);

    vi.useFakeTimers();
    const searchInput = screen.getByLabelText('Buscar repositorios');
    fireEvent.change(searchInput, { target: { value: 'core' } });
    fireEvent.change(select, { target: { value: 'CONNECTED' } });

    await act(async () => {
      vi.advanceTimersByTime(260);
    });
    vi.useRealTimers();

    await waitFor(() => {
      expect(projectsService.getRepositories).toHaveBeenLastCalledWith('NPF', {
        q: 'core',
        github_status: 'CONNECTED',
      });
    });
  });

  it('toggles between matrix and graph while preserving active filters', async () => {
    renderView('NPF');
    await screen.findByText('npf-svc-core-manager');

    fireEvent.change(screen.getByLabelText('Filtrar por estado GitHub'), {
      target: { value: 'ERROR' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Grafo/i }));
    expect(document.querySelector('[data-container="repo-matrix"]')).not.toBeInTheDocument();
    expect(document.querySelector('[data-container="repo-graph"]')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Matriz/i }));
    await waitFor(() => {
      expect(document.querySelector('[data-container="repo-matrix"]')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Filtrar por estado GitHub')).toHaveValue('ERROR');
  });

  it('handles synced, partial, failed and GITHUB_NOT_CONFIGURED sync outcomes with cache invalidation', async () => {
    const baseSync: GitHubProjectSyncResponse = {
      status: 'synced',
      project_key: 'NPF',
      synced_at: '2026-12-24T04:00:00Z',
      repositories_count: 2,
      synced_count: 2,
      failed_count: 0,
      pull_requests_synced: 3,
      ci_checks_synced: 8,
      artifacts_synced: 2,
      notifications_created: 1,
      results: [],
    };
    const syncSpy = vi
      .spyOn(projectsService, 'syncProjectGitHub')
      .mockResolvedValueOnce(baseSync)
      .mockResolvedValueOnce({
        ...baseSync,
        status: 'partial',
        synced_count: 1,
        failed_count: 1,
        results: [
          {
            repository_id: 'repo-2',
            repository_name: 'npf-web-core-manager',
            github_status: 'ERROR',
            pull_requests_synced: 0,
            ci_checks_synced: 0,
            artifacts_synced: 0,
            notifications_created: 0,
            synced_at: '2026-12-24T04:00:00Z',
            error: 'timeout',
          },
        ],
      })
      .mockResolvedValueOnce({
        ...baseSync,
        status: 'failed',
        synced_count: 0,
        failed_count: 2,
      })
      .mockRejectedValueOnce(new ApiError(422, 'GITHUB_NOT_CONFIGURED', 'Missing PAT'));

    const { invalidateSpy } = renderView('NPF');
    const syncButton = await screen.findByRole('button', { name: /Sincronizar GitHub/i });
    await waitFor(() => expect(syncButton).toBeEnabled());

    // synced
    fireEvent.click(syncButton);
    expect(await screen.findByText(/Sincronización completada: 2 repositorio/i)).toBeInTheDocument();
    expect(syncSpy).toHaveBeenCalledWith('NPF', { include_packages: true });
    const invalidatedKeys = invalidateSpy.mock.calls.map((c) => JSON.stringify(c[0]?.queryKey));
    expect(invalidatedKeys).toEqual(
      expect.arrayContaining([
        '["repositories","NPF"]',
        '["repositories_summary","NPF"]',
        '["repository_detail","NPF"]',
        '["repository_graph","NPF"]',
        '["project","NPF"]',
        '["notifications","NPF"]',
      ]),
    );

    // partial
    fireEvent.click(syncButton);
    expect(await screen.findByText(/Sincronización parcial: 1 sincronizado/i)).toBeInTheDocument();
    expect(screen.getByText(/npf-web-core-manager/i)).toBeInTheDocument();

    // failed
    fireEvent.click(syncButton);
    expect(await screen.findByText(/No se pudo sincronizar los repositorios: 2 de 2 fallaron/i)).toBeInTheDocument();

    // 422 GITHUB_NOT_CONFIGURED
    fireEvent.click(syncButton);
    expect(await screen.findByText(/GitHub PAT no está configurado/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ir a Configuración/i })).toHaveAttribute(
      'href',
      '/projects/NPF/settings',
    );
  });

  it('disables GitHub sync fail-closed for VIEWER, profile error, and ARCHIVED project', async () => {
    // 1. VIEWER
    vi.mocked(usersService.getMyProfile).mockResolvedValueOnce(makeProfile('VIEWER'));
    const view1 = renderView('NPF');
    expect(await screen.findByText(/solo lectura \(VIEWER\)/i)).toBeInTheDocument();
    expect(
      document.querySelector('[data-container="repositories-readonly-banner"]'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sincronizar GitHub/i })).toBeDisabled();
    view1.unmount();

    // 2. Profile error
    vi.mocked(usersService.getMyProfile).mockRejectedValueOnce(new Error('network down'));
    const view2 = renderView('NPF');
    expect(await screen.findByText(/No se pudo verificar tu rol/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sincronizar GitHub/i })).toBeDisabled();
    view2.unmount();

    // 3. ARCHIVED project even for admin
    vi.mocked(projectsService.getProject).mockResolvedValueOnce(makeProject({ status: 'ARCHIVED' }));
    vi.mocked(usersService.getMyProfile).mockResolvedValueOnce(makeProfile('OWNER', true));
    renderView('NPF');
    expect(await screen.findByText(/Proyecto archivado en modo solo lectura/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sincronizar GitHub/i })).toBeDisabled();
  });

  it('renders global empty state, filtered empty state with clear button, and error state with retry', async () => {
    // Global empty
    vi.mocked(projectsService.getRepositories).mockResolvedValueOnce([]);
    const view1 = renderView('NPF');
    expect(
      await screen.findByText('Este proyecto aún no tiene repositorios registrados.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).not.toBeInTheDocument();
    view1.unmount();

    // Filtered empty + clear
    vi.mocked(projectsService.getRepositories)
      .mockResolvedValueOnce(makeRepos())
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(makeRepos());
    const view2 = renderView('NPF');
    await screen.findByText('npf-svc-core-manager');
    fireEvent.change(screen.getByLabelText('Filtrar por estado GitHub'), {
      target: { value: 'ERROR' },
    });
    expect(
      await screen.findByText('Ningún repositorio coincide con los filtros actuales.'),
    ).toBeInTheDocument();
    const emptyState = document.querySelector(
      '[data-container="repositories-empty-state"]',
    ) as HTMLElement;
    fireEvent.click(within(emptyState).getByRole('button', { name: 'Limpiar filtros' }));
    expect(await screen.findByText('npf-svc-core-manager')).toBeInTheDocument();
    view2.unmount();

    // Error state + retry
    vi.mocked(projectsService.getRepositories)
      .mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'boom'))
      .mockResolvedValueOnce(makeRepos());
    renderView('NPF');
    expect(
      await screen.findByText(/No se pudo cargar los repositorios/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('npf-svc-core-manager')).toBeInTheDocument();
  });

  it('shows "Sin artefactos" when summary latest_artifact is null', async () => {
    vi.mocked(projectsService.getRepositoryMapSummary).mockResolvedValueOnce(
      makeSummary({ latest_artifact: null }),
    );
    renderView('NPF');
    expect(await screen.findByText('Sin artefactos')).toBeInTheDocument();
  });

  it('renders Proyecto Stitch column with safe canonical link and omits unsafe/credentialed URLs', async () => {
    vi.mocked(projectsService.getRepositories).mockResolvedValueOnce([
      {
        ...makeRepos()[0],
        id: 'repo-web-ok',
        name: 'npf-web-admin',
        repo_type: 'WEB',
        stitch_project_id: '3433082274676256234',
        stitch_project_url: 'https://stitch.withgoogle.com/projects/3433082274676256234',
      },
      {
        ...makeRepos()[0],
        id: 'repo-web-js',
        name: 'npf-web-js',
        repo_type: 'WEB',
        stitch_project_id: '123',
        stitch_project_url: 'javascript:alert(1)',
      },
      {
        ...makeRepos()[0],
        id: 'repo-web-cred',
        name: 'npf-web-cred',
        repo_type: 'WEB',
        stitch_project_id: '123',
        stitch_project_url: 'https://user:pass@stitch.withgoogle.com/projects/123',
      },
      {
        ...makeRepos()[0],
        id: 'repo-web-empty-userinfo',
        name: 'npf-web-empty-userinfo',
        repo_type: 'WEB',
        stitch_project_id: '123',
        stitch_project_url: 'https://@stitch.withgoogle.com/projects/123',
      },
      makeRepos()[1],
    ]);

    renderView('NPF');
    const matrixEl = (await waitFor(() => {
      const el = document.querySelector('[data-container="repo-matrix"]');
      expect(el).toBeInTheDocument();
      return el!;
    })) as HTMLElement;

    expect(within(matrixEl).getByRole('columnheader', { name: 'Proyecto Stitch' })).toBeInTheDocument();
    expect(within(matrixEl).getByText('3433082274676256234')).toBeInTheDocument();

    const safeLink = within(matrixEl).getByRole('link', { name: 'Abrir npf-web-admin en Stitch' });
    expect(safeLink).toHaveAttribute(
      'href',
      'https://stitch.withgoogle.com/projects/3433082274676256234',
    );
    expect(safeLink).toHaveAttribute('target', '_blank');
    expect(safeLink).toHaveAttribute('rel', 'noopener noreferrer');

    expect(within(matrixEl).getAllByText('URL no segura omitida')).toHaveLength(3);
    expect(matrixEl.querySelectorAll('a[href^="javascript:"]')).toHaveLength(0);
    expect(matrixEl.querySelectorAll('a[href*="user:pass@"]')).toHaveLength(0);
    expect(matrixEl.querySelectorAll('a[href*="https://@"]')).toHaveLength(0);
    expect(within(matrixEl).queryByRole('link', { name: /Abrir npf-web-js/i })).not.toBeInTheDocument();
    expect(within(matrixEl).queryByRole('link', { name: /Abrir npf-web-cred/i })).not.toBeInTheDocument();
    expect(
      within(matrixEl).queryByRole('link', { name: /Abrir npf-web-empty-userinfo/i }),
    ).not.toBeInTheDocument();
    expect(within(matrixEl).getAllByText('—').length).toBeGreaterThanOrEqual(1);
  });

  it('renders dedicated OpenSpec column with UP_TO_DATE, OUTDATED, UNKNOWN, and legacy fail-safe UNKNOWN without extra summary fetches', async () => {
    const summarySpy = vi.spyOn(projectsService, 'getProjectsSummary');
    vi.mocked(projectsService.getRepositories).mockResolvedValueOnce([
      {
        ...makeRepos()[0],
        id: 'repo-up',
        name: 'repo-up',
        openspec_version: '2.4.2',
        openspec_version_status: 'UP_TO_DATE',
      },
      {
        ...makeRepos()[0],
        id: 'repo-out',
        name: 'repo-out',
        openspec_version: '2.3.0',
        openspec_version_status: 'OUTDATED',
      },
      {
        ...makeRepos()[0],
        id: 'repo-unk',
        name: 'repo-unk',
        openspec_version: null,
        openspec_version_status: 'UNKNOWN',
      },
      {
        ...makeRepos()[0],
        id: 'repo-legacy',
        name: 'repo-legacy',
        openspec_version: '2.4.2',
      },
    ]);

    renderView('NPF');
    const matrixEl = (await waitFor(() => {
      const el = document.querySelector('[data-container="repo-matrix"]');
      expect(el).toBeInTheDocument();
      return el!;
    })) as HTMLElement;

    expect(within(matrixEl).getByRole('columnheader', { name: 'OpenSpec' })).toBeInTheDocument();
    const badges = Array.from(
      matrixEl.querySelectorAll('[data-container="openspec-version-status-badge"]'),
    ) as HTMLElement[];
    expect(badges).toHaveLength(4);
    expect(badges[0]).toHaveTextContent('Al día');
    expect(badges[0].className).toContain('emerald');
    expect(badges[1]).toHaveTextContent('Desactualizado');
    expect(badges[1].className).toContain('amber');
    expect(badges[2]).toHaveTextContent('Sin verificar');
    expect(badges[2].className).toContain('slate');
    expect(badges[3]).toHaveTextContent('Sin verificar');
    expect(within(matrixEl).getAllByText('v2.4.2')).toHaveLength(2);
    expect(within(matrixEl).getByText('v2.3.0')).toBeInTheDocument();
    expect(summarySpy).not.toHaveBeenCalled();
  });
});
