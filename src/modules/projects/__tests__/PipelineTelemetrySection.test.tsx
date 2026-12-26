import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../services/apiClient';
import { PipelineMetricsResponse } from '../../../types';
import { PipelineTelemetrySection } from '../PipelineTelemetrySection';
import {
  formatAgentDisplayLabel,
  formatAuthorTypeLabel,
  formatDurationHours,
  formatModelDisplayLabel,
  formatRatePct,
  formatSharePct,
  formatTelemetryTrend,
  getBottleneckBadgeMeta,
  mapPipelineTelemetryError,
} from '../pipelineTelemetryFormatters';

function makeMetrics(overrides?: Partial<PipelineMetricsResponse>): PipelineMetricsResponse {
  return {
    project_id: 'proj-1',
    project_key: 'NPF',
    window_key: '30d',
    window_days: 30,
    window_start: '2026-11-25T00:00:00Z',
    generated_at: '2026-12-25T15:30:00Z',
    phase_durations: [
      {
        phase: 'PLANNING',
        sample_count: 4,
        avg_seconds: 5400,
        median_seconds: 3600,
        avg_hours: 1.5,
        median_hours: 1.0,
        active_count: 2,
      },
      {
        phase: 'APPLYING',
        sample_count: 5,
        avg_seconds: 16200,
        median_seconds: 14400,
        avg_hours: 4.5,
        median_hours: 4.0,
        active_count: 1,
      },
      {
        phase: 'VERIFYING',
        sample_count: 3,
        avg_seconds: 1800,
        median_seconds: 1200,
        avg_hours: 0.5,
        median_hours: 0.33,
        active_count: 1,
      },
    ],
    retries: {
      review_retries_total: 2,
      qa_retries_total: 0,
      review_rejected_changes_count: 1,
      qa_rejected_changes_count: 0,
      review_denominator_changes_count: 4,
      qa_denominator_changes_count: 3,
      review_rejection_rate_pct: 25.0,
      qa_rejection_rate_pct: 0.0,
    },
    throughput: {
      archived_changes_total: 6,
      archived_changes_prev_window: 4,
      trend_pct: 50.0,
      trend_direction: 'UP',
      by_period: [
        { bucket_start: '2026-12-01T00:00:00Z', label: '01/12', archived_changes_count: 2 },
        { bucket_start: '2026-12-08T00:00:00Z', label: '08/12', archived_changes_count: 1 },
        { bucket_start: '2026-12-15T00:00:00Z', label: '15/12', archived_changes_count: 3 },
      ],
      by_repository: [
        {
          repository_id: 'r-1',
          repository_name: 'npf-svc-core-manager',
          repo_type: 'SERVICE',
          archived_changes_count: 4,
          active_changes_count: 1,
          blocked_changes_count: 2,
          review_retries_total: 3,
          qa_retries_total: 1,
          avg_applying_hours: 4.5,
        },
        {
          repository_id: 'r-2',
          repository_name: 'npf-web-core-manager',
          repo_type: 'WEB',
          archived_changes_count: 2,
          active_changes_count: 1,
          blocked_changes_count: 0,
          review_retries_total: 0,
          qa_retries_total: 0,
          avg_applying_hours: null,
        },
        {
          repository_id: 'r-3',
          repository_name: 'npf-mcp-core-manager',
          repo_type: 'MCP',
          archived_changes_count: 0,
          active_changes_count: 0,
          blocked_changes_count: 0,
          review_retries_total: 0,
          qa_retries_total: 0,
          avg_applying_hours: 0.5,
        },
      ],
      bottleneck: {
        phase: 'APPLYING',
        repository_id: 'r-1',
        repository_name: 'npf-svc-core-manager',
        reason: '2 cambios bloqueados y 3 reintentos de revisión en npf-svc-core-manager',
        severity: 'CRITICAL',
      },
    },
    agent_distribution: [
      {
        agent_name: 'npf-implementer-agent',
        model: 'claude-sonnet',
        author_type: 'ANTIGRAVITY',
        executions_count: 3,
        share_pct: 60.0,
      },
      {
        agent_name: null,
        model: null,
        author_type: 'USER',
        executions_count: 1,
        share_pct: 20.0,
      },
      {
        agent_name: null,
        model: null,
        author_type: 'SYSTEM',
        executions_count: 1,
        share_pct: 20.0,
      },
    ],
    model_distribution: [
      {
        model: 'claude-sonnet',
        is_attributed: true,
        executions_count: 2,
        share_pct: 50.0,
      },
      {
        model: null,
        is_attributed: false,
        executions_count: 2,
        share_pct: 50.0,
      },
    ],
    active_agents_snapshot: [
      { agent_name: 'npf-implementer-agent', changes_count: 1 },
    ],
    data_quality: {
      total_phase_transitions_in_window: 12,
      total_story_logs_in_window: 4,
      story_logs_with_model_count: 2,
      story_logs_with_agent_count: 3,
      has_sufficient_phase_data: true,
      has_model_metadata: true,
    },
    ...overrides,
  };
}

