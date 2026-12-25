import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../services/apiClient';
import { changesService } from '../../../services/changesService';
import { projectsService } from '../../../services/projectsService';
import { questionsService } from '../../../services/questionsService';
import { storiesService } from '../../../services/storiesService';
import { usersService } from '../../../services/usersService';
import { Epic, Project, ProjectRepository, Story, UserProfileResponse } from '../../../types';
import { BoardView } from '../BoardView';

function makeProject(overrides?: Partial<Project>): Project {
  return {
    id: 'proj-1',
    key: 'NPF',
    name: 'NP Factory',
    status: 'ACTIVE',
    story_sequence: 30,
    epic_sequence: 2,
    progress_pct: 50,
    ungrouped_changes_count: 0,
    open_questions_count: 2,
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

function makeEpics(): Epic[] {
  return [
    {
      id: 'epic-2',
      project_id: 'proj-1',
      epic_number: 2,
      key: 'NPF-E2',
      title: 'Enriquecimiento Core y Kanban',
      color: '#6366f1',
      status: 'OPEN',
    },
  ];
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
      created_at: '2026-12-01T00:00:00Z',
    },
  ];
}

function makeStory(overrides?: Partial<Story>): Story {
  return {
    id: 'story-30',
    project_id: 'proj-1',
    key: 'NPF-30',
    story_number: 30,
    change_sequence: 1,
    title: 'Tablero Kanban 7 etapas',
    external_refs: ['HU-030', 'RF-014'],
    status: 'BACKLOG',
    pipeline_stage: 'PLANNING',
    priority: 'HIGH',
    position: 1,
    tasks_total: 4,
    tasks_completed: 2,
    progress_pct: 50,
    open_questions_count: 1,
    changes: [],
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  };
}

const LocationProbe: React.FC = () => {
  const location = useLocation();
  return <div data-testid="location-probe">{`${location.pathname}${location.search}`}</div>;
};

