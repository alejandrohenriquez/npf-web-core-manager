import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Change, Story } from '../../../types';
import { BoardKanbanView } from '../BoardKanbanView';
import { filterStoriesByExternalRef, parseExternalRefsInput } from '../boardFormatters';

function makeChange(overrides?: Partial<Change>): Change {
  return {
    id: 'ch-1',
    project_id: 'proj-1',
    story_id: 'story-1',
    repository_id: 'repo-1',
    repository_name: 'npf-svc-core-manager',
    repo_type: 'SERVICE',
    key: 'NPF-30.1',
    change_number: 1,
    name: 'npf-svc-core-manager-npf-30-1',
    change_slug: 'npf-svc-core-manager-npf-30-1',
    phase: 'ARCHIVED',
    sync_state: 'SYNCED',
    origin: 'NATIVE',
    is_planning_complete: true,
    skip_specs: false,
    artifact_status: {},
    tasks_total: 4,
    tasks_completed: 4,
    open_questions_count: 0,
    ...overrides,
  };
}

function makeStory(overrides?: Partial<Story>): Story {
  return {
    id: 'story-1',
    project_id: 'proj-1',
    key: 'NPF-1',
    story_number: 1,
    change_sequence: 1,
    title: 'Historia de ejemplo',
    external_refs: [],
    status: 'BACKLOG',
    priority: 'MEDIUM',
    position: 1,
    tasks_total: 4,
    tasks_completed: 2,
    progress_pct: 50,
    open_questions_count: 0,
    changes: [],
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  };
}

