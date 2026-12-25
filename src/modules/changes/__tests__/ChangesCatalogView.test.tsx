import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ApiError } from '../../../services/apiClient';
import { changesService } from '../../../services/changesService';
import { projectsService } from '../../../services/projectsService';
import { storiesService } from '../../../services/storiesService';
import { usersService } from '../../../services/usersService';
import {
  Change,
  PaginatedResponse,
  Project,
  ProjectRepository,
  ProjectRole,
  RepositoryMapSummaryResponse,
  Story,
  UserProfileResponse,
} from '../../../types';
import { ChangesCatalogView } from '../ChangesCatalogView';

function makeProject(status: Project['status'] = 'ACTIVE'): Project {
  return {
    id: 'proj-1',
    key: 'NPF',
    name: 'NP Factory',
    status,
    story_sequence: 32,
    epic_sequence: 2,
    progress_pct: 50,
    ungrouped_changes_count: 2,
    open_questions_count: 0,
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
  };
}

function makeProfile(role: ProjectRole = 'DEVELOPER'): UserProfileResponse {
  return {
    id: 'u-1',
    username: 'dev',
    email: 'dev@example.com',
    full_name: 'Dev User',
    primary_role: role,
    timezone: 'UTC',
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
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
  };
}

function makeRepos(): ProjectRepository[] {
  return [
    {
      id: 'repo-1',
      project_id: 'proj-1',
      name: 'npf-web-core-manager',
      repo_type: 'WEB',
      specs_count: 4,
      specs_inventory: [],
      created_at: '2026-12-20T00:00:00Z',
    },
  ];
}

function makeSummary(): RepositoryMapSummaryResponse {
  return {
    total_repositories_count: 4,
    active_repositories_count: 4,
    synced_repositories_count: 3,
    applied_changes_total: 10,
    applied_changes_in_main: 8,
    applied_changes_in_pr: 2,
    applied_changes_today: 1,
    github_status_counts: {
      CONNECTED: 3,
      SYNCING: 0,
      ERROR: 0,
      NOT_CONNECTED: 1,
    },
  };
}

function makeChange(overrides: Partial<Change>): Change {
  return {
    id: 'chg-1',
    project_id: 'proj-1',
    repository_id: 'repo-1',
    repository_name: 'npf-web-core-manager',
    key: 'NPF-32.1',
    name: 'npf-web-core-manager-npf-32-1',
    change_slug: 'npf-web-core-manager-npf-32-1',
    phase: 'READY',
    sync_state: 'SYNCED',
    origin: 'NATIVE',
    is_planning_complete: true,
    skip_specs: false,
    artifact_status: { proposal: 'done', design: 'done', specs: 'done', tasks: 'done' },
    tasks_total: 16,
    tasks_completed: 2,
    open_questions_count: 0,
    artifacts_review_summary: {
      status: 'APPROVED',
      total_count: 3,
      approved_count: 3,
      unreviewed_count: 0,
      needs_changes_count: 0,
      stale_count: 0,
      key_artifacts_approved: true,
    },
    last_pulse_at: new Date().toISOString(),
    last_agent_name: 'npf-implementer-agent',
    ...overrides,
  };
}

