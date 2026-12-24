import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ApiError } from '../../../services/apiClient';
import { projectsService } from '../../../services/projectsService';
import { questionsService } from '../../../services/questionsService';
import { usersService } from '../../../services/usersService';
import {
  OpenQuestion,
  PaginatedResponse,
  Project,
  ProjectRepository,
  QuestionSummaryResponse,
  UserProfileResponse,
} from '../../../types';
import { QuestionsInboxView } from '../QuestionsInboxView';

function makeProject(overrides?: Partial<Project>): Project {
  return {
    id: 'p-npf',
    key: 'NPF',
    name: 'NP Factory',
    workspace_path: '/workspace/np-factory',
    status: 'ACTIVE',
    story_sequence: 31,
    epic_sequence: 2,
    progress_pct: 50,
    ungrouped_changes_count: 0,
    open_questions_count: 2,
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  };
}

function makeProjectsPage(items: Project[]): PaginatedResponse<Project> {
  return { items, total: items.length, limit: 200, offset: 0 };
}

function makeRepo(name: string): ProjectRepository {
  return {
    id: `repo-${name}`,
    project_id: 'p-npf',
    name,
    repo_type: 'WEB',
    specs_count: 5,
    specs_inventory: [],
    created_at: '2026-12-20T00:00:00Z',
  };
}

function makeProfile(role: 'OWNER' | 'ARCHITECT' | 'DEVELOPER' | 'VIEWER' = 'ARCHITECT'): UserProfileResponse {
  return {
    id: 'u-1',
    username: 'atorres',
    email: 'atorres@example.com',
    full_name: 'Andrea Torres',
    primary_role: role,
    timezone: 'UTC',
    is_active: true,
    is_system_admin: false,
    notify_blocking_questions: true,
    confirm_on_design_approval: true,
    project_memberships: [
      {
        project_id: 'p-npf',
        project_key: 'NPF',
        project_name: 'NP Factory',
        project_status: 'ACTIVE',
        role,
      },
      {
        project_id: 'p-p12nt',
        project_key: 'P12NT',
        project_name: 'Proyecto 12NT',
        project_status: 'ACTIVE',
        role,
      },
    ],
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
  };
}

function makeSummary(overrides?: Partial<QuestionSummaryResponse>): QuestionSummaryResponse {
  return {
    ALL: 6,
    OPEN: 3,
    ANSWERED: 1,
    APPLIED: 1,
    DISMISSED: 1,
    ...overrides,
  };
}

function makeQuestion(overrides?: Partial<OpenQuestion>): OpenQuestion {
  return {
    id: 'q-1',
    project_id: 'p-npf',
    project_key: 'NPF',
    story_id: 's-31',
    story_key: 'NPF-31',
    change_id: 'c-31',
    change_key: 'NPF-31.1',
    repository_name: 'npf-web-core-manager',
    phase: 'DESIGN',
    question_type: 'SINGLE_SELECT',
    question_text: 'Diseño de la bandeja global',
    context: 'Contexto de prueba',
    is_blocking: true,
    options: [
      { id: 'opt_a', label: 'Usar chips', is_recommended: true },
      { id: 'opt_b', label: 'Usar dropdown' },
    ],
    status: 'OPEN',
    asked_by: 'ANTIGRAVITY',
    created_at: '2026-12-24T04:00:00Z',
    applied_files: [],
    ...overrides,
  };
}

function renderView(initialEntry = '/questions') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/questions" element={<QuestionsInboxView />} />
          <Route path="/projects/:projectKey" element={<div>Cockpit destino</div>} />
          <Route path="/" element={<div>Dashboard destino</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

  return { ...result, queryClient };
}

