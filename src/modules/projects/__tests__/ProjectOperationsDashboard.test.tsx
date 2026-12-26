import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectOperationsDashboard } from '../ProjectOperationsDashboard';
import {
  buildPhaseDistribution,
  formatActiveAgentLabel,
  formatRealtimeBadge,
  formatTrendBadge,
  getExecutionStateMeta,
  getThroughputSummary,
  groupPendingQueue,
  mapCockpitError,
} from '../cockpitFormatters';
import { ApiError } from '../../../services/apiClient';
import {
  Change,
  DashboardExecutionQueueItem,
  PipelineMetricsResponse,
  Project,
  ProjectDashboardResponse,
  Story,
  UserProfileResponse,
} from '../../../types';

function makePipelineMetrics(
  overrides?: Partial<PipelineMetricsResponse>,
): PipelineMetricsResponse {
  return {
    project_id: 'proj-1',
    project_key: 'NPF',
    window_key: '30d',
    window_days: 30,
    window_start: '2026-11-25T00:00:00Z',
    generated_at: '2026-12-25T00:00:00Z',
    phase_durations: [],
    retries: {
      review_retries_total: 0,
      qa_retries_total: 0,
      review_rejected_changes_count: 0,
      qa_rejected_changes_count: 0,
      review_denominator_changes_count: 0,
      qa_denominator_changes_count: 0,
      review_rejection_rate_pct: null,
      qa_rejection_rate_pct: null,
    },
    throughput: {
      archived_changes_total: 0,
      archived_changes_prev_window: 0,
      trend_pct: null,
      trend_direction: null,
      by_period: [],
      by_repository: [],
      bottleneck: null,
    },
    agent_distribution: [],
    model_distribution: [],
    active_agents_snapshot: [],
    data_quality: {
      total_phase_transitions_in_window: 0,
      total_story_logs_in_window: 0,
      story_logs_with_model_count: 0,
      story_logs_with_agent_count: 0,
      has_sufficient_phase_data: false,
      has_model_metadata: false,
    },
    ...overrides,
  };
}

function makeProject(overrides?: Partial<Project>): Project {
  return {
    id: 'proj-1',
    key: 'NPF',
    name: 'NP Factory',
    workspace_path: '/workspace/np-factory',
    openspec_version: '2.4.1',
    status: 'ACTIVE',
    story_sequence: 34,
    epic_sequence: 2,
    progress_pct: 64,
    ungrouped_changes_count: 0,
    open_questions_count: 1,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  };
}

function makeProfile(overrides?: Partial<UserProfileResponse>): UserProfileResponse {
  return {
    id: 'u-1',
    username: 'atorres',
    email: 'atorres@example.com',
    full_name: 'Andrea Torres',
    primary_role: 'ARCHITECT',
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
        role: 'ARCHITECT',
      },
    ],
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  };
}

function makeQueueItem(overrides: Partial<DashboardExecutionQueueItem>): DashboardExecutionQueueItem {
  return {
    id: 's-1',
    key: 'NPF-1',
    title: 'Story 1',
    status: 'TODO',
    pipeline_stage: 'PENDING',
    priority: 'MEDIUM',
    queue_position: 1,
    execution_state: 'PENDING',
    is_next_work: false,
    changes_count: 1,
    tasks_total: 4,
    tasks_completed: 0,
    progress_pct: 0,
    open_questions_count: 0,
    pending_dependencies_count: 0,
    pending_dependency_keys: [],
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  };
}

function makeBuckets(count: number, stepMs: number, baseVal: number) {
  const start = Date.parse('2026-12-18T00:00:00Z');
  return Array.from({ length: count }, (_, idx) => ({
    bucket_start: new Date(start + idx * stepMs).toISOString(),
    label: `B${idx + 1}`,
    tasks_completed: baseVal + idx,
    changes_completed: idx % 2 === 0 ? 1 : 0,
    stories_completed: idx === count - 1 ? 3 : 1,
  }));
}

