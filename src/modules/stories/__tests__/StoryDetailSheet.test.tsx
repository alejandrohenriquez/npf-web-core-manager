import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { changesService } from '../../../services/changesService';
import { projectsService } from '../../../services/projectsService';
import { questionsService } from '../../../services/questionsService';
import { storiesService } from '../../../services/storiesService';
import { usersService } from '../../../services/usersService';
import {
  Change,
  Project,
  ProjectDashboardResponse,
  Story,
  UserProfileResponse,
} from '../../../types';
import { ProjectOperationsDashboard } from '../../projects/ProjectOperationsDashboard';
import { StoryDetailSheet } from '../StoryDetailSheet';

function makeProject(): Project {
  return {
    id: 'proj-1',
    key: 'NPF',
    name: 'NP Factory',
    status: 'ACTIVE',
    story_sequence: 32,
    epic_sequence: 2,
    progress_pct: 50,
    ungrouped_changes_count: 0,
    open_questions_count: 0,
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
  };
}

function makeProfile(): UserProfileResponse {
  return {
    id: 'u-1',
    username: 'ana',
    email: 'ana@example.com',
    full_name: 'Ana',
    primary_role: 'ARCHITECT',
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
        role: 'ARCHITECT',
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
    open_questions_count: 0,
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
    external_refs: ['HU-32'],
    status: 'IN_PROGRESS',
    pipeline_stage: 'APPLYING',
    priority: 'HIGH',
    position: 1,
    tasks_total: 16,
    tasks_completed: 4,
    progress_pct: 25,
    open_questions_count: 0,
    dependencies_total: 2,
    dependencies_closed_count: 2,
    pending_dependencies_count: 0,
    changes: [ch],
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
  };
}

describe('StoryDetailSheet', () => {
  beforeEach(() => {
    vi.spyOn(projectsService, 'getProject').mockResolvedValue(makeProject());
    vi.spyOn(usersService, 'getMyProfile').mockResolvedValue(makeProfile());
    vi.spyOn(storiesService, 'getStory').mockResolvedValue(makeStory());
    vi.spyOn(storiesService, 'getStoryLogs').mockResolvedValue([]);
    vi.spyOn(questionsService, 'getQuestions').mockResolvedValue([]);
    vi.spyOn(changesService, 'getChange').mockResolvedValue(makeChange());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders KPIs, linked changes cards with inspect link, and supports artifact review actions', async () => {
    const requestSpy = vi
      .spyOn(changesService, 'requestArtifactChanges')
      .mockResolvedValue({
        ...makeChange().artifacts![0],
        review_status: 'NEEDS_CHANGES',
      });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const user = userEvent.setup();

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <StoryDetailSheet
            open={true}
            onClose={vi.fn()}
            story={makeStory()}
            projectKey="NPF"
            canReviewArtifacts={true}
            isArchived={false}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const kpis = document.querySelector('[data-container="story-detail-kpis"]') as HTMLElement;
    expect(within(kpis).getByText('25%')).toBeInTheDocument();
    expect(within(kpis).getByText('1/1')).toBeInTheDocument();

    const linked = document.querySelector('[data-container="story-linked-changes"]') as HTMLElement;
    expect(within(linked).getByText('Proposal: ✓')).toBeInTheDocument();
    expect(within(linked).getByText('Design: ✓')).toBeInTheDocument();
    expect(within(linked).getByText('Specs: ✓')).toBeInTheDocument();
    expect(within(linked).getByRole('link', { name: /Inspeccionar/i })).toHaveAttribute(
      'href',
      '/projects/NPF/changes/NPF-32.1',
    );

    await user.click(screen.getByRole('button', { name: /Visor de Artefactos OpenSpec/i }));
    await waitFor(() => {
      expect(document.querySelector('[data-container="openspec-artifact-viewer"]')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Solicitar cambios/i }));
    const dialog = document.querySelector('[data-container="request-changes-dialog"]') as HTMLElement;
    await user.type(within(dialog).getByLabelText(/Motivo/i), 'Ajustar tabla');
    await user.click(within(dialog).getByRole('button', { name: 'Solicitar cambios' }));

    await waitFor(() => {
      expect(requestSpy).toHaveBeenCalledWith('NPF-32.1', 'design', { reason: 'Ajustar tabla' });
    });
  });

  it('opens StoryDetailSheet automatically from ?story=NPF-32 in ProjectOperationsDashboard', async () => {
    const dashboard: ProjectDashboardResponse = {
      project_id: 'proj-1',
      project_key: 'NPF',
      project_name: 'NP Factory',
      pending_total: 0,
      backlog_count: 0,
      todo_count: 0,
      in_progress_count: 1,
      in_review_count: 0,
      open_questions_count: 0,
      blocking_questions_count: 0,
      pending_stories: [],
      last_completed_story: null,
      recent_completed_stories: [],
      last_completed_change: null,
      recent_completed_changes: [],
      review_items_count: 0,
      review_items: [],
      execution_queue: [],
    };
    vi.spyOn(projectsService, 'getProjectDashboard').mockResolvedValue(dashboard);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/projects/NPF?story=NPF-32']}>
          <Routes>
            <Route
              path="/projects/:projectKey"
              element={<ProjectOperationsDashboard projectKey="NPF" />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(document.querySelector('[data-container="story-detail-sheet"]')).toBeInTheDocument();
      expect(screen.getByText(/NPF-32 — Catálogo e inspección/i)).toBeInTheDocument();
    });
  });

  it('renders artifact-approval-source-badge in OpenSpecArtifactReadOnlyViewer even with actor=null and hides for null or UNREVIEWED', async () => {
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
    vi.spyOn(changesService, 'getChange').mockResolvedValue(ch);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const user = userEvent.setup();

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <StoryDetailSheet
            open={true}
            onClose={vi.fn()}
            story={{ ...makeStory(), changes: [ch] }}
            projectKey="NPF"
            canReviewArtifacts={true}
            isArchived={false}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: /Visor de Artefactos OpenSpec/i }));
    const viewer = (await waitFor(() =>
      document.querySelector('[data-container="openspec-artifact-viewer"]'),
    )) as HTMLElement;

    expect(
      viewer.querySelector('[data-container="artifact-approval-source-badge"]'),
    ).toHaveTextContent('Aprobado · Agente revisor (REVIEWER_AGENT)');

    await user.click(within(viewer).getByRole('button', { name: 'design.md' }));
    expect(viewer.querySelector('[data-container="artifact-approval-source-badge"]')).toBeNull();

    await user.click(within(viewer).getByRole('button', { name: 'tasks.md' }));
    expect(viewer.querySelector('[data-container="artifact-approval-source-badge"]')).toBeNull();
  });
});