describe('QuestionsInboxView', () => {
  beforeEach(() => {
    vi.spyOn(projectsService, 'getProjectsPage').mockResolvedValue(
      makeProjectsPage([
        makeProject(),
        makeProject({ id: 'p-p12nt', key: 'P12NT', name: 'Proyecto 12NT', workspace_path: '/workspace/p12nt' }),
      ]),
    );
    vi.spyOn(projectsService, 'getRepositories').mockResolvedValue([
      makeRepo('npf-web-core-manager'),
      makeRepo('npf-svc-core-manager'),
    ]);
    vi.spyOn(usersService, 'getMyProfile').mockResolvedValue(makeProfile('ARCHITECT'));
    vi.spyOn(questionsService, 'getQuestionsSummary').mockResolvedValue(makeSummary());
    vi.spyOn(questionsService, 'getQuestions').mockResolvedValue([
      makeQuestion({ id: 'q-1', phase: 'DESIGN', question_text: 'Diseño de la bandeja' }),
      makeQuestion({ id: 'q-2', phase: 'SPECS', question_text: 'Contrato OpenSpec' }),
      makeQuestion({ id: 'q-3', phase: 'APPLY', question_text: 'Estrategia de despliegue' }),
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('syncs ?project=NPF&status=OPEN, displays 5 chip counters, delegates phase/q to backend without local filter notice, and resets repo on project change', async () => {
    const user = userEvent.setup();
    const { container } = renderView('/questions?project=NPF&status=OPEN');

    await waitFor(() => {
      expect(screen.getByText('Diseño de la bandeja')).toBeInTheDocument();
    });

    // Canonical containers and absence of Stitch simulation switcher
    expect(container.querySelector('[data-container="questions-view"]')).not.toBeNull();
    expect(container.querySelector('[data-container="questions-header"]')).not.toBeNull();
    expect(container.querySelector('[data-container="questions-inbox"]')).not.toBeNull();
    expect(container.querySelector('[data-container="questions-filter-bar"]')).not.toBeNull();
    expect(container.querySelector('[data-container="questions-cards-list"]')).not.toBeNull();
    expect(container.querySelector('[data-container="question-card"]')).not.toBeNull();
    expect(container.querySelector('[data-container="question-answer-form"]')).not.toBeNull();
    expect(screen.queryByText('Error red')).toBeNull();

    // Server calls
    expect(projectsService.getProjectsPage).toHaveBeenCalledWith({ limit: 200 });
    expect(projectsService.getRepositories).toHaveBeenCalledWith('NPF');
    expect(questionsService.getQuestions).toHaveBeenCalledWith({
      status: 'OPEN',
      project_key: 'NPF',
    });
    expect(questionsService.getQuestionsSummary).toHaveBeenCalledWith({
      project_key: 'NPF',
    });

    // 5 chip counters
    const filterBar = container.querySelector('[data-container="questions-filter-bar"]') as HTMLElement;
    expect(within(filterBar).getByRole('button', { name: /Todas\s*6/i })).toBeInTheDocument();
    expect(within(filterBar).getByRole('button', { name: /Pendientes \(OPEN\)\s*3/i })).toBeInTheDocument();
    expect(within(filterBar).getByRole('button', { name: /Por aplicar \(ANSWERED\)\s*1/i })).toBeInTheDocument();
    expect(within(filterBar).getByRole('button', { name: /Aplicadas \(APPLIED\)\s*1/i })).toBeInTheDocument();
    expect(within(filterBar).getByRole('button', { name: /Descartadas \(DISMISSED\)\s*1/i })).toBeInTheDocument();

    // Header back link
    expect(screen.getByRole('link', { name: /Volver al Cockpit/i })).toHaveAttribute(
      'href',
      '/projects/NPF',
    );

    // Select repository then switch project -> repo clears
    const repoSelect = screen.getByLabelText('Filtrar por repositorio') as HTMLSelectElement;
    await user.selectOptions(repoSelect, 'npf-web-core-manager');
    await waitFor(() => {
      expect(questionsService.getQuestions).toHaveBeenLastCalledWith({
        status: 'OPEN',
        project_key: 'NPF',
        repository_name: 'npf-web-core-manager',
      });
    });

    const projectSelect = screen.getByLabelText('Filtrar por proyecto') as HTMLSelectElement;
    await user.selectOptions(projectSelect, 'P12NT');
    await waitFor(() => {
      const updatedRepoSelect = screen.getByLabelText('Filtrar por repositorio') as HTMLSelectElement;
      expect(updatedRepoSelect.value).toBe('');
      expect(questionsService.getQuestions).toHaveBeenLastCalledWith({
        status: 'OPEN',
        project_key: 'P12NT',
      });
    });

    // Server-side phase + search filtering sends both phase and trimmed q to /questions and /questions/summary
    await user.selectOptions(screen.getByLabelText('Filtrar por fase'), 'DESIGN');
    fireEvent.change(screen.getByLabelText('Buscar preguntas'), {
      target: { value: '  specs/ui/spec.md  ' },
    });

    await waitFor(() => {
      expect(questionsService.getQuestions).toHaveBeenLastCalledWith({
        status: 'OPEN',
        project_key: 'P12NT',
        phase: 'DESIGN',
        q: 'specs/ui/spec.md',
      });
      expect(questionsService.getQuestionsSummary).toHaveBeenLastCalledWith({
        project_key: 'P12NT',
        phase: 'DESIGN',
        q: 'specs/ui/spec.md',
      });
    });

    // Renders server rows verbatim without local filtering or local filter notice
    await waitFor(() => {
      expect(screen.getByText('Diseño de la bandeja')).toBeInTheDocument();
      expect(screen.getByText('Contrato OpenSpec')).toBeInTheDocument();
    });
    expect(screen.queryByText(/filtrado local por fase\/búsqueda/i)).toBeNull();

    // Selecting phase=ALL and blank search omits phase and q from both requests
    await user.selectOptions(screen.getByLabelText('Filtrar por fase'), 'ALL');
    fireEvent.change(screen.getByLabelText('Buscar preguntas'), {
      target: { value: '   ' },
    });
    await waitFor(() => {
      expect(questionsService.getQuestions).toHaveBeenLastCalledWith({
        status: 'OPEN',
        project_key: 'P12NT',
      });
      expect(questionsService.getQuestionsSummary).toHaveBeenLastCalledWith({
        project_key: 'P12NT',
      });
      expect(screen.getByRole('button', { name: 'Limpiar filtros' })).toBeInTheDocument();
    });

    // Clear filters resets to ALL
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    await waitFor(() => {
      expect(questionsService.getQuestions).toHaveBeenLastCalledWith({});
    });
  });

  it('invalidates all related caches after answering a question', async () => {
    const user = userEvent.setup();
    vi.spyOn(questionsService, 'answerQuestion').mockResolvedValue(
      makeQuestion({ status: 'ANSWERED' }),
    );
    const { queryClient } = renderView('/questions?project=NPF&status=OPEN');
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    await waitFor(() => {
      expect(screen.getByText('Diseño de la bandeja')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: 'Enviar Respuesta' })[0]);

    await waitFor(() => {
      expect(questionsService.answerQuestion).toHaveBeenCalledWith('q-1', {
        selected_options: ['opt_a'],
        answer_text: '',
      });
    });

    const invalidatedKeys = invalidateSpy.mock.calls.map(([arg]) => (arg as { queryKey?: string[] })?.queryKey);
    expect(invalidatedKeys).toContainEqual(['questions']);
    expect(invalidatedKeys).toContainEqual(['stories']);
    expect(invalidatedKeys).toContainEqual(['changes']);
    expect(invalidatedKeys).toContainEqual(['projects']);
    expect(invalidatedKeys).toContainEqual(['projects_summary']);
    expect(invalidatedKeys).toContainEqual(['project_dashboard']);
  });

  it('sends answer_source HUMAN_WEB in HTTP PATCH body when answering through QuestionsInboxView', async () => {
    const user = userEvent.setup();
    vi.restoreAllMocks();
    const originalFetch = globalThis.fetch;
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/projects?')) {
        return new Response(JSON.stringify(makeProjectsPage([makeProject()])), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/repositories')) {
        return new Response(JSON.stringify([makeRepo('npf-web-core-manager')]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/users/me')) {
        return new Response(JSON.stringify(makeProfile('ARCHITECT')), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/questions/summary')) {
        return new Response(JSON.stringify(makeSummary()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/questions/q-1/answer') && init?.method === 'PATCH') {
        return new Response(
          JSON.stringify(makeQuestion({ status: 'ANSWERED', answer_source: 'HUMAN_WEB' })),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/questions')) {
        return new Response(JSON.stringify([makeQuestion({ id: 'q-1', question_text: 'Pregunta HTTP' })]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    try {
      renderView('/questions?project=NPF&status=OPEN');
      await waitFor(() => {
        expect(screen.getByText('Pregunta HTTP')).toBeInTheDocument();
      });

      await user.click(screen.getByRole('button', { name: 'Enviar Respuesta' }));
      await waitFor(() => {
        const answerCall = fetchMock.mock.calls.find(
          ([url, init]) => String(url).includes('/questions/q-1/answer') && init?.method === 'PATCH',
        );
        expect(answerCall).toBeDefined();
        expect(JSON.parse(String(answerCall![1]?.body))).toEqual({
          selected_options: ['opt_a'],
          answer_text: '',
          answer_source: 'HUMAN_WEB',
        });
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('shows readonly banner and disables form for VIEWER, DEVELOPER, profile error, and ARCHIVED project', async () => {
    vi.spyOn(usersService, 'getMyProfile').mockResolvedValue(makeProfile('VIEWER'));
    const { container, unmount } = renderView('/questions?project=NPF&status=OPEN');
    await waitFor(() => {
      expect(container.querySelector('[data-container="questions-readonly-banner"]')).not.toBeNull();
    });
    expect(screen.getAllByRole('button', { name: 'Enviar Respuesta' })[0]).toBeDisabled();
    unmount();

    vi.spyOn(usersService, 'getMyProfile').mockResolvedValue(makeProfile('DEVELOPER'));
    const dev = renderView('/questions?project=NPF&status=OPEN');
    await waitFor(() => {
      expect(dev.container.querySelector('[data-container="questions-readonly-banner"]')).not.toBeNull();
    });
    expect(screen.getAllByRole('button', { name: 'Enviar Respuesta' })[0]).toBeDisabled();
    dev.unmount();

    vi.spyOn(usersService, 'getMyProfile').mockRejectedValue(
      new ApiError(500, 'INTERNAL', 'profile down'),
    );
    const errProf = renderView('/questions?project=NPF&status=OPEN');
    await waitFor(() => {
      expect(errProf.container.querySelector('[data-container="questions-readonly-banner"]')).not.toBeNull();
    });
    expect(screen.getAllByRole('button', { name: 'Enviar Respuesta' })[0]).toBeDisabled();
    errProf.unmount();

    vi.spyOn(usersService, 'getMyProfile').mockResolvedValue(makeProfile('ARCHITECT'));
    vi.spyOn(projectsService, 'getProjectsPage').mockResolvedValue(
      makeProjectsPage([makeProject({ status: 'ARCHIVED' })]),
    );
    const archived = renderView('/questions?project=NPF&status=OPEN');
    await waitFor(() => {
      const banner = archived.container.querySelector('[data-container="questions-readonly-banner"]');
      expect(banner).not.toBeNull();
      expect(banner).toHaveTextContent(/archivado/i);
    });
    expect(screen.getAllByRole('button', { name: 'Enviar Respuesta' })[0]).toBeDisabled();
  });

  it('renders loading, global empty, filtered empty, and sanitized error states with retry', async () => {
    const user = userEvent.setup();
    vi.spyOn(questionsService, 'getQuestions').mockReturnValue(new Promise(() => {}));
    const loading = renderView('/questions');
    expect(loading.container.querySelector('[data-container="questions-loading-state"]')).not.toBeNull();
    loading.unmount();

    vi.spyOn(questionsService, 'getQuestions').mockResolvedValue([]);
    vi.spyOn(questionsService, 'getQuestionsSummary').mockResolvedValue(
      makeSummary({ ALL: 0, OPEN: 0, ANSWERED: 0, APPLIED: 0, DISMISSED: 0 }),
    );
    const emptyGlobal = renderView('/questions');
    await waitFor(() => {
      expect(emptyGlobal.container.querySelector('[data-container="questions-empty-state"]')).not.toBeNull();
    });
    expect(screen.getByRole('button', { name: /Comprobar de nuevo/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ir al Dashboard/i })).toHaveAttribute('href', '/');
    emptyGlobal.unmount();

    const getQuestionsSpy = vi
      .spyOn(questionsService, 'getQuestions')
      .mockRejectedValue(new TypeError('Failed to fetch 192.168.31.30:8010'));
    const errView = renderView('/questions?project=NPF&status=OPEN');
    await waitFor(() => {
      const errorBox = errView.container.querySelector('[data-container="questions-error-state"]');
      expect(errorBox).not.toBeNull();
      expect(errorBox).not.toHaveTextContent('192.168.31.30:8010');
    });

    getQuestionsSpy.mockResolvedValue([makeQuestion()]);
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => {
      expect(screen.getByText('Diseño de la bandeja global')).toBeInTheDocument();
    });
  });

  it('renders sanitized questions-error-state on HTTP 422 VALIDATION_ERROR', async () => {
    vi.spyOn(questionsService, 'getQuestions').mockRejectedValue(
      new ApiError(422, 'VALIDATION_ERROR', 'invalid phase raw trace detail'),
    );

    const { container } = renderView('/questions?project=NPF&status=OPEN');
    await waitFor(() => {
      const errorBox = container.querySelector('[data-container="questions-error-state"]');
      expect(errorBox).not.toBeNull();
      expect(errorBox).toHaveTextContent(
        'Los filtros seleccionados no son válidos. Ajusta los criterios e intenta nuevamente.',
      );
      expect(errorBox).not.toHaveTextContent('raw trace detail');
      expect(within(errorBox as HTMLElement).getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    });
  });
});