function makeFullDashboard(overrides?: Partial<ProjectDashboardResponse>): ProjectDashboardResponse {
  const nowIso = '2026-12-24T05:00:00Z';
  return {
    project_id: 'proj-1',
    project_key: 'NPF',
    project_name: 'NP Factory',
    pending_total: 6,
    backlog_count: 2,
    todo_count: 3,
    in_progress_count: 1,
    in_review_count: 0,
    open_questions_count: 1,
    blocking_questions_count: 1,
    pending_stories: [],
    last_completed_story: null,
    recent_completed_stories: [
      {
        id: 'cs-1',
        key: 'NPF-20',
        title: 'Story Batch 1',
        status: 'DONE',
        priority: 'MEDIUM',
        tasks_total: 4,
        tasks_completed: 4,
        finished_at: '2026-12-24T04:00:00Z',
        is_estimated_time: false,
      },
      {
        id: 'cs-2',
        key: 'NPF-21',
        title: 'Story Batch 2',
        status: 'DONE',
        priority: 'MEDIUM',
        tasks_total: 6,
        tasks_completed: 6,
        finished_at: '2026-12-24T04:00:30Z',
        is_estimated_time: false,
      },
      {
        id: 'cs-3',
        key: 'NPF-22',
        title: 'Story Batch 3',
        status: 'DONE',
        priority: 'HIGH',
        tasks_total: 5,
        tasks_completed: 5,
        finished_at: '2026-12-24T04:01:00Z',
        is_estimated_time: false,
      },
    ],
    last_completed_change: null,
    recent_completed_changes: [
      {
        id: 'cc-1',
        key: 'NPF-20.1',
        change_slug: 'slug-20-1',
        phase: 'ARCHIVED',
        repository_name: 'npf-web-core-manager',
        story_key: 'NPF-20',
        tasks_total: 4,
        tasks_completed: 4,
        finished_at: '2026-12-24T03:00:00Z',
        is_estimated_time: false,
      },
    ],
    next_work: {
      project_key: 'NPF',
      eligible: true,
      require_approval: true,
      message: 'Siguiente tarea lista',
      selected: {
        story_id: 's-active',
        story_key: 'NPF-34',
        story_title: 'Cockpit enrichment',
        story_priority: 'HIGH',
        change_id: 'ch-1',
        change_key: 'NPF-34.1',
        change_slug: 'npf-web-core-manager-npf-34-1',
        repository_name: 'npf-web-core-manager',
        phase: 'APPLYING',
        tasks_completed: 4,
        tasks_total: 14,
        next_task: {
          id: 't-5',
          change_id: 'ch-1',
          task_code: '2.1',
          title: 'Fix activeProjectKey en Header',
          is_completed: false,
          position: 5,
          synced_at: nowIso,
        },
        artifact_paths: ['proposal.md', 'design.md', 'tasks.md'],
      },
      exclusions: {
        blocked_questions: 1,
        pending_dependencies: 1,
        unapproved_or_stale: 0,
        planning_or_pending: 2,
        verifying_ready_to_archive: 0,
        empty_tasks: 0,
      },
      has_constitution: true,
    },
    review_items_count: 1,
    review_items: [],
    execution_queue: [
      makeQueueItem({
        id: 'q-active',
        key: 'NPF-34',
        title: 'Cockpit enrichment',
        status: 'IN_PROGRESS',
        pipeline_stage: 'APPLYING',
        execution_state: 'IN_PROGRESS',
        is_next_work: true,
        queue_position: 1,
        epic: { id: 'e2', project_id: 'proj-1', epic_number: 2, key: 'NPF-E2', title: 'Cockpit', color: '#4f46e5', status: 'OPEN' },
      }),
      makeQueueItem({
        id: 'q-plan',
        key: 'NPF-35',
        title: 'Kanban polish',
        pipeline_stage: 'PLANNING',
        execution_state: 'PLANNING',
        queue_position: 2,
        epic: { id: 'e2', project_id: 'proj-1', epic_number: 2, key: 'NPF-E2', title: 'Cockpit', color: '#4f46e5', status: 'OPEN' },
      }),
      makeQueueItem({
        id: 'q-pending',
        key: 'NPF-36',
        title: 'Cola inicial item',
        pipeline_stage: 'PENDING',
        execution_state: 'PENDING',
        queue_position: 3,
      }),
      makeQueueItem({
        id: 'q-dep',
        key: 'NPF-37',
        title: 'Dep blocked item',
        pipeline_stage: 'BLOCKED',
        execution_state: 'BLOCKED_DEPENDENCY',
        pending_dependencies_count: 1,
        pending_dependency_keys: ['NPF-34'],
        queue_position: 4,
      }),
    ],
    human_attention: {
      total: 1,
      open_questions_count: 1,
      pending_approvals_count: 0,
      stalled_changes_count: 0,
      items: [
        {
          id: 'rev-q1',
          kind: 'BLOCKING_QUESTION',
          severity: 'HIGH',
          title: '¿Aprobar layout móvil?',
          story_key: 'NPF-34',
          change_key: 'NPF-34.1',
          pending_dependency_keys: [],
        },
      ],
    },
    pipeline_pending_items: [],
    dependency_waits: [],
    engine_health: {
      status: 'ACTIVE',
      threshold_seconds: 3600,
      active_agents_count: 2,
      active_change: {
        change_id: 'ch-1',
        change_key: 'NPF-34.1',
        change_slug: 'npf-web-core-manager-npf-34-1',
        phase: 'APPLYING',
        repository_name: 'npf-web-core-manager',
        tasks_completed: 4,
        tasks_total: 14,
        started_at: nowIso,
        last_progress_at: nowIso,
        elapsed_seconds: 120,
        is_stalled: false,
        story_id: 's-active',
        story_key: 'NPF-34',
        story_title: 'Cockpit enrichment',
        story_tasks_completed: 4,
        story_tasks_total: 14,
        story_progress_pct: 29,
        agent_name: 'npf-implementer-agent',
        artifact_status: {
          proposal: 'done',
          specs: 'done',
          design: 'skipped',
          tasks: 'pending',
        },
      },
      active_changes: [
        {
          change_id: 'ch-1',
          change_key: 'NPF-34.1',
          change_slug: 'npf-web-core-manager-npf-34-1',
          phase: 'APPLYING',
          repository_name: 'npf-web-core-manager',
          tasks_completed: 4,
          tasks_total: 14,
          elapsed_seconds: 120,
          is_stalled: false,
          story_key: 'NPF-34',
          story_tasks_completed: 4,
          story_tasks_total: 14,
          story_progress_pct: 29,
          agent_name: 'npf-implementer-agent',
          artifact_status: { proposal: 'done', specs: 'done', design: 'skipped', tasks: 'pending' },
        },
        {
          change_id: 'ch-2',
          change_key: 'NPF-35.1',
          change_slug: 'npf-svc-core-manager-npf-35-1',
          phase: 'APPLYING',
          repository_name: 'npf-svc-core-manager',
          tasks_completed: 2,
          tasks_total: 6,
          elapsed_seconds: 60,
          is_stalled: false,
          story_key: 'NPF-35',
          story_tasks_completed: 2,
          story_tasks_total: 6,
          story_progress_pct: 33,
          agent_name: 'npf-planner-agent',
          artifact_status: { proposal: 'done', specs: 'pending', design: 'pending', tasks: 'pending' },
        },
      ],
    },
    progress_summary: {
      stories_done: 12,
      stories_active: 2,
      stories_planning: 1,
      stories_pending: 3,
      stories_blocked_dep: 1,
      stories_blocked_human: 1,
      stories_total: 20,
      tasks_completed: 40,
      tasks_total: 80,
      unestimated_stories_count: 1,
      phase_distribution: [
        { phase: 'PENDING', stories_count: 3, changes_count: 3, tasks_total: 0, tasks_completed: 0 },
        { phase: 'PLANNING', stories_count: 1, changes_count: 1, tasks_total: 5, tasks_completed: 0 },
        { phase: 'READY', stories_count: 2, changes_count: 2, tasks_total: 10, tasks_completed: 0 },
        { phase: 'APPLYING', stories_count: 1, changes_count: 2, tasks_total: 20, tasks_completed: 6 },
        { phase: 'VERIFYING', stories_count: 1, changes_count: 1, tasks_total: 5, tasks_completed: 5 },
        { phase: 'ARCHIVED', stories_count: 12, changes_count: 12, tasks_total: 40, tasks_completed: 40 },
      ],
    },
    throughput: {
      window_24h: makeBuckets(24, 3600_000, 1),
      window_7d: makeBuckets(7, 86400_000, 2),
      tasks_completed_24h: 18,
      tasks_completed_7d: 64,
      changes_completed_24h: 2,
      changes_completed_7d: 11,
      stories_completed_24h: 1,
      stories_completed_7d: 9,
      tasks_completed_prev_7d: 50,
      changes_completed_prev_7d: 9,
      stories_completed_prev_7d: 7,
      tasks_per_hour_24h: 0.75,
      tasks_per_day_7d: 9.1,
      trend_pct: 12.5,
      trend_direction: 'UP',
      trend_7d_pct: 28.6,
      trend_7d_direction: 'UP',
      avg_change_cycle_minutes: 42,
    },
    repository_coverage: [
      {
        repository_id: 'r1',
        repository_name: 'npf-web-core-manager',
        repo_type: 'WEB',
        has_openspec: true,
        specs_count: 12,
        coverage_pct: 88,
        active_changes_count: 1,
        archived_changes_count: 8,
        openspec_version: '2.4.1',
      },
      {
        repository_id: 'r2',
        repository_name: 'npf-lib-utils',
        repo_type: 'LIB',
        has_openspec: false,
        specs_count: 0,
        coverage_pct: null,
        active_changes_count: 0,
        archived_changes_count: 0,
      },
      {
        repository_id: 'r3',
        repository_name: 'npf-svc-core-manager',
        repo_type: 'SERVICE',
        has_openspec: true,
        specs_count: 20,
        coverage_pct: null,
        active_changes_count: 1,
        archived_changes_count: 15,
      },
    ],
    ...overrides,
  };
}