describe('BoardKanbanView and BoardStoryCard', () => {
  it('renders all 7 canonical pipeline columns, maps legacy status fallback, and excludes CANCELLED', () => {
    const stories: Story[] = [
      makeStory({ id: 's-pending', key: 'NPF-10', pipeline_stage: 'PENDING', status: 'BACKLOG' }),
      makeStory({ id: 's-planning', key: 'NPF-11', pipeline_stage: 'PLANNING', status: 'BACKLOG' }),
      makeStory({ id: 's-blocked', key: 'NPF-12', pipeline_stage: 'BLOCKED', status: 'TODO' }),
      makeStory({ id: 's-ready-legacy', key: 'NPF-13', pipeline_stage: undefined, status: 'TODO' }),
      makeStory({ id: 's-applying-legacy', key: 'NPF-14', pipeline_stage: undefined, status: 'IN_PROGRESS' }),
      makeStory({ id: 's-verifying-legacy', key: 'NPF-15', pipeline_stage: undefined, status: 'IN_REVIEW' }),
      makeStory({ id: 's-done-legacy', key: 'NPF-16', pipeline_stage: undefined, status: 'DONE' }),
      makeStory({ id: 's-cancelled', key: 'NPF-17', pipeline_stage: 'CANCELLED', status: 'CANCELLED' }),
    ];

    const onStoryClick = vi.fn();
    const { container } = render(<BoardKanbanView stories={stories} onStoryClick={onStoryClick} />);

    const expectedColumns: Array<[string, string]> = [
      ['board-column-pending', 'NPF-10'],
      ['board-column-planning', 'NPF-11'],
      ['board-column-blocked', 'NPF-12'],
      ['board-column-ready', 'NPF-13'],
      ['board-column-applying', 'NPF-14'],
      ['board-column-verifying', 'NPF-15'],
      ['board-column-done', 'NPF-16'],
    ];

    for (const [containerName, expectedKey] of expectedColumns) {
      const col = container.querySelector(`[data-container="${containerName}"]`) as HTMLElement;
      expect(col).not.toBeNull();
      expect(within(col).getByText(expectedKey)).toBeInTheDocument();
      expect(within(col).getByText('1')).toBeInTheDocument();
    }

    expect(screen.queryByText('NPF-17')).not.toBeInTheDocument();
  });

  it('shows "Sin historias" in empty columns', () => {
    const { container } = render(<BoardKanbanView stories={[]} onStoryClick={vi.fn()} />);
    expect(container.querySelectorAll('[data-container^="board-column-"]')).toHaveLength(7);
    expect(screen.getAllByText('Sin historias')).toHaveLength(7);
  });

  it('renders enriched BoardStoryCard with external_refs overflow, priority, blockers, open questions, change mini-lanes and aggregate bar', () => {
    const story = makeStory({
      id: 's-30',
      key: 'NPF-30',
      title: 'Tablero Kanban de 7 etapas con filtros backend y RBAC',
      pipeline_stage: 'APPLYING',
      priority: 'HIGH',
      external_refs: ['HU-030', 'RF-014', 'STITCH:node_e87a37a23ec740b99cab3d42ee969ed0', 'EXTRA-4'],
      open_questions_count: 2,
      pending_dependencies_count: 1,
      pending_dependency_keys: ['NPF-18'],
      tasks_completed: 4,
      tasks_total: 8,
      progress_pct: 50,
      epic: {
        id: 'epic-2',
        project_id: 'proj-1',
        epic_number: 2,
        key: 'NPF-E2',
        title: 'Enriquecimiento Core y Kanban',
        color: '#6366f1',
        status: 'OPEN',
      },
      changes: [
        makeChange({
          id: 'ch-2',
          change_number: 2,
          repository_name: 'npf-web-core-manager',
          phase: 'APPLYING',
          tasks_completed: 0,
          tasks_total: 4,
        }),
        makeChange({
          id: 'ch-1',
          change_number: 1,
          repository_name: 'npf-svc-core-manager',
          phase: 'ARCHIVED',
          tasks_completed: 4,
          tasks_total: 4,
        }),
      ],
    });

    render(<BoardKanbanView stories={[story]} onStoryClick={vi.fn()} />);

    const card = screen.getByRole('button', { name: /Abrir detalle de historia NPF-30/i });
    expect(within(card).getByText('NPF-30')).toBeInTheDocument();
    expect(within(card).getByText('P1 · HIGH')).toBeInTheDocument();
    expect(within(card).getByText('HU-030')).toBeInTheDocument();
    expect(within(card).getByText('RF-014')).toBeInTheDocument();
    expect(within(card).getByText('STITCH:node_e87a37a23ec740b99cab3d42ee969ed0')).toBeInTheDocument();
    expect(within(card).queryByText('EXTRA-4')).not.toBeInTheDocument();
    expect(within(card).getByText('+1')).toHaveAttribute(
      'title',
      'HU-030, RF-014, STITCH:node_e87a37a23ec740b99cab3d42ee969ed0, EXTRA-4',
    );
    expect(within(card).getByText('2 preguntas abiertas')).toBeInTheDocument();
    expect(within(card).getByTitle('Dependencias pendientes: NPF-18')).toHaveTextContent('1');
    expect(within(card).getByText('Enriquecimiento Core y Kanban')).toBeInTheDocument();
    expect(within(card).getByText('npf-svc-core-manager')).toBeInTheDocument();
    expect(within(card).getByText('Archived')).toBeInTheDocument();
    expect(within(card).getByText('4/4')).toBeInTheDocument();
    expect(within(card).getByText('npf-web-core-manager')).toBeInTheDocument();
    expect(within(card).getByText('Applying')).toBeInTheDocument();
    expect(within(card).getByText('0/4')).toBeInTheDocument();
    expect(within(card).getByText('2 changes')).toBeInTheDocument();
    expect(within(card).getByText('4/8 · 50%')).toBeInTheDocument();
  });

  it('handles tasks_total === 0 without progress bar and excludes CANCELLED change from active count', () => {
    const story = makeStory({
      id: 's-zero',
      key: 'NPF-40',
      pipeline_stage: 'PLANNING',
      tasks_completed: 0,
      tasks_total: 0,
      progress_pct: 0,
      open_questions_count: 1,
      changes: [
        makeChange({
          id: 'ch-active',
          change_number: 1,
          repository_name: 'npf-web-core-manager',
          phase: 'PLANNING',
          tasks_completed: 0,
          tasks_total: 0,
        }),
        makeChange({
          id: 'ch-cancelled',
          change_number: 2,
          repository_name: 'npf-legacy-tool',
          phase: 'CANCELLED',
          tasks_completed: 0,
          tasks_total: 2,
        }),
      ],
    });

    const { container } = render(<BoardKanbanView stories={[story]} onStoryClick={vi.fn()} />);
    const card = container.querySelector('[data-container="story-card"]') as HTMLElement;

    expect(within(card).getByText('1 pregunta abierta')).toBeInTheDocument();
    expect(within(card).getByText('Cancelado')).toBeInTheDocument();
    expect(within(card).getByText('1 change')).toBeInTheDocument();
    expect(within(card).getAllByText('0/0')).toHaveLength(2);
    expect(within(card).queryByText(/%/)).not.toBeInTheDocument();
    expect(card.querySelector('div.h-1\\.5')).toBeNull();
  });

  it('opens story detail on click, Enter, and Space', () => {
    const story = makeStory({ id: 's-a11y', key: 'NPF-50', pipeline_stage: 'READY' });
    const onStoryClick = vi.fn();

    render(<BoardKanbanView stories={[story]} onStoryClick={onStoryClick} />);
    const card = screen.getByRole('button', { name: /Abrir detalle de historia NPF-50/i });

    fireEvent.click(card);
    fireEvent.keyDown(card, { key: 'Enter' });
    fireEvent.keyDown(card, { key: ' ' });

    expect(onStoryClick).toHaveBeenCalledTimes(3);
    expect(onStoryClick).toHaveBeenCalledWith(story);
  });

  it('provides pure helpers filterStoriesByExternalRef and parseExternalRefsInput', () => {
    const s1 = makeStory({ id: '1', external_refs: ['HU-030', 'RF-014'] });
    const s2 = makeStory({ id: '2', external_refs: ['BUG-99'] });

    expect(filterStoriesByExternalRef([s1, s2], '  ')).toHaveLength(2);
    expect(filterStoriesByExternalRef([s1, s2], 'hu-030')).toEqual([s1]);
    expect(filterStoriesByExternalRef([s1, s2], 'missing')).toEqual([]);
    expect(parseExternalRefsInput(' HU-030, RF-014,\nHU-030 , , EXTRA ')).toEqual([
      'HU-030',
      'RF-014',
      'EXTRA',
    ]);
  });
});