function renderCatalog() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ChangesCatalogView projectKey="NPF" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ChangesCatalogView', () => {
  beforeEach(() => {
    vi.spyOn(projectsService, 'getProject').mockResolvedValue(makeProject('ACTIVE'));
    vi.spyOn(projectsService, 'getRepositories').mockResolvedValue(makeRepos());
    vi.spyOn(projectsService, 'getEpics').mockResolvedValue([
      {
        id: 'e-1',
        project_id: 'proj-1',
        epic_number: 2,
        key: 'NPF-E2',
        title: 'Cockpit & Catálogo',
        color: '#4f46e5',
        status: 'OPEN',
      },
    ]);
    vi.spyOn(projectsService, 'getRepositoryMapSummary').mockResolvedValue(makeSummary());
    vi.spyOn(usersService, 'getMyProfile').mockResolvedValue(makeProfile('DEVELOPER'));
    vi.spyOn(storiesService, 'getStories').mockResolvedValue([
      {
        id: 'st-1',
        project_id: 'proj-1',
        key: 'NPF-32',
        story_number: 32,
        change_sequence: 1,
        title: 'Catálogo e inspección',
        external_refs: [],
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        position: 1,
        tasks_total: 16,
        tasks_completed: 2,
        progress_pct: 12,
        open_questions_count: 0,
        changes: [],
        created_at: '2026-12-20T00:00:00Z',
        updated_at: '2026-12-24T00:00:00Z',
      } as Story,
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders real KPIs, server-side pagination, encoded inspect links, and debounced search reset', async () => {
    const page1: PaginatedResponse<Change> = {
      items: [
        makeChange({ id: 'c-1', key: 'NPF-32.1', change_slug: 'slug-one' }),
        makeChange({
          id: 'c-2',
          key: 'npf-web-core-manager:add-foo',
          change_slug: 'add-foo',
          story_id: undefined,
        }),
      ],
      total: 45,
      limit: 20,
      offset: 0,
    };
    const page2: PaginatedResponse<Change> = {
      items: [makeChange({ id: 'c-3', key: 'NPF-32.2', change_slug: 'slug-page-2' })],
      total: 45,
      limit: 20,
      offset: 20,
    };

    const getChangesSpy = vi.spyOn(changesService, 'getChanges').mockImplementation(
      async (_ref, params) => {
        if (params?.limit === 1) {
          if (params.phase === 'APPLYING') return { items: [], total: 4, limit: 1, offset: 0 };
          if (params.phase === 'READY') return { items: [], total: 7, limit: 1, offset: 0 };
          if (params.ungrouped) return { items: [], total: 11, limit: 1, offset: 0 };
          return { items: [], total: 45, limit: 1, offset: 0 };
        }
        if (params?.offset === 20) return page2;
        return page1;
      },
    );

    const user = userEvent.setup();
    renderCatalog();

    await waitFor(() => {
      expect(screen.getByText('slug-one')).toBeInTheDocument();
    });

    // Real KPIs
    const kpis = document.querySelector('[data-container="changes-kpis"]') as HTMLElement;
    expect(within(kpis).getByText('45')).toBeInTheDocument();
    expect(within(kpis).getByText('4')).toBeInTheDocument();
    expect(within(kpis).getByText('7')).toBeInTheDocument();
    expect(within(kpis).getByText('11')).toBeInTheDocument();
    expect(within(kpis).getByText('75%')).toBeInTheDocument();
    expect(within(kpis).getByText('3/4 repos sincronizados')).toBeInTheDocument();

    // Encoded inspect link for orphan key containing colon, without quick-preview Sheet
    const inspectLinks = screen.getAllByRole('link', { name: /Inspeccionar/i });
    expect(inspectLinks[1]).toHaveAttribute(
      'href',
      '/projects/NPF/changes/npf-web-core-manager%3Aadd-foo',
    );
    expect(screen.queryByRole('button', { name: /Vista rápida/i })).toBeNull();
    expect(document.querySelector('[data-container="change-inspect-sheet"]')).toBeNull();

    // Pagination Next
    expect(screen.getByText('1–2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Siguiente/i }));
    await waitFor(() => {
      expect(screen.getByText('slug-page-2')).toBeInTheDocument();
    });

    // Search resets offset to 0 after debounce
    await user.type(screen.getByLabelText('Buscar changes'), 'auth');
    await waitFor(
      () => {
        expect(getChangesSpy).toHaveBeenCalledWith(
          'NPF',
          expect.objectContaining({ q: 'auth', offset: 0 }),
        );
      },
      { timeout: 1500 },
    );

    // Filter controls
    await user.selectOptions(screen.getByLabelText('Filtrar por fase'), 'READY');
    await user.selectOptions(screen.getByLabelText('Filtrar por origen'), 'NATIVE');
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    await waitFor(() => {
      expect(getChangesSpy).toHaveBeenCalledWith(
        'NPF',
        expect.objectContaining({ limit: 20, offset: 0 }),
      );
    });
  });

  it('groups orphan changes atomically and keeps dialog open on 409 CHANGE_ALREADY_GROUPED', async () => {
    vi.spyOn(changesService, 'getChanges').mockResolvedValue({
      items: [
        makeChange({ id: 'c-10', key: undefined, change_slug: 'orphan-a', story_id: undefined }),
        makeChange({ id: 'c-11', key: undefined, change_slug: 'orphan-b', story_id: undefined }),
      ],
      total: 2,
      limit: 20,
      offset: 0,
    });

    const createStorySpy = vi.spyOn(storiesService, 'createStory');
    const groupSpy = vi
      .spyOn(changesService, 'groupChangesIntoStory')
      .mockRejectedValueOnce(new ApiError(409, 'CHANGE_ALREADY_GROUPED', 'Already grouped'))
      .mockResolvedValueOnce({ id: 'st-99', key: 'NPF-99', title: 'Nueva agrupada' } as Story);

    const user = userEvent.setup();
    renderCatalog();

    await waitFor(() => {
      expect(screen.getByText('orphan-a')).toBeInTheDocument();
    });

    await user.click(screen.getByLabelText('Seleccionar orphan-a'));
    await user.click(screen.getByLabelText('Seleccionar orphan-b'));
    await user.click(screen.getByRole('button', { name: /Agrupar 2 en Historia/i }));

    await user.type(screen.getByLabelText('Título de la Historia'), 'Nueva historia agrupada');
    await user.click(screen.getByRole('button', { name: 'Agrupar Changes' }));

    await waitFor(() => {
      const errorBanner = document.querySelector('[data-container="group-into-story-error"]');
      expect(errorBanner).toBeInTheDocument();
      expect(errorBanner?.textContent).toContain('ya pertenecen a otra historia');
    });

    // Dialog remains open with title preserved
    expect(screen.getByLabelText('Título de la Historia')).toHaveValue('Nueva historia agrupada');

    // Retry succeeds atomically without calling createStory
    await user.click(screen.getByRole('button', { name: 'Agrupar Changes' }));
    await waitFor(() => {
      expect(groupSpy).toHaveBeenCalledTimes(2);
      expect(createStorySpy).not.toHaveBeenCalled();
    });
  });

  it('shows read-only banner and disables selection for VIEWER and ARCHIVED projects', async () => {
    vi.spyOn(changesService, 'getChanges').mockResolvedValue({
      items: [makeChange({ id: 'c-1', change_slug: 'readonly-change' })],
      total: 1,
      limit: 20,
      offset: 0,
    });
    vi.spyOn(usersService, 'getMyProfile').mockResolvedValue(makeProfile('VIEWER'));
    vi.spyOn(projectsService, 'getProject').mockResolvedValue(makeProject('ARCHIVED'));

    renderCatalog();

    await waitFor(() => {
      expect(screen.getByText('readonly-change')).toBeInTheDocument();
    });

    expect(document.querySelector('[data-container="changes-readonly-banner"]')).toBeInTheDocument();
    expect(screen.getByLabelText('Seleccionar NPF-32.1')).toBeDisabled();
  });

  it('renders empty and sanitized error states without hardcoded backend IPs', async () => {
    vi.spyOn(changesService, 'getChanges').mockRejectedValueOnce(
      new ApiError(500, 'INTERNAL', 'Crash at 192.168.31.30:8010'),
    );

    const { unmount } = renderCatalog();
    await waitFor(() => {
      const errNode = document.querySelector('[data-container="changes-error-state"]');
      expect(errNode).toBeInTheDocument();
      expect(errNode?.textContent).not.toContain('192.168.31.30');
    });
    unmount();

    vi.spyOn(changesService, 'getChanges').mockResolvedValue({
      items: [],
      total: 0,
      limit: 20,
      offset: 0,
    });
    renderCatalog();
    await waitFor(() => {
      expect(document.querySelector('[data-container="changes-empty-state"]')).toBeInTheDocument();
    });
  });
});