function makeStoryDetail(key: string): Story {
  return {
    id: `id-${key}`,
    project_id: 'proj-1',
    key,
    story_number: 34,
    change_sequence: 1,
    title: 'Cockpit enrichment detail',
    external_refs: [],
    status: 'IN_PROGRESS',
    pipeline_stage: 'APPLYING',
    priority: 'HIGH',
    position: 1,
    tasks_total: 14,
    tasks_completed: 4,
    progress_pct: 29,
    open_questions_count: 0,
    changes: [
      {
        id: 'ch-1',
        project_id: 'proj-1',
        story_id: `id-${key}`,
        story_key: key,
        repository_id: 'r1',
        repository_name: 'npf-web-core-manager',
        key: `${key}.1`,
        name: 'Change 1',
        change_slug: 'npf-web-core-manager-npf-34-1',
        phase: 'APPLYING',
        sync_state: 'SYNCED',
        origin: 'NATIVE',
        is_planning_complete: true,
        skip_specs: false,
        artifact_status: { proposal: 'done', specs: 'done', design: 'done', tasks: 'pending' },
        tasks_total: 14,
        tasks_completed: 4,
        open_questions_count: 0,
        artifacts: [
          {
            id: 'art-1',
            change_id: 'ch-1',
            artifact_id: 'proposal',
            rel_path: 'proposal.md',
            content: '# Proposal',
            source_sha256: 'abc123456789',
            review_status: 'UNREVIEWED',
            synced_at: '2026-12-24T00:00:00Z',
          },
        ],
      },
    ],
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
  };
}

