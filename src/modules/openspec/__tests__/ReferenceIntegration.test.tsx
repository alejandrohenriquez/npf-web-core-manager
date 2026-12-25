import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { projectsService } from '../../../services/projectsService';
import { changesService } from '../../../services/changesService';
import { storiesService } from '../../../services/storiesService';
import { questionsService } from '../../../services/questionsService';
import { usersService } from '../../../services/usersService';
import { Change, OpenQuestion, Project, Story, UserProfileResponse } from '../../../types';
import { ConstitutionReferenceProvider } from '../../constitution/ConstitutionReferenceProvider';
import { ProjectConstitutionResponse } from '../../../types';

const SAMPLE_CONSTITUTION: ProjectConstitutionResponse = {
  project_key: 'NPF',
  has_constitution: true,
  repository_name: 'npf-doc-constitution',
  rel_path: 'CONSTITUTION.md',
  sections: [
    '1. Principios de Producto y Dominio',
    '2. Principios de Arquitectura',
    '3. Principios de Seguridad y Operación',
    '5. Prohibiciones Explícitas',
  ],
  principles: [
    {
      id: 'D1',
      category: 'D',
      title: 'Claridad de lenguaje ubicuo',
      description: 'Usa el [Glosario](../docs/09-glosario.md) y `Story` oficiales.',
      section: '1. Principios de Producto y Dominio',
      status: 'ACTIVE',
      raw_markdown: '',
    },
    {
      id: 'A4',
      category: 'A',
      title: 'Interfaces visuales diseñadas en Google Stitch',
      description: 'Todo repositorio UI mantiene su **proyecto Stitch** canónico.',
      section: '2. Principios de Arquitectura',
      status: 'ACTIVE',
      raw_markdown: '',
    },
    {
      id: 'S5',
      category: 'S',
      title: 'Modelo relacional en 3FN',
      description: 'Sin dependencias transitivas ni atributos multivaluados.',
      section: '3. Principios de Seguridad y Operación',
      status: 'ACTIVE',
      raw_markdown: '',
    },
  ],
  prohibitions: [
    {
      id: 'P1',
      index: 1,
      text: 'No commitear secretos ni devolverlos en texto plano `[S1]`.',
      references: ['S1'],
      raw_markdown: '',
    },
  ],
};
import { BoardStoryCard } from '../../board/BoardStoryCard';
import { ProjectOperationsDashboard } from '../../projects/ProjectOperationsDashboard';
import { ProjectConstitutionView } from '../../projects/ProjectConstitutionView';
import { StoryDetailView } from '../../stories/StoryDetailView';
import { ChangeInspectView } from '../../changes/ChangeInspectView';
import { QuestionInboxList } from '../../questions/QuestionInboxList';
import { SafeMarkdownContent } from '../SafeMarkdownContent';
import { renderMermaidSvg } from '../mermaidRenderer';

vi.mock('../mermaidRenderer', () => ({
  renderMermaidSvg: vi.fn(),
}));

const mockedRenderMermaid = vi.mocked(renderMermaidSvg);

