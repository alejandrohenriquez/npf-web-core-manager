import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../services/apiClient';
import { projectsService } from '../../../services/projectsService';
import { usersService } from '../../../services/usersService';
import {
  Project,
  RepositoryDetailResponse,
  UserProfileResponse,
} from '../../../types';
import { RepositoryDetailView } from '../RepositoryDetailView';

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
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  };
}

function makeProfile(
  role: 'OWNER' | 'ARCHITECT' | 'DEVELOPER' | 'VIEWER' = 'DEVELOPER',
): UserProfileResponse {
  return {
    id: 'u-1',
    username: 'atorres',
    email: 'atorres@example.com',
    full_name: 'Andrea Torres',
    primary_role: role,
    timezone: 'America/Santiago',
    is_active: true,
    is_system_admin: false,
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

function makeDetail(overrides?: Partial<RepositoryDetailResponse>): RepositoryDetailResponse {
  return {
    id: 'repo-1',
    project_id: 'proj-1',
    name: 'npf-svc-core-manager',
    repo_type: 'SERVICE',
    description: 'Servicio central de coordinación',
    specs_count: 8,
    specs_inventory: ['projects'],
    github_status: 'CONNECTED',
    github_url: 'https://github.com/org/npf-svc-core-manager',
    default_branch: 'main',
    active_branch: 'feat/npf-28',
    last_commit_sha: '1234567890abcdef',
    last_commit_at: '2026-12-24T03:00:00Z',
    applied_changes: {
      total: 1,
      in_main: 1,
      in_pr: 0,
      applied_today: 1,
    },
    latest_artifact: {
      id: 'art-1',
      artifact_type: 'CONTAINER',
      name: 'ghcr.io/org/npf-svc-core-manager',
      version: 'v0.14.2',
      url: 'https://github.com/org/npf-svc-core-manager/pkgs/container/npf-svc-core-manager',
      commit_sha: '1234567890abcdef',
      change_id: 'ch-1',
      published_at: '2026-12-24T03:05:00Z',
    },
    changes: [
      {
        id: 'ch-1',
        project_id: 'proj-1',
        repository_id: 'repo-1',
        key: 'NPF-17.1',
        name: 'GitHub Sync',
        change_slug: 'github-sync-svc',
        phase: 'ARCHIVED',
        sync_state: 'SYNCED',
        origin: 'NATIVE',
        is_planning_complete: true,
        skip_specs: false,
        artifact_status: {},
        tasks_total: 10,
        tasks_completed: 10,
        open_questions_count: 0,
        completed_at: '2026-12-24T02:00:00Z',
      },
      {
        id: 'ch-2',
        project_id: 'proj-1',
        repository_id: 'repo-1',
        key: 'NPF-28.1',
        name: 'Repos UI',
        change_slug: 'repos-map-detail',
        phase: 'APPLYING',
        sync_state: 'SYNCED',
        origin: 'NATIVE',
        is_planning_complete: true,
        skip_specs: false,
        artifact_status: {},
        tasks_total: 17,
        tasks_completed: 4,
        open_questions_count: 0,
        synced_at: '2026-12-24T03:30:00Z',
      },
    ],
    active_pr: {
      number: 142,
      title: 'feat: sync github packages and checks',
      state: 'open',
      is_draft: false,
      is_ready_to_merge: true,
      mergeable_state: 'clean',
      url: 'https://github.com/org/npf-svc-core-manager/pull/142',
      source_branch: 'feat/npf-28',
      target_branch: 'main',
      author_login: 'atorres',
    },
    ci_checks: [
      {
        id: 'chk-1',
        name: 'pytest',
        status: 'COMPLETED',
        conclusion: 'SUCCESS',
        duration_seconds: 102,
        url: 'https://github.com/org/npf-svc-core-manager/actions/runs/1',
      },
      {
        id: 'chk-2',
        name: 'lint',
        status: 'COMPLETED',
        conclusion: 'FAILURE',
        duration_seconds: 41,
        url: 'https://github.com/org/npf-svc-core-manager/actions/runs/2',
      },
    ],
    published_artifacts: [
      {
        id: 'art-1',
        artifact_type: 'CONTAINER',
        name: 'ghcr.io/org/npf-svc-core-manager',
        version: 'v0.14.2',
        url: 'https://github.com/org/npf-svc-core-manager/pkgs/container/npf-svc-core-manager',
        commit_sha: '1234567890abcdef',
        change_id: 'ch-1',
        published_at: '2026-12-24T03:05:00Z',
      },
      {
        id: 'art-2',
        artifact_type: 'NPM',
        name: '@npf/sdk',
        version: '1.2.0',
        commit_sha: 'aaaaaaa1111111',
      },
      {
        id: 'art-3',
        artifact_type: 'HELM',
        name: 'npf-core-chart',
        version: '0.5.0',
      },
      {
        id: 'art-4',
        artifact_type: 'RELEASE',
        name: 'Release v0.14.2',
        tag_name: 'v0.14.2',
      },
    ],
    created_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

function renderDetail(projectKey = 'NPF', repoRef = 'npf-svc-core-manager') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/projects/${projectKey}/repositories/${repoRef}`]}>
        <RepositoryDetailView projectKey={projectKey} repoRef={repoRef} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...utils, invalidateSpy };
}

describe('RepositoryDetailView', () => {
  beforeEach(() => {
    vi.spyOn(projectsService, 'getProject').mockResolvedValue(makeProject());
    vi.spyOn(projectsService, 'getRepositoryDetail').mockResolvedValue(makeDetail());
    vi.spyOn(usersService, 'getMyProfile').mockResolvedValue(makeProfile('DEVELOPER'));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders git metadata, changes filter (Todos/Aplicados), active PR, CI durations, and all 4 artifact types', async () => {
    renderDetail();

    expect(await screen.findByText('npf-svc-core-manager')).toBeInTheDocument();
    expect(screen.getByText('main · feat/npf-28')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Abrir en GitHub/i })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    );
    expect(screen.getAllByText('1234567').length).toBeGreaterThanOrEqual(1);

    // Default Todos shows both changes
    const changesCard = document.querySelector('[data-container="repository-detail-changes"]')!;
    expect(changesCard).toHaveTextContent('NPF-17.1');
    expect(changesCard).toHaveTextContent('NPF-28.1');
    expect(changesCard).toHaveTextContent('v0.14.2');

    // Switch to Aplicados
    fireEvent.click(screen.getByRole('button', { name: /Aplicados \(1\)/i }));
    expect(changesCard).toHaveTextContent('NPF-17.1');
    expect(changesCard).not.toHaveTextContent('NPF-28.1');

    // Active PR + CI Checks
    const githubCard = document.querySelector('[data-container="repository-detail-github-card"]')!;
    expect(githubCard).toHaveTextContent('#142 · feat: sync github packages and checks');
    expect(githubCard).toHaveTextContent('Listo para merge');
    expect(githubCard).toHaveTextContent('feat/npf-28 → main');
    expect(githubCard).toHaveTextContent('@atorres');
    expect(githubCard).toHaveTextContent('pytest');
    expect(githubCard).toHaveTextContent('1m 42s');
    expect(githubCard).toHaveTextContent('lint');
    expect(githubCard).toHaveTextContent('41s');

    // All 4 artifact types + latest badge + linked change chip
    const artifactsCard = document.querySelector(
      '[data-container="repository-detail-artifacts-card"]',
    )!;
    expect(artifactsCard).toHaveTextContent('GHCR');
    expect(artifactsCard).toHaveTextContent('npm');
    expect(artifactsCard).toHaveTextContent('Helm');
    expect(artifactsCard).toHaveTextContent('Release');
    expect(artifactsCard).toHaveTextContent('Último');
    expect(artifactsCard).toHaveTextContent('NPF-17.1');
  });

  it('sanitizes unsafe javascript: URLs across repo, PR, checks and artifacts', async () => {
    vi.mocked(projectsService.getRepositoryDetail).mockResolvedValueOnce(
      makeDetail({
        github_url: 'javascript:alert(1)',
        active_pr: {
          number: 99,
          title: 'Unsafe PR',
          state: 'open',
          is_draft: false,
          is_ready_to_merge: false,
          url: 'javascript:alert(2)',
        },
        ci_checks: [
          {
            id: 'c1',
            name: 'unsafe-check',
            status: 'COMPLETED',
            conclusion: 'SUCCESS',
            duration_seconds: 12,
            url: 'javascript:alert(3)',
          },
        ],
        published_artifacts: [
          {
            id: 'a1',
            artifact_type: 'RELEASE',
            name: 'unsafe-release',
            version: 'v1.0.0',
            url: 'javascript:alert(4)',
          },
        ],
      }),
    );

    renderDetail();
    await screen.findByText('npf-svc-core-manager');

    expect(document.querySelectorAll('a[href^="javascript:"]')).toHaveLength(0);
    expect(screen.getByText(/Unsafe PR/i)).toBeInTheDocument();
    expect(screen.getByText('unsafe-check')).toBeInTheDocument();
    expect(screen.getByText('v1.0.0')).toBeInTheDocument();
  });

  it('syncs individual repository and handles GITHUB_NOT_CONFIGURED error', async () => {
    const syncSpy = vi
      .spyOn(projectsService, 'syncRepositoryGitHub')
      .mockResolvedValueOnce({
        repository_id: 'repo-1',
        repository_name: 'npf-svc-core-manager',
        github_status: 'CONNECTED',
        pull_requests_synced: 1,
        ci_checks_synced: 2,
        artifacts_synced: 4,
        notifications_created: 0,
        synced_at: '2026-12-24T04:00:00Z',
      })
      .mockRejectedValueOnce(new ApiError(422, 'GITHUB_NOT_CONFIGURED', 'Missing PAT'));

    const { invalidateSpy } = renderDetail();
    const syncButton = await screen.findByRole('button', { name: /Sincronizar GitHub/i });
    await waitFor(() => expect(syncButton).toBeEnabled());

    fireEvent.click(syncButton);
    expect(await screen.findByText(/Repositorio sincronizado: 1 PR/i)).toBeInTheDocument();
    expect(syncSpy).toHaveBeenCalledWith('NPF', 'npf-svc-core-manager', {
      include_packages: true,
    });
    const keys = invalidateSpy.mock.calls.map((c) => JSON.stringify(c[0]?.queryKey));
    expect(keys).toEqual(
      expect.arrayContaining([
        '["repository_detail","NPF"]',
        '["repositories","NPF"]',
        '["repositories_summary","NPF"]',
        '["repository_graph","NPF"]',
        '["project","NPF"]',
        '["notifications","NPF"]',
      ]),
    );

    fireEvent.click(syncButton);
    expect(await screen.findByText(/GitHub PAT no está configurado/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Revisar conexión/i })).toHaveAttribute(
      'href',
      '/projects/NPF/settings',
    );
  });

  it('blocks sync for VIEWER and ARCHIVED project with readonly banner', async () => {
    vi.mocked(usersService.getMyProfile).mockResolvedValueOnce(makeProfile('VIEWER'));
    const view1 = renderDetail();
    await waitFor(() => {
      expect(
        document.querySelector('[data-container="repository-detail-readonly-banner"]'),
      ).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Sincronizar GitHub/i })).toBeDisabled();
    view1.unmount();

    vi.mocked(projectsService.getProject).mockResolvedValueOnce(makeProject({ status: 'ARCHIVED' }));
    vi.mocked(usersService.getMyProfile).mockResolvedValueOnce(makeProfile('OWNER'));
    renderDetail();
    await waitFor(() => {
      const banner = document.querySelector('[data-container="repository-detail-readonly-banner"]');
      expect(banner).toBeInTheDocument();
      expect(banner).toHaveTextContent(/Proyecto archivado en modo solo lectura/i);
    });
    expect(screen.getByRole('button', { name: /Sincronizar GitHub/i })).toBeDisabled();
  });

  it('renders explicit empty states and error state without fixed IP plus Retry', async () => {
    vi.mocked(projectsService.getRepositoryDetail).mockResolvedValueOnce(
      makeDetail({
        changes: [],
        active_pr: null,
        ci_checks: [],
        published_artifacts: [],
        latest_artifact: null,
        applied_changes: { total: 0, in_main: 0, in_pr: 0, applied_today: 0 },
      }),
    );
    const view1 = renderDetail();
    expect(
      await screen.findByText('No hay Changes registrados para este repositorio.'),
    ).toBeInTheDocument();
    expect(document.querySelector('[data-container="repository-detail-empty"]')).toBeInTheDocument();
    expect(screen.getByText('Sin Pull Request activo.')).toBeInTheDocument();
    expect(screen.getByText('Sin checks de CI registrados.')).toBeInTheDocument();
    expect(screen.getByText('Sin artefactos publicados.')).toBeInTheDocument();
    view1.unmount();

    vi.mocked(projectsService.getRepositoryDetail)
      .mockRejectedValueOnce(new Error('network error'))
      .mockResolvedValueOnce(makeDetail());
    renderDetail();
    const errorBanner = await waitFor(() => {
      const el = document.querySelector('[data-container="repository-detail-error"]');
      expect(el).toBeInTheDocument();
      return el!;
    });
    expect(errorBanner.textContent).not.toContain('192.168.31.30');
    expect(screen.getByRole('link', { name: /Revisar conexión/i })).toHaveAttribute(
      'href',
      '/projects/NPF/settings',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('npf-svc-core-manager')).toBeInTheDocument();
  });

  it('renders header Abrir en Stitch safely and omits javascript: and credentialed Stitch URLs', async () => {
    // Safe URL
    vi.mocked(projectsService.getRepositoryDetail).mockResolvedValueOnce(
      makeDetail({
        name: 'npf-web-admin',
        repo_type: 'WEB',
        stitch_project_id: '3433082274676256234',
        stitch_project_url: 'https://stitch.withgoogle.com/projects/3433082274676256234',
      }),
    );
    const v1 = renderDetail('NPF', 'npf-web-admin');
    const headerLinks = await screen.findAllByRole('link', { name: /Abrir en Stitch/i });
    expect(headerLinks[0]).toHaveAttribute(
      'href',
      'https://stitch.withgoogle.com/projects/3433082274676256234',
    );
    expect(headerLinks[0]).toHaveAttribute('target', '_blank');
    expect(headerLinks[0]).toHaveAttribute('rel', 'noopener noreferrer');
    v1.unmount();

    // Unsafe URLs: javascript:, user:pass@, empty userinfo @
    for (const unsafeUrl of [
      'javascript:alert(1)',
      'https://user:pass@stitch.withgoogle.com/projects/123',
      'https://@stitch.withgoogle.com/projects/123',
    ]) {
      vi.mocked(projectsService.getRepositoryDetail).mockResolvedValueOnce(
        makeDetail({
          name: 'npf-web-admin',
          repo_type: 'WEB',
          stitch_project_id: '123',
          stitch_project_url: unsafeUrl,
        }),
      );
      const view = renderDetail('NPF', 'npf-web-admin');
      await screen.findByText('npf-web-admin');
      expect(screen.queryByRole('link', { name: /Abrir en Stitch/i })).not.toBeInTheDocument();
      expect(screen.getAllByText('URL Stitch no segura omitida').length).toBeGreaterThanOrEqual(1);
      expect(document.querySelectorAll('a[href^="javascript:"]')).toHaveLength(0);
      expect(document.querySelectorAll('a[href*="user:pass@"]')).toHaveLength(0);
      expect(document.querySelectorAll('a[href*="https://@"]')).toHaveLength(0);
      view.unmount();
    }
  });

  it('allows OWNER to copy, update and clear stitch_project_id in repository-detail-stitch-card with cache invalidation', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    vi.mocked(usersService.getMyProfile).mockResolvedValue(makeProfile('OWNER'));
    vi.mocked(projectsService.getRepositoryDetail).mockResolvedValue(
      makeDetail({
        name: 'npf-web-admin',
        repo_type: 'WEB',
        stitch_project_id: '3433082274676256234',
        stitch_project_url: 'https://stitch.withgoogle.com/projects/3433082274676256234',
      }),
    );
    const updateSpy = vi
      .spyOn(projectsService, 'updateRepository')
      .mockResolvedValueOnce({
        id: 'repo-1',
        project_id: 'proj-1',
        name: 'npf-web-admin',
        repo_type: 'WEB',
        stitch_project_id: '8842109351742091102',
        stitch_project_url: 'https://stitch.withgoogle.com/projects/8842109351742091102',
        specs_count: 1,
        specs_inventory: [],
        created_at: '2026-12-01T00:00:00Z',
      })
      .mockResolvedValueOnce({
        id: 'repo-1',
        project_id: 'proj-1',
        name: 'npf-web-admin',
        repo_type: 'WEB',
        stitch_project_id: null,
        stitch_project_url: null,
        specs_count: 1,
        specs_inventory: [],
        created_at: '2026-12-01T00:00:00Z',
      });

    const { invalidateSpy } = renderDetail('NPF', 'npf-web-admin');
    const card = (await waitFor(() => {
      const el = document.querySelector('[data-container="repository-detail-stitch-card"]');
      expect(el).toBeInTheDocument();
      return el!;
    })) as HTMLElement;

    // Copy ID
    fireEvent.click(card.querySelector('button:not([disabled])') as HTMLButtonElement);
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('3433082274676256234');
    });
    expect(card).toHaveTextContent('Copiado');

    // Save normalized projects/<id>
    const input = card.querySelector('#repo-detail-stitch-id') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'projects/8842109351742091102' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => {
      expect(updateSpy).toHaveBeenNthCalledWith(1, 'NPF', 'npf-web-admin', {
        stitch_project_id: '8842109351742091102',
      });
    });
    const keys = invalidateSpy.mock.calls.map((c) => JSON.stringify(c[0]?.queryKey));
    expect(keys).toEqual(
      expect.arrayContaining([
        '["repositories","NPF"]',
        '["repository_detail","NPF"]',
        '["project","NPF"]',
        '["projects"]',
      ]),
    );

    // Clear ID sends explicit null
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }));
    await waitFor(() => {
      expect(updateSpy).toHaveBeenNthCalledWith(2, 'NPF', 'npf-web-admin', {
        stitch_project_id: null,
      });
    });
  });

  it.each(['ARCHITECT', 'DEVELOPER', 'VIEWER'] as const)(
    'disables Stitch editing fail-closed for %s role',
    async (role) => {
      const updateSpy = vi.spyOn(projectsService, 'updateRepository');
      vi.mocked(usersService.getMyProfile).mockResolvedValueOnce(makeProfile(role));
      vi.mocked(projectsService.getRepositoryDetail).mockResolvedValueOnce(
        makeDetail({
          name: 'npf-web-admin',
          repo_type: 'WEB',
          stitch_project_id: '3433082274676256234',
          stitch_project_url: 'https://stitch.withgoogle.com/projects/3433082274676256234',
        }),
      );

      renderDetail('NPF', 'npf-web-admin');
      await waitFor(() => {
        expect(document.querySelector('#repo-detail-stitch-id')).toBeInTheDocument();
      });
      expect(document.querySelector('#repo-detail-stitch-id')).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Limpiar' })).toBeDisabled();
      expect(screen.getByRole('button', { name: /Copiar/i })).toBeEnabled();
      expect(updateSpy).not.toHaveBeenCalled();
    },
  );

  it('blocks Stitch editing when ARCHIVED or profile fails, and maps 403/409/422 errors preserving draft', async () => {
    vi.mocked(usersService.getMyProfile).mockRejectedValueOnce(new Error('boom'));
    vi.mocked(projectsService.getRepositoryDetail).mockResolvedValueOnce(
      makeDetail({ name: 'npf-web-admin', repo_type: 'WEB' }),
    );
    const errView = renderDetail('NPF', 'npf-web-admin');
    await waitFor(() => expect(document.querySelector('#repo-detail-stitch-id')).toBeDisabled());
    expect(screen.getByText(/No se pudieron verificar tus permisos/i)).toBeInTheDocument();
    errView.unmount();

    vi.mocked(projectsService.getProject).mockResolvedValueOnce(makeProject({ status: 'ARCHIVED' }));
    vi.mocked(usersService.getMyProfile).mockResolvedValueOnce(makeProfile('OWNER'));
    vi.mocked(projectsService.getRepositoryDetail).mockResolvedValueOnce(
      makeDetail({ name: 'npf-web-admin', repo_type: 'WEB' }),
    );
    const arcView = renderDetail('NPF', 'npf-web-admin');
    await waitFor(() => expect(document.querySelector('#repo-detail-stitch-id')).toBeDisabled());
    expect(
      screen.getByText(/Proyecto archivado en modo solo lectura: no se puede editar el vínculo/i),
    ).toBeInTheDocument();
    arcView.unmount();

    vi.mocked(projectsService.getProject).mockResolvedValue(makeProject());
    vi.mocked(usersService.getMyProfile).mockResolvedValue(makeProfile('OWNER'));
    vi.mocked(projectsService.getRepositoryDetail).mockResolvedValue(
      makeDetail({ name: 'npf-web-admin', repo_type: 'WEB' }),
    );
    vi.spyOn(projectsService, 'updateRepository')
      .mockRejectedValueOnce(new ApiError(403, 'FORBIDDEN', 'raw secret'))
      .mockRejectedValueOnce(new ApiError(409, 'PROJECT_ARCHIVED_READ_ONLY', 'archived'))
      .mockRejectedValueOnce(new ApiError(422, 'VALIDATION_ERROR', 'invalid'));

    renderDetail('NPF', 'npf-web-admin');
    const input = (await waitFor(() => {
      const el = document.querySelector('#repo-detail-stitch-id') as HTMLInputElement | null;
      expect(el).not.toBeNull();
      expect(el).toBeEnabled();
      return el!;
    })) as HTMLInputElement;

    fireEvent.change(input, { target: { value: '8842109351742091102' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText(/se requiere rol OWNER o Administrador/i)).toBeInTheDocument();
    expect(input.value).toBe('8842109351742091102');

    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText(/archivado en modo solo lectura/i)).toBeInTheDocument();
    expect(input.value).toBe('8842109351742091102');

    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText(/formato de stitch_project_id no es válido/i)).toBeInTheDocument();
    expect(input.value).toBe('8842109351742091102');
  });

  it('displays openspec-version-status-badge in repository-detail-header with fail-safe UNKNOWN fallback', async () => {
    vi.mocked(projectsService.getRepositoryDetail).mockResolvedValueOnce(
      makeDetail({ openspec_version: '2.4.2', openspec_version_status: 'UP_TO_DATE' }),
    );
    const v1 = renderDetail();
    const header1 = (await waitFor(() => {
      const el = document.querySelector('[data-container="repository-detail-header"]');
      expect(el).toBeInTheDocument();
      return el!;
    })) as HTMLElement;
    const badge1 = header1.querySelector(
      '[data-container="openspec-version-status-badge"]',
    ) as HTMLElement;
    expect(badge1).toHaveTextContent('OpenSpec v2.4.2 · Al día');
    expect(badge1.className).toContain('emerald');
    v1.unmount();

    vi.mocked(projectsService.getRepositoryDetail).mockResolvedValueOnce(
      makeDetail({ openspec_version: '2.3.0', openspec_version_status: 'OUTDATED' }),
    );
    const v2 = renderDetail();
    const badge2 = (await waitFor(() => {
      const el = document.querySelector(
        '[data-container="repository-detail-header"] [data-container="openspec-version-status-badge"]',
      );
      expect(el).toBeInTheDocument();
      return el!;
    })) as HTMLElement;
    expect(badge2).toHaveTextContent('OpenSpec v2.3.0 · Desactualizado');
    expect(badge2.className).toContain('amber');
    v2.unmount();

    // Legacy omitted openspec_version_status defaults fail-safe to UNKNOWN
    vi.mocked(projectsService.getRepositoryDetail).mockResolvedValueOnce(
      makeDetail({ openspec_version: '2.4.2', openspec_version_status: undefined }),
    );
    renderDetail();
    const badge3 = (await waitFor(() => {
      const el = document.querySelector(
        '[data-container="repository-detail-header"] [data-container="openspec-version-status-badge"]',
      );
      expect(el).toBeInTheDocument();
      return el!;
    })) as HTMLElement;
    expect(badge3).toHaveTextContent('OpenSpec v2.4.2 · Sin verificar');
    expect(badge3.className).toContain('slate');
  });
});