function makeChangeDetail(ref: string): Change {
  return {
    id: ref,
    project_id: 'proj-1',
    story_id: 's-active',
    story_key: 'NPF-34',
    repository_id: 'r1',
    repository_name: 'npf-web-core-manager',
    key: ref,
    name: ref,
    change_slug: `slug-${ref}`,
    phase: 'APPLYING',
    sync_state: 'SYNCED',
    origin: 'NATIVE',
    is_planning_complete: true,
    skip_specs: false,
    artifact_status: { proposal: 'done', specs: 'done', design: 'done', tasks: 'pending' },
    tasks_total: 2,
    tasks_completed: 1,
    open_questions_count: 0,
    tasks: [
      {
        id: 't1',
        change_id: ref,
        task_code: '1.1',
        title: 'Tarea uno',
        is_completed: true,
        position: 1,
        synced_at: '2026-12-24T00:00:00Z',
      },
    ],
    artifacts: [
      {
        id: 'art-prop',
        change_id: ref,
        artifact_id: 'proposal',
        rel_path: 'proposal.md',
        content: '# Proposal content',
        source_sha256: 'deadbeef1234',
        review_status: 'UNREVIEWED',
        synced_at: '2026-12-24T00:00:00Z',
      },
    ],
  };
}

const SearchProbe: React.FC = () => {
  const location = useLocation();
  return <div data-testid="search-probe">{`${location.pathname}${location.search}`}</div>;
};

function renderCockpit(initialEntry = '/projects/NPF') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route
            path="/projects/:projectKey"
            element={
              <>
                <ProjectOperationsDashboard projectKey="NPF" />
                <SearchProbe />
              </>
            }
          />
          <Route path="/projects/:projectKey/stories/:storyRef" element={<SearchProbe />} />
          <Route path="/projects/:projectKey/changes/:ref" element={<SearchProbe />} />
          <Route path="/" element={<div>Home</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...result, queryClient };
}