function renderSection(projectKey = 'NPF') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/projects/${projectKey}`]}>
        <Routes>
          <Route
            path="/projects/:projectKey"
            element={<PipelineTelemetrySection projectKey={projectKey} />}
          />
          <Route
            path="/projects/:projectKey/repositories/:repoRef"
            element={<div data-testid="repo-route">Repo</div>}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('pipelineTelemetryFormatters', () => {
  it('formats durations honestly including sub-hour without seconds', () => {
    expect(formatDurationHours(null, null)).toBe('—');
    expect(formatDurationHours(undefined)).toBe('—');
    expect(formatDurationHours(Number.NaN)).toBe('—');
    expect(formatDurationHours(-1)).toBe('—');
    expect(formatDurationHours(4.5, null)).toBe('4.5 h');
    expect(formatDurationHours(1.0, 3600)).toBe('1.0 h');
    expect(formatDurationHours(0.5, 1800)).toBe('30m');
    expect(formatDurationHours(0.5)).toBe('30m');
    expect(formatDurationHours(0.01)).toBe('< 1m');
    expect(formatDurationHours(0)).toBe('0m');
    expect(formatDurationHours(0.999, 3595)).toBe('1.0 h');
  });

  it('formats rates, shares, trends, labels, severities, and sanitized errors', () => {
    expect(formatRatePct(null)).toBe('—');
    expect(formatRatePct(25)).toBe('25.0%');
    expect(formatSharePct(33.333)).toBe('33.3%');
    expect(formatTelemetryTrend(50.0, 'UP')).toEqual({ text: '+50%', direction: 'UP' });
    expect(formatTelemetryTrend(-12.5, 'DOWN')).toEqual({ text: '-12.5%', direction: 'DOWN' });
    expect(formatTelemetryTrend(0, 'FLAT')).toEqual({ text: '0%', direction: 'FLAT' });
    expect(formatTelemetryTrend(null, null)).toBeNull();
    expect(formatTelemetryTrend(10, null)).toBeNull();

    expect(formatModelDisplayLabel('claude-sonnet', true)).toBe('claude-sonnet');
    expect(formatModelDisplayLabel(null, false)).toBe('Sin modelo atribuido');
    expect(formatModelDisplayLabel('ghost', false)).toBe('Sin modelo atribuido');
    expect(formatAgentDisplayLabel('npf-implementer-agent')).toBe('npf-implementer-agent');
    expect(formatAgentDisplayLabel(null)).toBe('Sin agente');
    expect(formatAuthorTypeLabel('ANTIGRAVITY')).toBe('Agente');
    expect(formatAuthorTypeLabel('USER')).toBe('Usuario');
    expect(formatAuthorTypeLabel('SYSTEM')).toBe('Sistema');
    expect(getBottleneckBadgeMeta('CRITICAL').label).toBe('CRITICAL');
    expect(getBottleneckBadgeMeta('WARNING').label).toBe('WARNING');
    expect(getBottleneckBadgeMeta('INFO').label).toBe('INFO');

    expect(mapPipelineTelemetryError(new ApiError(404, 'PROJECT_NOT_FOUND', 'missing'), 'NPF')).toMatch(
      /No se encontró el proyecto NPF/,
    );
    expect(mapPipelineTelemetryError(new ApiError(404, 'HTTP_ERROR', 'Not Found'), 'NPF')).toMatch(
      /npf-svc-core-manager >= 0\.16\.0/,
    );
    expect(mapPipelineTelemetryError(new ApiError(403, 'FORBIDDEN', 'secret'), 'NPF')).not.toContain(
      'secret',
    );
    expect(mapPipelineTelemetryError(new ApiError(401, 'UNAUTHORIZED', 'tok'), 'NPF')).toMatch(
      /sesión ha expirado/,
    );
    expect(mapPipelineTelemetryError(new ApiError(422, 'VALIDATION_ERROR', 'bad'), 'NPF')).toMatch(
      /ventana de telemetría/,
    );
    expect(mapPipelineTelemetryError(new ApiError(500, 'INTERNAL', 'db-secret'), 'NPF')).not.toContain(
      'db-secret',
    );
    expect(mapPipelineTelemetryError(new Error('Failed to fetch'), 'NPF')).toMatch(
      /No se pudo conectar/,
    );
  });
});

describe('PipelineTelemetrySection', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('renders KPIs, bottleneck, SVG chart tooltip, repositories, agents/models, and switches windows', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const w = url.searchParams.get('window_days') ?? '30';
      const key = w === 'all' ? 'all' : (`${w}d` as '7d' | '30d' | '90d');
      return new Response(
        JSON.stringify(
          makeMetrics({
            window_key: key,
            window_days: w === 'all' ? null : Number(w),
          }),
        ),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { container } = renderSection('NPF');

    await waitFor(() => {
      expect(container.querySelector('[data-container="pipeline-telemetry-kpis"]')).not.toBeNull();
    });

    // Default 30d request and aria-pressed
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      '/api/v1/projects/NPF/pipeline-metrics?window_days=30',
    );
    const selector = container.querySelector(
      '[data-container="pipeline-telemetry-window-selector"]',
    ) as HTMLElement;
    expect(within(selector).getByRole('button', { name: '30d' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Bottleneck banner
    const bottleneckEl = container.querySelector(
      '[data-container="pipeline-telemetry-bottleneck"]',
    ) as HTMLElement;
    expect(bottleneckEl).not.toBeNull();
    expect(bottleneckEl).toHaveTextContent('CRITICAL');
    expect(bottleneckEl).toHaveTextContent(
      '2 cambios bloqueados y 3 reintentos de revisión en npf-svc-core-manager',
    );
    expect(
      within(bottleneckEl).getByRole('link', { name: /npf-svc-core-manager/i }),
    ).toHaveAttribute('href', '/projects/NPF/repositories/npf-svc-core-manager');

    // KPIs
    const kpisEl = container.querySelector('[data-container="pipeline-telemetry-kpis"]') as HTMLElement;
    expect(kpisEl).toHaveTextContent('PLANNING');
    expect(kpisEl).toHaveTextContent('1.5 h');
    expect(kpisEl).toHaveTextContent('APPLYING');
    expect(kpisEl).toHaveTextContent('4.5 h');
    expect(kpisEl).toHaveTextContent('VERIFYING');
    expect(kpisEl).toHaveTextContent('30m');
    expect(kpisEl).toHaveTextContent('25.0%');
    expect(kpisEl).toHaveTextContent('1/4 · 2 reintentos');
    expect(kpisEl).toHaveTextContent('0.0%');
    expect(kpisEl).toHaveTextContent('6');
    expect(kpisEl).toHaveTextContent('+50%');

    // Native SVG chart hover tooltip
    const throughputEl = container.querySelector(
      '[data-container="pipeline-telemetry-throughput"]',
    ) as HTMLElement;
    const svgGroups = throughputEl.querySelectorAll('svg g');
    expect(svgGroups).toHaveLength(3);
    fireEvent.mouseEnter(svgGroups[2]);
    expect(throughputEl).toHaveTextContent('15/12: 3 archivados');
    fireEvent.mouseLeave(svgGroups[2]);

    // Repository breakdown (including 0.5h without seconds -> 30m and null -> —)
    const reposEl = container.querySelector(
      '[data-container="pipeline-telemetry-repositories"]',
    ) as HTMLElement;
    expect(
      within(reposEl).getByRole('link', { name: 'npf-svc-core-manager' }),
    ).toHaveAttribute('href', '/projects/NPF/repositories/npf-svc-core-manager');
    expect(reposEl).toHaveTextContent('4.5 h');
    expect(reposEl).toHaveTextContent('30m');
    expect(reposEl).toHaveTextContent('—');

    // Agents & models
    const agentsEl = container.querySelector(
      '[data-container="pipeline-telemetry-agents"]',
    ) as HTMLElement;
    expect(agentsEl).toHaveTextContent('npf-implementer-agent');
    expect(agentsEl).toHaveTextContent('(1)');
    expect(agentsEl).toHaveTextContent('Agente');
    expect(agentsEl).toHaveTextContent('Usuario');
    expect(agentsEl).toHaveTextContent('Sistema');
    expect(agentsEl).toHaveTextContent('claude-sonnet');
    expect(agentsEl).toHaveTextContent('Sin modelo atribuido');
    expect(agentsEl).toHaveTextContent('50.0%');

    // Switch windows: 7d -> 90d -> Todo
    await user.click(within(selector).getByRole('button', { name: '7d' }));
    await waitFor(() => {
      expect(String(fetchMock.mock.calls.at(-1)?.[0])).toContain('window_days=7');
    });
    expect(within(selector).getByRole('button', { name: '7d' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(within(selector).getByRole('button', { name: '90d' }));
    await waitFor(() => {
      expect(String(fetchMock.mock.calls.at(-1)?.[0])).toContain('window_days=90');
    });

    await user.click(within(selector).getByRole('button', { name: 'Todo' }));
    await waitFor(() => {
      expect(String(fetchMock.mock.calls.at(-1)?.[0])).toContain('window_days=all');
    });
  });

  it('renders honest null placeholders, empty states, and data_quality notices for window_days=all', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify(
          makeMetrics({
            window_key: 'all',
            window_days: null,
            window_start: null,
            phase_durations: [
              {
                phase: 'PLANNING',
                sample_count: 0,
                avg_seconds: null,
                median_seconds: null,
                avg_hours: null,
                median_hours: null,
                active_count: 0,
              },
              {
                phase: 'APPLYING',
                sample_count: 0,
                avg_seconds: null,
                median_seconds: null,
                avg_hours: null,
                median_hours: null,
                active_count: 0,
              },
              {
                phase: 'VERIFYING',
                sample_count: 0,
                avg_seconds: null,
                median_seconds: null,
                avg_hours: null,
                median_hours: null,
                active_count: 0,
              },
            ],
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
              archived_changes_prev_window: null,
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
          }),
        ),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    ) as typeof fetch;

    const { container } = renderSection('NPF');

    await waitFor(() => {
      expect(container.querySelector('[data-container="pipeline-telemetry-kpis"]')).not.toBeNull();
    });

    const sectionEl = container.querySelector(
      '[data-container="pipeline-telemetry-section"]',
    ) as HTMLElement;
    expect(container.querySelector('[data-container="pipeline-telemetry-bottleneck"]')).toBeNull();
    expect(sectionEl).not.toHaveTextContent('NaN');
    expect(sectionEl).not.toHaveTextContent('null');
    expect(sectionEl).not.toHaveTextContent('None');
    expect(sectionEl).toHaveTextContent('Sin cambios archivados registrados en esta ventana.');
    expect(sectionEl).toHaveTextContent('Sin métricas por repositorio en esta ventana.');
    expect(sectionEl).toHaveTextContent(
      'Aún no hay transiciones de fase completadas en esta ventana.',
    );
    expect(sectionEl).toHaveTextContent(
      'Sin metadatos de modelo registrados en esta ventana (story_logs.metadata.model).',
    );
  });

  it('shows loading state, degrades inline on 404 without retrying, and recovers from 500 via Reintentar', async () => {
    const user = userEvent.setup();
    let mode: 'pending' | '404' | '500' | 'ok' = 'pending';
    const pendingDeferred: { resolve: ((res: Response) => void) | null } = { resolve: null };

    const fetchMock = vi.fn().mockImplementation(async () => {
      if (mode === 'pending') {
        return new Promise<Response>((resolve) => {
          pendingDeferred.resolve = resolve;
        });
      }
      if (mode === '404') {
        return new Response(JSON.stringify({ detail: 'Not Found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (mode === '500') {
        return new Response(JSON.stringify({ code: 'INTERNAL', message: 'secret-stack' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(makeMetrics()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { container, unmount } = renderSection('NPF');
    const loadingEl = container.querySelector('[data-container="pipeline-telemetry-loading-state"]');
    expect(loadingEl).not.toBeNull();
    expect(loadingEl).toHaveAttribute('aria-busy', 'true');

    mode = '404';
    pendingDeferred.resolve?.(
      new Response(JSON.stringify({ detail: 'Not Found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await waitFor(() => {
      expect(
        container.querySelector('[data-container="pipeline-telemetry-error-state"]'),
      ).not.toBeNull();
    });
    const error404 = container.querySelector(
      '[data-container="pipeline-telemetry-error-state"]',
    ) as HTMLElement;
    expect(error404).toHaveAttribute('role', 'alert');
    expect(error404).toHaveTextContent('npf-svc-core-manager >= 0.16.0');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    unmount();

    // 500 -> Reintentar -> ok
    fetchMock.mockClear();
    mode = '500';
    const retryRender = renderSection('NPF');
    await waitFor(() => {
      expect(
        retryRender.container.querySelector('[data-container="pipeline-telemetry-error-state"]'),
      ).not.toBeNull();
    });
    const error500 = retryRender.container.querySelector(
      '[data-container="pipeline-telemetry-error-state"]',
    ) as HTMLElement;
    expect(error500).not.toHaveTextContent('secret-stack');

    mode = 'ok';
    await user.click(within(error500).getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => {
      expect(
        retryRender.container.querySelector('[data-container="pipeline-telemetry-kpis"]'),
      ).not.toBeNull();
    });
  });
});
