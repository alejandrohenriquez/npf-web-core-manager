import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ApiError } from '../../../services/apiClient';
import { changesService } from '../../../services/changesService';
import { projectsService } from '../../../services/projectsService';
import { questionsService } from '../../../services/questionsService';
import { storiesService } from '../../../services/storiesService';
import { usersService } from '../../../services/usersService';
import {
  Change,
  OpenQuestion,
  Project,
  ProjectRole,
  Story,
  UserProfileResponse,
} from '../../../types';
import { ProjectOperationsDashboard } from '../../projects/ProjectOperationsDashboard';
import { StoryDetailView } from '../StoryDetailView';

function makeProject(status: Project['status'] = 'ACTIVE'): Project {
  return {
    id: 'proj-1',
    key: 'NPF',
    name: 'NP Factory',
    status,
    story_sequence: 32,
    epic_sequence: 2,
    progress_pct: 50,
    ungrouped_changes_count: 0,
    open_questions_count: 1,
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
  };
}

function makeProfile(role: ProjectRole = 'ARCHITECT'): UserProfileResponse {
  return {
    id: 'u-1',
    username: 'ana',
    email: 'ana@example.com',
    full_name: 'Ana Arquitecta',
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

function makeChange(): Change {
  return {
    id: 'chg-1',
    project_id: 'proj-1',
    story_id: 'st-32',
    repository_id: 'repo-1',
    repository_name: 'npf-web-core-manager',
    key: 'NPF-32.1',
    name: 'npf-web-core-manager-npf-32-1',
    change_slug: 'npf-web-core-manager-npf-32-1',
    phase: 'APPLYING',
    sync_state: 'SYNCED',
    origin: 'NATIVE',
    is_planning_complete: true,
    skip_specs: false,
    artifact_status: { proposal: 'done', design: 'done', specs: 'done', tasks: 'pending' },
    tasks_total: 16,
    tasks_completed: 4,
    open_questions_count: 1,
    artifacts: [
      {
        id: 'art-1',
        change_id: 'chg-1',
        artifact_id: 'design',
        rel_path: 'design.md',
        content: '# Design',
        source_sha256: '1234567890abcdef',
        review_status: 'UNREVIEWED',
        synced_at: '2026-12-24T00:00:00Z',
      },
    ],
    tasks: [],
  };
}

function makeStory(): Story {
  const ch = makeChange();
  return {
    id: 'st-32',
    project_id: 'proj-1',
    key: 'NPF-32',
    story_number: 32,
    change_sequence: 1,
    title: 'Catálogo e inspección de Changes',
    description: 'Descripción visible sin colapsar.',
    acceptance_criteria: 'GIVEN vista dedicada WHEN carga THEN muestra split OD-14.',
    epic: {
      id: 'ep-2',
      project_id: 'proj-1',
      epic_number: 2,
      key: 'NPF-E2',
      title: 'Cockpit & Catálogo',
      color: '#4f46e5',
      status: 'OPEN',
    },
    external_refs: ['HU-32'],
    status: 'IN_PROGRESS',
    pipeline_stage: 'APPLYING',
    priority: 'HIGH',
    position: 1,
    tasks_total: 16,
    tasks_completed: 4,
    progress_pct: 25,
    open_questions_count: 1,
    dependencies_total: 1,
    dependencies_closed_count: 1,
    pending_dependencies_count: 0,
    depends_on: [
      {
        id: 'st-30',
        key: 'NPF-30',
        title: 'Base de datos',
        status: 'DONE',
        is_closed: true,
        is_pending: false,
      },
    ],
    changes: [ch],
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
  };
}

function makeQuestion(): OpenQuestion {
  return {
    id: 'q-32',
    project_key: 'NPF',
    story_key: 'NPF-32',
    change_key: 'NPF-32.1',
    repository_name: 'npf-web-core-manager',
    phase: 'DESIGN',
    question_type: 'FREE_TEXT',
    question_text: '¿Confirmar ruta dedicada?',
    is_blocking: true,
    options: [],
    status: 'ANSWERED',
    answer_text: 'Sí, usar /stories/:storyRef',
    answer_source: 'HUMAN_WEB',
    asked_by: 'ANTIGRAVITY',
    created_at: '2026-12-24T00:00:00Z',
    applied_files: [],
  };
}

function renderStoryRoute(initialEntry = '/projects/NPF/stories/NPF-32') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route
            path="/projects/:projectKey"
            element={<ProjectOperationsDashboard projectKey="NPF" />}
          />
          <Route path="/projects/:projectKey/stories/:storyRef" element={<StoryDetailView />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('StoryDetailView', () => {
  beforeEach(() => {
    vi.spyOn(projectsService, 'getProject').mockResolvedValue(makeProject('ACTIVE'));
    vi.spyOn(usersService, 'getMyProfile').mockResolvedValue(makeProfile('ARCHITECT'));
    vi.spyOn(storiesService, 'getStory').mockResolvedValue(makeStory());
    vi.spyOn(storiesService, 'getStoryLogs').mockResolvedValue([]);
    vi.spyOn(questionsService, 'getQuestions').mockResolvedValue([makeQuestion()]);
    vi.spyOn(changesService, 'getChange').mockResolvedValue(makeChange());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders OD-14 split view, header links, 4 KPIs, visible description/criteria, linked dependency & change cards, 4 tabs, and rel_path-first artifact review', async () => {
    const requestSpy = vi.spyOn(changesService, 'requestArtifactChanges').mockResolvedValue({
      ...makeChange().artifacts![0],
      review_status: 'NEEDS_CHANGES',
    });

    const user = userEvent.setup();
    renderStoryRoute();

    const view = (await waitFor(() => {
      const el = document.querySelector('[data-container="story-detail-sheet"]');
      expect(el).not.toBeNull();
      return document.querySelector('[data-container="story-detail-view"]');
    })) as HTMLElement;

    const header = view.querySelector('[data-container="story-detail-header"]') as HTMLElement;
    expect(header).toBeInTheDocument();
    expect(within(header).getByRole('link', { name: 'Cockpit' })).toHaveAttribute(
      'href',
      '/projects/NPF',
    );
    expect(within(header).getByRole('link', { name: 'Kanban' })).toHaveAttribute(
      'href',
      '/projects/NPF/kanban',
    );
    expect(within(header).getByRole('link', { name: 'Changes' })).toHaveAttribute(
      'href',
      '/projects/NPF/changes',
    );

    const kpis = view.querySelector('[data-container="story-detail-kpis"]') as HTMLElement;
    expect(within(kpis).getByText('25%')).toBeInTheDocument();
    expect(within(kpis).getByText('1/1')).toBeInTheDocument();

    const split = view.querySelector('[data-container="story-detail-sheet"]') as HTMLElement;
    expect(split).toBeInTheDocument();
    expect(within(split).getByText('Descripción visible sin colapsar.')).toBeInTheDocument();
    expect(
      within(split).getByText('GIVEN vista dedicada WHEN carga THEN muestra split OD-14.'),
    ).toBeInTheDocument();
    expect(within(split).getByRole('link', { name: /NPF-30/i })).toHaveAttribute(
      'href',
      '/projects/NPF/stories/NPF-30',
    );

    const linked = view.querySelector('[data-container="story-linked-changes"]') as HTMLElement;
    expect(within(linked).getByText('Proposal: ✓')).toBeInTheDocument();
    expect(within(linked).getByText('Design: ✓')).toBeInTheDocument();
    expect(within(linked).getByText('Specs: ✓')).toBeInTheDocument();
    expect(within(linked).getByRole('link', { name: 'NPF-32.1' })).toHaveAttribute(
      'href',
      '/projects/NPF/changes/NPF-32.1',
    );
    expect(within(linked).getByRole('link', { name: /npf-web-core-manager/i })).toHaveAttribute(
      'href',
      '/projects/NPF/repositories/npf-web-core-manager',
    );
    expect(within(linked).getByRole('link', { name: /Inspeccionar/i })).toHaveAttribute(
      'href',
      '/projects/NPF/changes/NPF-32.1',
    );

    // Tab: Visor de Artefactos OpenSpec
    await user.click(screen.getByRole('button', { name: /Visor de Artefactos OpenSpec/i }));
    await waitFor(() => {
      expect(document.querySelector('[data-container="openspec-artifact-viewer"]')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Solicitar cambios/i })).not.toBeDisabled();
    });

    await user.click(screen.getByRole('button', { name: /Solicitar cambios/i }));
    const dialog = document.querySelector(
      '[data-container="request-changes-dialog"]',
    ) as HTMLElement;
    await user.type(within(dialog).getByLabelText(/Motivo/i), 'Ajustar tabla');
    await user.click(within(dialog).getByRole('button', { name: 'Solicitar cambios' }));

    await waitFor(() => {
      expect(requestSpy).toHaveBeenCalledWith('NPF-32.1', 'design.md', {
        reason: 'Ajustar tabla',
      });
    });

    // Tab: Preguntas (question-answer-source-badge)
    await user.click(screen.getByRole('button', { name: /Preguntas/i }));
    await user.click(await screen.findByRole('button', { name: /Por aplicar \(ANSWERED\)/i }));
    await waitFor(() => {
      expect(
        document.querySelector('[data-container="question-answer-source-badge"]'),
      ).toHaveTextContent('Origen: Web (HUMAN_WEB)');
    });
  });

  it('redirects legacy /projects/NPF?story=NPF-32 to dedicated /projects/NPF/stories/NPF-32 without calling getProjectDashboard', async () => {
    const dashboardSpy = vi.spyOn(projectsService, 'getProjectDashboard');

    renderStoryRoute('/projects/NPF?story=NPF-32');

    await waitFor(() => {
      expect(document.querySelector('[data-container="story-detail-view"]')).toBeInTheDocument();
      expect(screen.getByText(/NPF-32 — Catálogo e inspección/i)).toBeInTheDocument();
    });
    expect(dashboardSpy).not.toHaveBeenCalled();
  });

  it('renders loading and sanitized error states cleanly', async () => {
    vi.spyOn(storiesService, 'getStory').mockImplementation(
      () => new Promise(() => undefined),
    );
    const loadingRender = renderStoryRoute();
    expect(
      document.querySelector('[data-container="story-detail-loading-state"]'),
    ).toBeInTheDocument();
    loadingRender.unmount();

    vi.spyOn(storiesService, 'getStory').mockRejectedValue(
      new ApiError(500, 'INTERNAL', 'secret-token 192.168.31.30'),
    );
    renderStoryRoute();
    await waitFor(() => {
      const errorEl = document.querySelector('[data-container="story-detail-error-state"]');
      expect(errorEl).toBeInTheDocument();
      expect(errorEl).not.toHaveTextContent('192.168.31.30');
      expect(errorEl).not.toHaveTextContent('secret-token');
    });
  });

  it('locks artifact review controls in ARCHIVED projects or non-ARCHITECT roles and renders artifact-approval-source-badge', async () => {
    const ch = makeChange();
    ch.artifacts = [
      {
        id: 'art-1',
        change_id: 'chg-1',
        artifact_id: 'proposal',
        rel_path: 'proposal.md',
        content: '# Proposal',
        source_sha256: '1234567890abcdef',
        review_status: 'APPROVED',
        approved_by: null,
        approval_source: 'REVIEWER_AGENT',
        synced_at: '2026-12-24T00:00:00Z',
      },
      {
        id: 'art-2',
        change_id: 'chg-1',
        artifact_id: 'design',
        rel_path: 'design.md',
        content: '# Design',
        source_sha256: 'abcdef1234567890',
        review_status: 'APPROVED',
        approved_by: null,
        approval_source: null,
        synced_at: '2026-12-24T00:00:00Z',
      },
      {
        id: 'art-3',
        change_id: 'chg-1',
        artifact_id: 'tasks',
        rel_path: 'tasks.md',
        content: '- [ ] 1.1 Task',
        source_sha256: 'fedcba0987654321',
        review_status: 'UNREVIEWED',
        approved_by: null,
        approval_source: null,
        synced_at: '2026-12-24T00:00:00Z',
      },
    ];
    vi.spyOn(storiesService, 'getStory').mockResolvedValue({ ...makeStory(), changes: [ch] });
    vi.spyOn(changesService, 'getChange').mockResolvedValue(ch);
    vi.spyOn(projectsService, 'getProject').mockResolvedValue(makeProject('ARCHIVED'));
    vi.spyOn(usersService, 'getMyProfile').mockResolvedValue(makeProfile('VIEWER'));

    const user = userEvent.setup();
    renderStoryRoute();

    await waitFor(() => {
      expect(document.querySelector('[data-container="story-detail-sheet"]')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Visor de Artefactos OpenSpec/i }));
    const viewer = (await waitFor(() =>
      document.querySelector('[data-container="openspec-artifact-viewer"]'),
    )) as HTMLElement;

    expect(
      viewer.querySelector('[data-container="artifact-approval-source-badge"]'),
    ).toHaveTextContent('Aprobado · Agente revisor (REVIEWER_AGENT)');
    expect(within(viewer).queryByRole('button', { name: /Validar y aprobar/i })).toBeNull();

    await user.click(within(viewer).getByRole('button', { name: 'design.md' }));
    expect(viewer.querySelector('[data-container="artifact-approval-source-badge"]')).toBeNull();

    await user.click(within(viewer).getByRole('button', { name: 'tasks.md' }));
    expect(viewer.querySelector('[data-container="artifact-approval-source-badge"]')).toBeNull();
  });
});