describe('cockpitFormatters', () => {
  it('normalizes 6 OpenSpec phases in canonical order and falls back to null when missing', () => {
    expect(buildPhaseDistribution(undefined)).toBeNull();
    expect(buildPhaseDistribution({ phase_distribution: [] })).toBeNull();

    const result = buildPhaseDistribution({
      phase_distribution: [
        { phase: 'ARCHIVED', stories_count: 5, changes_count: 5, tasks_total: 10, tasks_completed: 10 },
        { phase: 'PENDING', stories_count: 2, changes_count: 2, tasks_total: 0, tasks_completed: 0 },
      ],
    });
    expect(result).toHaveLength(6);
    expect(result?.map((r) => r.phase)).toEqual([
      'PENDING',
      'PLANNING',
      'READY',
      'APPLYING',
      'VERIFYING',
      'ARCHIVED',
    ]);
    expect(result?.[0].stories_count).toBe(2);
    expect(result?.[2].stories_count).toBe(0);
    expect(result?.[5].stories_count).toBe(5);
  });

  it('separates execution_state PENDING from blocked and planning in STATUS mode', () => {
    expect(getExecutionStateMeta('PENDING').label).toBe('Pendiente');
    const items = [
      makeQueueItem({ id: '1', key: 'A', execution_state: 'IN_PROGRESS' }),
      makeQueueItem({ id: '2', key: 'B', execution_state: 'PLANNING' }),
      makeQueueItem({ id: '3', key: 'C', execution_state: 'PENDING' }),
      makeQueueItem({ id: '4', key: 'D', execution_state: 'BLOCKED_DEPENDENCY' }),
    ];
    const groups = groupPendingQueue(items, 'STATUS');
    expect(groups.map((g) => g.id)).toEqual(['ACTIVE', 'PLANNING', 'PENDING', 'BLOCKED']);
    expect(groups[2].items.map((i) => i.key)).toEqual(['C']);
    expect(groups[3].items.map((i) => i.key)).toEqual(['D']);
  });

  it('formats throughput 24H/7D, trends, agent labels, realtime badges, and sanitized errors', () => {
    const throughput = makeFullDashboard().throughput!;
    const summary7d = getThroughputSummary(throughput, '7D', 'STORIES');
    expect(summary7d.total).toBe(9);
    expect(summary7d.previousTotal).toBe(7);
    expect(summary7d.trendPct).toBe(28.6);
    expect(summary7d.trendDirection).toBe('UP');

    const summary24h = getThroughputSummary(throughput, '24H', 'TASKS');
    expect(summary24h.total).toBe(18);
    expect(summary24h.previousTotal).toBeNull();
    expect(summary24h.trendPct).toBe(12.5);

    expect(formatTrendBadge(28.6, 'UP')).toBe('+28.6%');
    expect(formatTrendBadge(-12, 'DOWN')).toBe('-12%');
    expect(formatTrendBadge(0, 'FLAT')).toBe('0%');
    expect(formatActiveAgentLabel('npf-implementer-agent')).toBe('implementer');
    expect(formatActiveAgentLabel(null)).toBeNull();
    expect(formatRealtimeBadge('CONNECTED').label).toBe('Live');
    expect(formatRealtimeBadge('RECONNECTING').label).toBe('Reconectando');
    expect(formatRealtimeBadge('POLLING').label).toBe('Polling');

    const sanitized = mapCockpitError(new ApiError(500, 'INTERNAL', 'secret-token-leak'), 'NPF');
    expect(sanitized).toMatch(/servidor no pudo cargar/i);
    expect(sanitized).not.toContain('secret-token-leak');
  });
});