function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function makeProfile(): UserProfileResponse {
  return {
    id: 'u-1',
    username: 'ana',
    email: 'ana@example.com',
    full_name: 'Ana Arquitecta',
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

function makeProject(): Project {
  return {
    id: 'proj-1',
    key: 'NPF',
    name: 'NP Factory',
    status: 'ACTIVE',
    story_sequence: 51,
    epic_sequence: 8,
    progress_pct: 50,
    ungrouped_changes_count: 0,
    open_questions_count: 0,
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-25T00:00:00Z',
  };
}

describe('Constitution tooltips and entity autolinks integration', () => {
  beforeEach(() => {
    mockedRenderMermaid.mockReset();
    mockedRenderMermaid.mockResolvedValue({
      ok: true,
      svg: '<svg data-testid="safe-md-mermaid"><text>A[NPF-44]</text></svg>',
    });
    vi.spyOn(usersService, 'getMyProfile').mockResolvedValue(makeProfile());
    vi.spyOn(projectsService, 'getProject').mockResolvedValue(makeProject());
    vi.spyOn(projectsService, 'getProjectConstitution').mockResolvedValue(SAMPLE_CONSTITUTION);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('enriches SafeMarkdownContent via remark AST after remarkGfm, excludes code/Mermaid/links/GFM autolinks, and portals tooltips out of table wrappers', async () => {
    const md = [
      'Ver [A4] y NPF-44.1 (historia NPF-44), además de [x], [0], [Z99], NPF-E8, P12NT-14, NPF-44.1.2, XNPF-44, NPF-44a y npf-44.',
      '',
      '- **[D1]** en lista',
      '',
      '| Regla | Ref |',
      '| :--- | :--- |',
      '| [S5] | NPF-51.1 |',
      '',
      'Autolink GFM: https://example.com/NPF-44',
      '',
      'Inline `[A4] NPF-44.1` y link [NPF-44 y [A4]](https://example.com).',
      '',
      '[JS](javascript:alert(1))',
      '',
      '```ts',
      'const code = "[S5] NPF-44";',
      '```',
      '',
      '```mermaid',
      'flowchart LR',
      '  A[NPF-44] --> B[A4]',
      '```',
    ].join('\n');

    const user = userEvent.setup();
    const qc = makeQueryClient();

    const { container } = render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <ConstitutionReferenceProvider projectKey="NPF">
            <SafeMarkdownContent content={md} />
          </ConstitutionReferenceProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const a4Trigger = await screen.findByRole('button', { name: '[A4]' });
    expect(screen.getByRole('button', { name: '[D1]' })).toBeInTheDocument();
    const s5Trigger = screen.getByRole('button', { name: '[S5]' });

    // Tooltip renders via portal in document.body (not clipped inside markdown-table-wrapper)
    const tableWrapper = container.querySelector(
      '[data-container="markdown-table-wrapper"]',
    ) as HTMLElement;
    expect(within(tableWrapper).getByRole('button', { name: '[S5]' })).toBeInTheDocument();
    await user.hover(s5Trigger);
    const tooltip = screen.getByRole('tooltip');
    expect(tooltip.parentElement).toBe(document.body);
    expect(within(tooltip).getByText('Modelo relacional en 3FN')).toBeInTheDocument();
    await user.keyboard('{Escape}');

    // Entity autolinks
    expect(screen.getByRole('link', { name: 'NPF-44.1' })).toHaveAttribute(
      'href',
      '/projects/NPF/changes/NPF-44.1',
    );
    expect(screen.getByRole('link', { name: 'NPF-44' })).toHaveAttribute(
      'href',
      '/projects/NPF/stories/NPF-44',
    );
    expect(screen.getByRole('link', { name: 'NPF-51.1' })).toHaveAttribute(
      'href',
      '/projects/NPF/changes/NPF-51.1',
    );

    // GFM autolink preserved untouched as external link
    const gfmLink = screen.getByRole('link', { name: 'https://example.com/NPF-44' });
    expect(gfmLink).toHaveAttribute('href', 'https://example.com/NPF-44');
    expect(gfmLink).toHaveAttribute('target', '_blank');

    // Existing markdown link preserved untouched
    const existingLink = screen.getByRole('link', { name: 'NPF-44 y [A4]' });
    expect(existingLink).toHaveAttribute('href', 'https://example.com/');

    // Dangerous URI still neutralized
    expect(screen.getByText('JS').tagName).toBe('SPAN');

    // Excluded tokens are not links
    expect(screen.queryByRole('link', { name: 'NPF-E8' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'P12NT-14' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'NPF-44.1.2' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'XNPF-44' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'NPF-44a' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'npf-44' })).toBeNull();

    // Code and inline code untouched
    expect(screen.getByText('[A4] NPF-44.1').tagName).toBe('CODE');
    expect(screen.getByText('const code = "[S5] NPF-44";').tagName).toBe('CODE');

    // Mermaid rendered without tooltips inside
    const mermaidSvg = await screen.findByTestId('safe-md-mermaid');
    expect(mermaidSvg.closest('[data-container="mermaid-diagram-block"]')).toBeInTheDocument();
    expect(a4Trigger).toBeInTheDocument();
  });

  it('stops click and Enter/Space propagation inside BoardStoryCard for tooltips and autolinks', async () => {
    const story: Story = {
      id: 'st-51',
      project_id: 'proj-1',
      key: 'NPF-51',
      story_number: 51,
      change_sequence: 1,
      title: 'Aplica [A4] desde NPF-44.1',
      external_refs: [],
      status: 'TODO',
      priority: 'HIGH',
      position: 1,
      tasks_total: 2,
      tasks_completed: 1,
      progress_pct: 50,
      open_questions_count: 0,
      epic: {
        id: 'ep-8',
        project_id: 'proj-1',
        epic_number: 8,
        key: 'NPF-E8',
        title: 'Gobernanza [D1]',
        color: '#4f46e5',
        status: 'OPEN',
      },
      changes: [],
      created_at: '2026-12-25T00:00:00Z',
      updated_at: '2026-12-25T00:00:00Z',
    };

    const onCardClick = vi.fn();
    const qc = makeQueryClient();

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <ConstitutionReferenceProvider projectKey="NPF">
            <BoardStoryCard story={story} onClick={onCardClick} />
          </ConstitutionReferenceProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const a4Trigger = await screen.findByRole('button', { name: '[A4]' });
    const d1Trigger = screen.getByRole('button', { name: '[D1]' });
    const changeLink = screen.getByRole('link', { name: 'NPF-44.1' });

    fireEvent.click(a4Trigger);
    fireEvent.keyDown(a4Trigger, { key: 'Enter' });
    fireEvent.keyDown(d1Trigger, { key: ' ' });
    fireEvent.keyDown(changeLink, { key: 'Enter' });
    fireEvent.click(changeLink);

    expect(onCardClick).not.toHaveBeenCalled();

    // Pressing Enter on card itself still invokes onClick
    const card = screen.getByRole('button', { name: /Abrir detalle de historia NPF-51/i });
    expect(card).toBeInTheDocument();
    fireEvent.keyDown(card, { key: 'Enter' });
    expect(onCardClick).toHaveBeenCalledTimes(1);
  });

  it('uses non-nested div role=button story rows in ProjectOperationsDashboard and guards Enter/Space', async () => {
    const nowIso = new Date().toISOString();
    vi.spyOn(projectsService, 'getProjectDashboard').mockResolvedValue({
      project_id: 'proj-1',
      project_key: 'NPF',
      project_name: 'NP Factory',
      pending_total: 1,
      backlog_count: 0,
      todo_count: 1,
      in_progress_count: 0,
      in_review_count: 0,
      open_questions_count: 0,
      blocking_questions_count: 0,
      pending_stories: [],
      last_completed_story: null,
      review_items_count: 0,
      review_items: [],
      execution_queue: [
        {
          id: 'st-p1',
          key: 'NPF-51',
          title: 'Tooltips [A4] para NPF-50.1',
          status: 'TODO',
          priority: 'HIGH',
          pipeline_stage: 'READY',
          execution_state: 'PENDING',
          queue_position: 1,
          is_next_work: true,
          changes_count: 1,
          tasks_total: 2,
          tasks_completed: 0,
          progress_pct: 0,
          open_questions_count: 0,
          pending_dependencies_count: 0,
          pending_dependency_keys: [],
          updated_at: nowIso,
          epic: {
            id: 'ep-8',
            project_id: 'proj-1',
            epic_number: 8,
            key: 'NPF-E8',
            title: 'Épica [D1]',
            color: '#4f46e5',
            status: 'OPEN',
          },
        },
      ],
      recent_completed_stories: [
        {
          id: 'st-c1',
          key: 'NPF-50',
          title: 'Mermaid [S5] en NPF-49',
          status: 'DONE',
          priority: 'MEDIUM',
          tasks_total: 2,
          tasks_completed: 2,
          finished_at: nowIso,
          is_estimated_time: false,
        },
      ],
      last_completed_change: null,
      recent_completed_changes: [],
    });

    const qc = makeQueryClient();
    const { container } = render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/projects/NPF']}>
          <Routes>
            <Route path="/projects/:projectKey" element={<ProjectOperationsDashboard projectKey="NPF" />} />
            <Route path="/projects/:projectKey/stories/:storyRef" element={<div data-testid="story-route" />} />
            <Route path="/projects/:projectKey/changes/:ref" element={<div data-testid="change-route" />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const a4Trigger = await screen.findByRole('button', { name: '[A4]' });
    expect(screen.getByRole('button', { name: '[D1]' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '[S5]' })).toBeInTheDocument();

    // No nested <button> inside <button>
    expect(container.querySelector('button button')).toBeNull();
    expect(container.querySelector('button a')).toBeNull();

    // Enter/Space on child does not navigate away
    fireEvent.keyDown(a4Trigger, { key: 'Enter' });
    fireEvent.keyDown(a4Trigger, { key: ' ' });
    expect(screen.queryByTestId('story-route')).toBeNull();

    // Clicking the change autolink navigates to change route (not story route)
    fireEvent.click(screen.getByRole('link', { name: 'NPF-50.1' }));
    expect(await screen.findByTestId('change-route')).toBeInTheDocument();
  });

  it('enriches StoryDetailView (epic, description, criteria, task title, logs) and ChangeInspectView (cited_principles, epic, artifacts)', async () => {
    const ch: Change = {
      id: 'chg-51',
      project_id: 'proj-1',
      story_id: 'st-51',
      story_key: 'NPF-51',
      story_title: 'Tooltips [A4]',
      epic_key: 'NPF-E8',
      epic_title: 'Épica [D1]',
      repository_id: 'repo-1',
      repository_name: 'npf-web-core-manager',
      key: 'NPF-51.1',
      name: 'npf-web-core-manager-npf-51-1',
      change_slug: 'npf-web-core-manager-npf-51-1',
      phase: 'APPLYING',
      sync_state: 'SYNCED',
      origin: 'NATIVE',
      is_planning_complete: true,
      skip_specs: false,
      cited_principles: ['A4', 'X99'],
      artifact_status: { proposal: 'done', design: 'done', specs: 'done', tasks: 'pending' },
      tasks_total: 1,
      tasks_completed: 0,
      open_questions_count: 0,
      artifacts: [
        {
          id: 'art-1',
          change_id: 'chg-51',
          artifact_id: 'proposal',
          rel_path: 'proposal.md',
          content: 'Cumple [S5] y referencia NPF-50.1.',
          source_sha256: '1234567890abcdef',
          review_status: 'APPROVED',
          synced_at: '2026-12-25T00:00:00Z',
        },
      ],
      tasks: [
        {
          id: 't-1',
          change_id: 'chg-51',
          task_code: '1.1',
          section: '1. Core',
          title: 'Revisar [A4] de NPF-50',
          description: 'Ver NPF-50.1.',
          is_completed: false,
          status: 'READY',
          position: 1,
          synced_at: '2026-12-25T00:00:00Z',
        },
      ],
    };

    const story: Story = {
      id: 'st-51',
      project_id: 'proj-1',
      key: 'NPF-51',
      story_number: 51,
      change_sequence: 1,
      title: 'Tooltips [A4] y enlaces',
      description: 'Descripción con [S5] y NPF-50.',
      acceptance_criteria: 'Aplica [D1] en NPF-50.1.',
      epic: {
        id: 'ep-8',
        project_id: 'proj-1',
        epic_number: 8,
        key: 'NPF-E8',
        title: 'Gobernanza [D1]',
        color: '#4f46e5',
        status: 'OPEN',
      },
      external_refs: [],
      status: 'IN_PROGRESS',
      pipeline_stage: 'APPLYING',
      priority: 'HIGH',
      position: 1,
      tasks_total: 1,
      tasks_completed: 0,
      progress_pct: 0,
      open_questions_count: 0,
      changes: [ch],
      created_at: '2026-12-25T00:00:00Z',
      updated_at: '2026-12-25T00:00:00Z',
    };

    vi.spyOn(storiesService, 'getStory').mockResolvedValue(story);
    vi.spyOn(storiesService, 'getStoryLogs').mockResolvedValue([
      {
        id: 'log-1',
        story_id: 'st-51',
        author_type: 'ANTIGRAVITY',
        log_type: 'PROGRESS',
        content: 'Aplica [S5] según NPF-40.1',
        created_at: '2026-12-25T12:00:00Z',
      },
    ]);
    vi.spyOn(changesService, 'getChange').mockResolvedValue(ch);
    vi.spyOn(questionsService, 'getQuestions').mockResolvedValue([]);

    const user = userEvent.setup();
    const qcStory = makeQueryClient();
    render(
      <QueryClientProvider client={qcStory}>
        <MemoryRouter initialEntries={['/projects/NPF/stories/NPF-51']}>
          <Routes>
            <Route path="/projects/:projectKey/stories/:storyRef" element={<StoryDetailView />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect((await screen.findAllByRole('button', { name: '[A4]' })).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('button', { name: '[D1]' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('button', { name: '[S5]' }).length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: /Bitácora/i }));
    const timeline = screen.getByText(/según/).closest('[data-container="story-activity-timeline"]') as HTMLElement;
    expect(within(timeline).getByRole('button', { name: '[S5]' })).toBeInTheDocument();
    expect(within(timeline).getByRole('link', { name: 'NPF-40.1' })).toHaveAttribute(
      'href',
      '/projects/NPF/changes/NPF-40.1',
    );

    // ChangeInspectView
    const qcChange = makeQueryClient();
    render(
      <QueryClientProvider client={qcChange}>
        <MemoryRouter initialEntries={['/projects/NPF/changes/NPF-51.1']}>
          <Routes>
            <Route path="/projects/:projectKey/changes/:ref" element={<ChangeInspectView />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const a4Chip = await screen.findByRole('button', { name: 'A4' });
    expect(a4Chip).toBeInTheDocument();
    expect(screen.getByText('X99').tagName).toBe('SPAN');
    expect(screen.getAllByRole('link', { name: 'NPF-50.1' }).length).toBeGreaterThanOrEqual(1);
  });

  it('scopes QuestionInboxList cards by cardProjectKey and deduplicates ProjectConstitutionView queryKey', async () => {
    const q: OpenQuestion = {
      id: 'q-1',
      story_id: 'st-51',
      project_key: 'NPF',
      story_key: 'NPF-51',
      phase: 'DESIGN',
      question_type: 'FREE_TEXT',
      question_text: 'Confirmar política',
      context: 'Ver [A4] y NPF-50.1.',
      options: [],
      is_blocking: false,
      status: 'OPEN',
      asked_by: 'ANTIGRAVITY',
      created_at: '2026-12-25T12:00:00Z',
    };

    const getConstitutionSpy = vi
      .spyOn(projectsService, 'getProjectConstitution')
      .mockResolvedValue({
        ...SAMPLE_CONSTITUTION,
        content: '# Constitución\n\nVer [A4] y NPF-50.1.',
      });

    const qc = makeQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <QuestionInboxList questions={[q]} embedded projectKey="NPF" />
          <ProjectConstitutionView projectKey="NPF" />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: '[A4]' }).length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.getAllByRole('link', { name: 'NPF-50.1' }).length).toBeGreaterThanOrEqual(2);
    // Deduplicated single HTTP call across QuestionInboxList + ProjectConstitutionView + ConstitutionReferenceProvider
    expect(getConstitutionSpy).toHaveBeenCalledTimes(1);
  });
});