function renderBoardView() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/projects/NPF/kanban']}>
        <Routes>
          <Route
            path="/projects/:projectKey/kanban"
            element={
              <>
                <BoardView projectKey="NPF" />
                <LocationProbe />
              </>
            }
          />
          <Route path="/projects/:projectKey/stories/:storyRef" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('BoardView', () => {
  beforeEach(() => {
    vi.spyOn(projectsService, 'getProject').mockResolvedValue(makeProject());
    vi.spyOn(projectsService, 'getEpics').mockResolvedValue(makeEpics());
    vi.spyOn(projectsService, 'getRepositories').mockResolvedValue(makeRepos());
    vi.spyOn(usersService, 'getMyProfile').mockResolvedValue(makeProfile('DEVELOPER'));
    vi.spyOn(storiesService, 'getStories').mockResolvedValue([makeStory()]);
    vi.spyOn(storiesService, 'getStory').mockResolvedValue(makeStory());
    vi.spyOn(storiesService, 'getStoryLogs').mockResolvedValue([]);
    vi.spyOn(questionsService, 'getQuestions').mockResolvedValue([]);
    vi.spyOn(changesService, 'getChange').mockResolvedValue(makeStory().changes[0]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('sends all 6 filters with limit=500 and debounce, delegates external_ref and has_open_questions to backend without client fallback, and clears filters', async () => {
    const storyMatch = makeStory({
      id: 'story-match',
      key: 'NPF-30',
      title: 'Título diferente del backend',
      external_refs: ['HU-030'],
    });
    const storyServerOnly = makeStory({
      id: 'story-other',
      key: 'NPF-31',
      title: 'Otra historia devuelta por servidor',
      external_refs: ['BUG-99'],
    });

    const getStoriesSpy = vi
      .spyOn(storiesService, 'getStories')
      .mockResolvedValue([storyMatch, storyServerOnly]);

    renderBoardView();

    await waitFor(() => {
      expect(screen.getByText('NPF-30')).toBeInTheDocument();
      expect(screen.getByText('NPF-31')).toBeInTheDocument();
    });

    expect(getStoriesSpy).toHaveBeenCalledWith('NPF', { limit: 500 });

    const externalRefInput = screen.getByLabelText('Filtrar por referencia externa');
    expect(externalRefInput.getAttribute('title')).toMatch(/SQL/i);
    expect(externalRefInput.getAttribute('title')).not.toMatch(/respaldo local|JSONB/i);

    fireEvent.change(screen.getByLabelText('Filtrar por épica'), { target: { value: 'NPF-E2' } });
    fireEvent.change(screen.getByLabelText('Filtrar por repositorio'), {
      target: { value: 'npf-web-core-manager' },
    });
    fireEvent.change(screen.getByLabelText('Filtrar por prioridad'), { target: { value: 'HIGH' } });
    fireEvent.click(screen.getByLabelText('Solo con preguntas abiertas'));
    fireEvent.change(screen.getByLabelText('Buscar historias por clave o título'), {
      target: { value: 'webhook' },
    });
    fireEvent.change(externalRefInput, {
      target: { value: 'hu-030' },
    });

    await waitFor(() => {
      expect(getStoriesSpy).toHaveBeenCalledWith('NPF', {
        limit: 500,
        q: 'webhook',
        epic_ref: 'NPF-E2',
        repository_name: 'npf-web-core-manager',
        priority: 'HIGH',
        external_ref: 'hu-030',
        has_open_questions: true,
      });
    });

    // Renders exactly what the backend returns with no client-side fallback on `q` or `external_ref`.
    expect(screen.getByText('NPF-30')).toBeInTheDocument();
    expect(screen.getByText('NPF-31')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Limpiar filtros/i }));

    await waitFor(() => {
      expect(getStoriesSpy).toHaveBeenLastCalledWith('NPF', { limit: 500 });
      expect(screen.getByText('NPF-31')).toBeInTheDocument();
    });
  });

  it('shows board-loading-state skeleton while preserving header and toolbar', () => {
    vi.spyOn(storiesService, 'getStories').mockReturnValue(new Promise(() => {}));

    const { container } = renderBoardView();

    expect(container.querySelector('[data-container="board-header"]')).not.toBeNull();
    expect(container.querySelector('[data-container="board-filter-toolbar"]')).not.toBeNull();
    const loading = container.querySelector('[data-container="board-loading-state"]');
    expect(loading).not.toBeNull();
  });

  it('shows board-error-state with sanitized message and triggers retry', async () => {
    const getStoriesSpy = vi
      .spyOn(storiesService, 'getStories')
      .mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'Traceback secret=top'))
      .mockResolvedValueOnce([makeStory()]);

    const { container } = renderBoardView();

    const errBanner = await waitFor(() => {
      const el = container.querySelector('[data-container="board-error-state"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });

    expect(errBanner.textContent).not.toMatch(/Traceback|secret=top/i);
    fireEvent.click(within(errBanner).getByRole('button', { name: /Reintentar/i }));

    await waitFor(() => {
      expect(getStoriesSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByText('NPF-30')).toBeInTheDocument();
    });
  });

  it('distinguishes global and filtered board-empty-state and reports CANCELLED stories chip', async () => {
    const getStoriesSpy = vi.spyOn(storiesService, 'getStories').mockResolvedValueOnce([]);

    const { container, unmount } = renderBoardView();

    const emptyGlobal = await waitFor(() => {
      const el = container.querySelector('[data-container="board-empty-state"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(within(emptyGlobal).getByText(/Aún no hay historias/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(within(emptyGlobal).getByRole('button', { name: /Nueva Historia/i })).toBeInTheDocument();
    });

    // Trigger filtered empty state
    getStoriesSpy.mockResolvedValueOnce([]);
    fireEvent.change(screen.getByLabelText('Filtrar por prioridad'), { target: { value: 'CRITICAL' } });
    await waitFor(() => {
      expect(within(emptyGlobal).getByText(/Sin historias que coincidan con los filtros/i)).toBeInTheDocument();
      expect(within(emptyGlobal).getByRole('button', { name: /Limpiar filtros/i })).toBeInTheDocument();
    });
    unmount();

    // Now test CANCELLED indicator outside the 7 columns
    vi.spyOn(storiesService, 'getStories').mockResolvedValue([
      makeStory({ id: 's-active', key: 'NPF-30', pipeline_stage: 'APPLYING' }),
      makeStory({ id: 's-cancel', key: 'NPF-99', pipeline_stage: 'CANCELLED', status: 'CANCELLED' }),
    ]);

    renderBoardView();
    await waitFor(() => {
      expect(screen.getByText('NPF-30')).toBeInTheDocument();
      expect(screen.getByText('1 cancelada fuera del tablero')).toBeInTheDocument();
    });
    expect(screen.queryByText('NPF-99')).not.toBeInTheDocument();
  });

  it('enforces fail-closed RBAC for VIEWER, profile error, and ARCHIVED project', async () => {
    // 1. VIEWER
    vi.spyOn(usersService, 'getMyProfile').mockResolvedValueOnce(makeProfile('VIEWER'));
    const view1 = renderBoardView();
    await waitFor(() => {
      expect(view1.container.querySelector('[data-container="board-readonly-banner"]')).not.toBeNull();
    });
    expect(screen.getByRole('button', { name: /Nueva Historia/i })).toBeDisabled();
    view1.unmount();

    // 2. Profile error
    vi.spyOn(usersService, 'getMyProfile').mockRejectedValueOnce(new ApiError(500, 'HTTP_ERROR', 'boom'));
    const view2 = renderBoardView();
    await waitFor(() => {
      expect(view2.container.querySelector('[data-container="board-readonly-banner"]')).not.toBeNull();
    });
    expect(screen.getByRole('button', { name: /Nueva Historia/i })).toBeDisabled();
    view2.unmount();

    // 3. ARCHIVED project even for system admin
    vi.spyOn(projectsService, 'getProject').mockResolvedValueOnce(makeProject({ status: 'ARCHIVED' }));
    vi.spyOn(usersService, 'getMyProfile').mockResolvedValueOnce(makeProfile('OWNER', true));
    const view3 = renderBoardView();
    await waitFor(() => {
      expect(view3.container.querySelector('[data-container="board-readonly-banner"]')).not.toBeNull();
      expect(view3.container.querySelector('[data-container="board-readonly-banner"]')?.textContent).toMatch(/archivado/i);
    });
    expect(screen.getByRole('button', { name: /Nueva Historia/i })).toBeDisabled();
  });

  it('creates story with deduplicated external_refs, resets form, and surfaces sanitized errors (403/409/422/network) in board-new-story-error', async () => {
    const createStorySpy = vi
      .spyOn(storiesService, 'createStory')
      .mockRejectedValueOnce(new ApiError(403, 'FORBIDDEN', 'raw forbidden detail'))
      .mockRejectedValueOnce(new ApiError(409, 'PROJECT_ARCHIVED_READ_ONLY', 'raw secret detail'))
      .mockRejectedValueOnce(new ApiError(422, 'VALIDATION_ERROR', 'raw validation trace'))
      .mockRejectedValueOnce(new TypeError('Failed to fetch secret-host'))
      .mockResolvedValueOnce(makeStory({ id: 'story-new', key: 'NPF-31' }));

    const { container } = renderBoardView();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Nueva Historia/i })).not.toBeDisabled();
    });

    fireEvent.click(screen.getByRole('button', { name: /Nueva Historia/i }));
    const dialog = container.querySelector('[data-container="new-story-dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();

    fireEvent.change(within(dialog).getByLabelText(/Título/i), {
      target: { value: 'Historia con refs' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Referencias externas/i), {
      target: { value: 'HU-030, RF-014, HU-030' },
    });

    // 403
    fireEvent.click(within(dialog).getByRole('button', { name: /Crear Historia/i }));
    await waitFor(() => {
      const errEl = within(dialog).getByRole('alert');
      expect(errEl).toHaveAttribute('data-container', 'board-new-story-error');
      expect(errEl.textContent).toMatch(/permisos/i);
      expect(errEl.textContent).not.toMatch(/raw forbidden detail/i);
    });

    // 409
    fireEvent.click(within(dialog).getByRole('button', { name: /Crear Historia/i }));
    await waitFor(() => {
      const errEl = within(dialog).getByRole('alert');
      expect(errEl.textContent).toMatch(/archivado/i);
      expect(errEl.textContent).not.toMatch(/raw secret detail/i);
    });

    // 422
    fireEvent.click(within(dialog).getByRole('button', { name: /Crear Historia/i }));
    await waitFor(() => {
      const errEl = within(dialog).getByRole('alert');
      expect(errEl.textContent).toMatch(/no son válidos/i);
      expect(errEl.textContent).not.toMatch(/raw validation trace/i);
    });

    // Network error
    fireEvent.click(within(dialog).getByRole('button', { name: /Crear Historia/i }));
    await waitFor(() => {
      const errEl = within(dialog).getByRole('alert');
      expect(errEl.textContent).toMatch(/conectar con el servidor/i);
      expect(errEl.textContent).not.toMatch(/secret-host/i);
    });

    // Retry submit succeeds and closes dialog
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: /Crear Historia/i }));
    });

    await waitFor(() => {
      expect(createStorySpy).toHaveBeenLastCalledWith('NPF', {
        title: 'Historia con refs',
        description: undefined,
        acceptance_criteria: undefined,
        priority: 'MEDIUM',
        epic_ref: undefined,
        external_refs: ['HU-030', 'RF-014'],
        target_repositories: [],
      });
      expect(container.querySelector('[data-container="new-story-dialog"]')).toBeNull();
    });

    // Reopen and verify form was reset
    fireEvent.click(screen.getByRole('button', { name: /Nueva Historia/i }));
    const reopened = container.querySelector('[data-container="new-story-dialog"]') as HTMLElement;
    expect((within(reopened).getByLabelText(/Título/i) as HTMLInputElement).value).toBe('');
    expect((within(reopened).getByLabelText(/Referencias externas/i) as HTMLInputElement).value).toBe('');
    expect(reopened.querySelector('[data-container="board-new-story-error"]')).toBeNull();
  });

  it('navigates to dedicated StoryDetailView route on click, Enter, and Space without mounting StoryDetailSheet', async () => {
    const first = renderBoardView();

    const card = await waitFor(() =>
      screen.getByRole('button', { name: /Abrir detalle de historia NPF-30/i }),
    );
    fireEvent.click(card);

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/projects/NPF/stories/NPF-30');
      expect(document.querySelector('[data-container="story-detail-sheet"]')).toBeNull();
    });
    first.unmount();

    const second = renderBoardView();
    const cardEnter = await waitFor(() =>
      screen.getByRole('button', { name: /Abrir detalle de historia NPF-30/i }),
    );
    fireEvent.keyDown(cardEnter, { key: 'Enter' });
    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/projects/NPF/stories/NPF-30');
    });
    second.unmount();

    renderBoardView();
    const cardSpace = await waitFor(() =>
      screen.getByRole('button', { name: /Abrir detalle de historia NPF-30/i }),
    );
    fireEvent.keyDown(cardSpace, { key: ' ' });
    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/projects/NPF/stories/NPF-30');
    });
  });
});