describe('ProjectOperationsDashboard', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('renders canonical desktop/mobile containers, 6-phase progress, repo coverage, multi-agent health, and PENDING bucket', async () => {
    const user = userEvent.setup();
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/pipeline-metrics')) {
        return new Response(JSON.stringify(makePipelineMetrics()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/dashboard')) {
        return new Response(JSON.stringify(makeFullDashboard()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/users/me')) {
        return new Response(JSON.stringify(makeProfile()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/changes/NPF-35.1')) {
        return new Response(JSON.stringify(makeChangeDetail('NPF-35.1')), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/projects/NPF')) {
        return new Response(JSON.stringify(makeProject()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const { container } = renderCockpit('/projects/NPF');

    await waitFor(() => {
      expect(container.querySelector('[data-container="cockpit-view"]')).not.toBeNull();
    });

    for (const name of [
      'cockpit-header',
      'cockpit-sse-status',
      'cockpit-kpis',
      'cockpit-kpi-human-attention',
      'cockpit-kpi-engine-health',
      'cockpit-kpi-queue',
      'cockpit-kpi-velocity',
      'cockpit-metrics-row',
      'cockpit-progress-panel',
      'cockpit-repo-coverage',
      'cockpit-throughput-panel',
      'cockpit-focus-section',
      'cockpit-active-focus-banner',
      'cockpit-active-agents-list',
      'cockpit-blockers-tray',
      'cockpit-columns',
      'cockpit-pending-queue-panel',
      'cockpit-recent-closures-panel',
      'pipeline-telemetry-section',
    ]) {
      expect(container.querySelector(`[data-container="${name}"]`)).not.toBeNull();
    }

    // Responsive grid classes (2x2 mobile / 4 cols desktop)
    const kpisEl = container.querySelector('[data-container="cockpit-kpis"]') as HTMLElement;
    expect(kpisEl.className).toContain('grid-cols-2');
    expect(kpisEl.className).toContain('lg:grid-cols-4');
    expect(
      (container.querySelector('[data-container="cockpit-metrics-row"]') as HTMLElement).className,
    ).toContain('grid-cols-1');
    expect(
      (container.querySelector('[data-container="cockpit-columns"]') as HTMLElement).className,
    ).toContain('grid-cols-1');

    // Header SSE live badge (not hardcoded "Auto-sync 4s") and metadata
    const headerEl = container.querySelector('[data-container="cockpit-header"]') as HTMLElement;
    expect(headerEl).toHaveTextContent('Polling');
    expect(headerEl).not.toHaveTextContent('Auto-sync 4s');
    expect(headerEl).toHaveTextContent('/workspace/np-factory');
    expect(headerEl).toHaveTextContent('OpenSpec v2.4.1');

    // Engine health multi-agent + active focus stepper
    expect(container.querySelector('[data-container="cockpit-kpi-engine-health"]')).toHaveTextContent(
      '2 agentes activos',
    );
    const focusEl = container.querySelector(
      '[data-container="cockpit-active-focus-banner"]',
    ) as HTMLElement;
    expect(focusEl).toHaveTextContent('implementer');
    expect(within(focusEl).getByText('proposal')).toBeInTheDocument();
    expect(within(focusEl).getByText('specs')).toBeInTheDocument();
    expect(within(focusEl).getByText('design')).toBeInTheDocument();
    expect(within(focusEl).getByText('tasks')).toBeInTheDocument();

    // Queue KPI shows stories_pending explicitly
    expect(container.querySelector('[data-container="cockpit-kpi-queue"]')).toHaveTextContent(
      '3 pending',
    );

    // Velocity KPI shows 7D closed stories + trend + 24H pulse
    const velEl = container.querySelector('[data-container="cockpit-kpi-velocity"]') as HTMLElement;
    expect(velEl).toHaveTextContent('9');
    expect(velEl).toHaveTextContent('+28.6%');
    expect(velEl).toHaveTextContent('24H: 18 tareas');

    // 6-phase progress toggle Historias <-> Tareas
    const progressEl = container.querySelector(
      '[data-container="cockpit-progress-panel"]',
    ) as HTMLElement;
    expect(progressEl).toHaveTextContent('Pending: 3');
    expect(progressEl).toHaveTextContent('Archived: 12');
    await user.click(within(progressEl).getByRole('button', { name: 'Tareas' }));
    expect(progressEl).toHaveTextContent('Applying: 6/20');
    expect(progressEl).toHaveTextContent('Archived: 40/40');

    // Repository coverage links & null handling
    const repoCovEl = container.querySelector(
      '[data-container="cockpit-repo-coverage"]',
    ) as HTMLElement;
    expect(within(repoCovEl).getByRole('link', { name: /Ver mapa/i })).toHaveAttribute(
      'href',
      '/projects/NPF/repositories',
    );
    expect(within(repoCovEl).getByRole('link', { name: /npf-web-core-manager/i })).toHaveAttribute(
      'href',
      '/projects/NPF/repositories/npf-web-core-manager',
    );
    expect(repoCovEl).toHaveTextContent('88%');
    expect(repoCovEl).toHaveTextContent('Sin OpenSpec');
    expect(repoCovEl).toHaveTextContent('—');

    // Throughput 7D + Stories toggle
    const throughputEl = container.querySelector(
      '[data-container="cockpit-throughput-panel"]',
    ) as HTMLElement;
    await user.click(within(throughputEl).getByRole('button', { name: '7D' }));
    await user.click(within(throughputEl).getByRole('button', { name: 'Stories' }));
    expect(throughputEl).toHaveTextContent('Total 7D: 9 stories');
    expect(throughputEl).toHaveTextContent('Prev. 7D: 7');
    expect(throughputEl).toHaveTextContent('42 min');

    // Blocker tray tactile tabs keep whitespace-nowrap
    const trayEl = container.querySelector('[data-container="cockpit-blockers-tray"]') as HTMLElement;
    const humanTab = within(trayEl).getByRole('button', { name: /Humano \(1\)/i });
    expect(humanTab.className).toContain('whitespace-nowrap');

    // PENDING execution_state is grouped in its own bucket, NOT inside BLOCKED
    const queueEl = container.querySelector(
      '[data-container="cockpit-pending-queue-panel"]',
    ) as HTMLElement;
    const pendingBucket = queueEl.querySelector('[data-queue-group="PENDING"]') as HTMLElement;
    const blockedBucket = queueEl.querySelector('[data-queue-group="BLOCKED"]') as HTMLElement;
    expect(pendingBucket).not.toBeNull();
    expect(pendingBucket).toHaveTextContent('Cola inicial (PENDING)');
    expect(pendingBucket).toHaveTextContent('NPF-36');
    expect(pendingBucket).toHaveTextContent('Pendiente');
    expect(blockedBucket).not.toHaveTextContent('NPF-36');
    expect(blockedBucket).toHaveTextContent('NPF-37');

    // Switch queue to Por Módulo
    await user.click(within(queueEl).getByRole('button', { name: 'Por Módulo' }));
    expect(queueEl).toHaveTextContent('NPF-E2: Cockpit');

    // Batch closures (>= 3 within 120s) and switch to Changes tab
    const closuresEl = container.querySelector(
      '[data-container="cockpit-recent-closures-panel"]',
    ) as HTMLElement;
    expect(closuresEl).toHaveTextContent('Lote de 3 cierres');
    await user.click(within(closuresEl).getByRole('button', { name: /Changes \(1\)/i }));
    expect(closuresEl).toHaveTextContent('NPF-20.1');

    // Clicking parallel active agent navigates directly to ChangeInspectView without Sheet overlay
    const agentsList = container.querySelector(
      '[data-container="cockpit-active-agents-list"]',
    ) as HTMLElement;
    await user.click(within(agentsList).getByRole('button', { name: /NPF-35.1/i }));
    await waitFor(() => {
      expect(screen.getByTestId('search-probe')).toHaveTextContent('/projects/NPF/changes/NPF-35.1');
      expect(document.querySelector('[data-container="change-inspect-sheet"]')).toBeNull();
    });
  });

  it('shows stalled banner when next_work is ineligible and no active changes exist, and supports legacy fallback without phase_distribution', async () => {
    const legacyDashboard = makeFullDashboard({
      next_work: {
        project_key: 'NPF',
        eligible: false,
        require_approval: true,
        message: 'Todos los changes están esperando aprobación web.',
        selected: null,
        exclusions: {
          blocked_questions: 1,
          pending_dependencies: 0,
          unapproved_or_stale: 2,
          planning_or_pending: 0,
          verifying_ready_to_archive: 1,
          empty_tasks: 0,
        },
        has_constitution: true,
      },
      engine_health: {
        status: 'BLOCKED',
        threshold_seconds: 3600,
        active_agents_count: 0,
        active_change: null,
        active_changes: [],
      },
      progress_summary: {
        stories_done: 4,
        stories_active: 1,
        stories_planning: 2,
        stories_blocked_dep: 1,
        stories_blocked_human: 0,
        stories_total: 8,
        tasks_completed: 10,
        tasks_total: 20,
        unestimated_stories_count: 0,
      },
    });

    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/pipeline-metrics')) {
        return new Response(JSON.stringify(makePipelineMetrics()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/dashboard')) {
        return new Response(JSON.stringify(legacyDashboard), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/users/me')) {
        return new Response(JSON.stringify(makeProfile()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(makeProject()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const { container } = renderCockpit('/projects/NPF');
    await waitFor(() => {
      expect(container.querySelector('[data-container="cockpit-stalled-banner"]')).not.toBeNull();
    });
    expect(container.querySelector('[data-container="cockpit-stalled-banner"]')).toHaveTextContent(
      'Todos los changes están esperando aprobación web.',
    );
    expect(container.querySelector('[data-container="cockpit-progress-panel"]')).toHaveTextContent(
      'Done: 4',
    );
    expect(container.querySelector('[data-container="cockpit-progress-panel"]')).toHaveTextContent(
      'Bloqueadas: 1',
    );
  });

  it('renders loading state, sanitized error state without secrets, and recovers via Reintentar', async () => {
    const user = userEvent.setup();
    let mode: 'loading' | 'error' | 'ok' = 'loading';
    const deferred: { resolve: ((res: Response) => void) | null } = { resolve: null };

    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/pipeline-metrics')) {
        return new Response(JSON.stringify(makePipelineMetrics()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/dashboard')) {
        if (mode === 'loading') {
          return new Promise<Response>((resolve) => {
            deferred.resolve = resolve;
          });
        }
        if (mode === 'error') {
          return new Response(JSON.stringify({ code: 'INTERNAL', message: 'db-password-secret' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify(makeFullDashboard()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/users/me')) {
        return new Response(JSON.stringify(makeProfile()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(makeProject()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const { container } = renderCockpit('/projects/NPF');

    const loadingEl = container.querySelector('[data-container="cockpit-loading-state"]');
    expect(loadingEl).not.toBeNull();
    expect(loadingEl).toHaveAttribute('aria-busy', 'true');

    mode = 'error';
    deferred.resolve?.(
      new Response(JSON.stringify({ code: 'INTERNAL', message: 'db-password-secret' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await waitFor(() => {
      expect(container.querySelector('[data-container="cockpit-error-state"]')).not.toBeNull();
    });
    const errorEl = container.querySelector('[data-container="cockpit-error-state"]') as HTMLElement;
    expect(errorEl).toHaveAttribute('role', 'alert');
    expect(errorEl).not.toHaveTextContent('db-password-secret');

    mode = 'ok';
    await user.click(within(errorEl).getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => {
      expect(container.querySelector('[data-container="cockpit-view"]')).not.toBeNull();
    });
  });

  it('redirects ?story= deep link immediately without fetching dashboard or mounting drawers, and navigates directly from ARTIFACT_APPROVAL and Ver Story', async () => {
    const fetchSpy = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/pipeline-metrics')) {
        return new Response(JSON.stringify(makePipelineMetrics()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/dashboard')) {
        return new Response(
          JSON.stringify(
            makeFullDashboard({
              human_attention: {
                total: 1,
                open_questions_count: 0,
                pending_approvals_count: 1,
                stalled_changes_count: 0,
                items: [
                  {
                    id: 'rev-art-1',
                    kind: 'ARTIFACT_APPROVAL',
                    severity: 'HIGH',
                    title: 'Aprobar spec de UI',
                    story_key: 'NPF-34',
                    change_id: 'ch-1',
                    change_key: 'NPF-34.1',
                    artifact_rel_path: 'specs/ui/spec.md',
                    artifact_review_state: 'UNREVIEWED',
                    pending_dependency_keys: [],
                  },
                ],
              },
            }),
          ),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/users/me')) {
        return new Response(JSON.stringify(makeProfile()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(makeProject()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    globalThis.fetch = fetchSpy as typeof fetch;

    const redirectRender = renderCockpit('/projects/NPF?story=NPF-34');
    await waitFor(() => {
      expect(screen.getByTestId('search-probe')).toHaveTextContent('/projects/NPF/stories/NPF-34');
    });
    expect(document.querySelector('[data-container="story-detail-sheet"]')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    redirectRender.unmount();

    const user = userEvent.setup();
    const trayRender = renderCockpit('/projects/NPF');
    const trayEl = (await waitFor(() => {
      const el = document.querySelector('[data-container="cockpit-blockers-tray"]');
      expect(el).not.toBeNull();
      return el;
    })) as HTMLElement;
    await user.click(within(trayEl).getByRole('button', { name: /Aprobar spec de UI/i }));
    await waitFor(() => {
      expect(screen.getByTestId('search-probe')).toHaveTextContent(
        '/projects/NPF/changes/NPF-34.1?panel=specs&artifact=specs%2Fui%2Fspec.md',
      );
      expect(document.querySelector('[data-container="change-inspect-sheet"]')).toBeNull();
    });
    trayRender.unmount();

    renderCockpit('/projects/NPF');
    const focusEl = (await waitFor(() => {
      const el = document.querySelector('[data-container="cockpit-active-focus-banner"]');
      expect(el).not.toBeNull();
      return el;
    })) as HTMLElement;
    await user.click(within(focusEl).getByRole('button', { name: 'Ver Story' }));
    await waitFor(() => {
      expect(screen.getByTestId('search-probe')).toHaveTextContent('/projects/NPF/stories/NPF-34');
      expect(document.querySelector('[data-container="story-detail-sheet"]')).toBeNull();
    });
  });

  it('keeps Zones 1-4 intact when /pipeline-metrics returns 404 (pre-0.16.0 backend)', async () => {
    const fetchSpy = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/pipeline-metrics')) {
        return new Response(JSON.stringify({ detail: 'Not Found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/dashboard')) {
        return new Response(JSON.stringify(makeFullDashboard()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/users/me')) {
        return new Response(JSON.stringify(makeProfile()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(makeProject()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    globalThis.fetch = fetchSpy as typeof fetch;

    const { container } = renderCockpit('/projects/NPF');
    await waitFor(() => {
      expect(
        container.querySelector('[data-container="pipeline-telemetry-error-state"]'),
      ).not.toBeNull();
    });
    expect(container.querySelector('[data-container="cockpit-kpis"]')).not.toBeNull();
    expect(container.querySelector('[data-container="cockpit-columns"]')).not.toBeNull();
    const errorEl = container.querySelector(
      '[data-container="pipeline-telemetry-error-state"]',
    ) as HTMLElement;
    expect(errorEl).toHaveAttribute('role', 'alert');
    expect(errorEl).toHaveTextContent('npf-svc-core-manager >= 0.16.0');
    const telemetryCalls = fetchSpy.mock.calls.filter((call) =>
      String(call[0]).includes('/pipeline-metrics'),
    );
    expect(telemetryCalls).toHaveLength(1);
  });
});
