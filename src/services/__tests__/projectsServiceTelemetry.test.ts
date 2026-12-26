import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authStorage } from '../authStorage';
import { projectsService } from '../projectsService';
import { AuthTokenResponse, PipelineMetricsResponse } from '../../types';

function makeTokens(): AuthTokenResponse {
  return {
    access_token: 'access-telemetry',
    refresh_token: 'refresh-telemetry',
    token_type: 'bearer',
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    refresh_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    user: {
      id: 'user-1',
      username: 'atorres',
      email: 'atorres@example.com',
      full_name: 'Andrea Torres',
      primary_role: 'VIEWER',
      timezone: 'America/Santiago',
      is_active: true,
      is_system_admin: false,
    },
  };
}

function makeMetricsResponse(
  overrides?: Partial<PipelineMetricsResponse>,
): PipelineMetricsResponse {
  return {
    project_id: 'proj-1',
    project_key: 'NPF',
    window_key: '30d',
    window_days: 30,
    window_start: '2026-11-25T00:00:00Z',
    generated_at: '2026-12-25T12:00:00Z',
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

describe('projectsService.getProjectPipelineMetrics', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    authStorage.saveTokenResponse(makeTokens(), true);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('defaults to window_days=30, URL-encodes projectRef, and sends Authorization header', async () => {
    const payload = makeMetricsResponse();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await projectsService.getProjectPipelineMetrics('NPF/A B');

    expect(result).toEqual(payload);
    const calledUrl = String(fetchMock.mock.calls[0][0]);
    expect(calledUrl).toContain('/api/v1/projects/NPF%2FA%20B/pipeline-metrics?window_days=30');
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Authorization')).toBe(
      'Bearer access-telemetry',
    );
  });

  it.each([
    ['7', '7d', 7],
    ['30', '30d', 30],
    ['90', '90d', 90],
    ['all', 'all', null],
  ] as const)(
    'requests window_days=%s and returns typed response',
    async (windowParam, windowKey, windowDays) => {
      const payload = makeMetricsResponse({
        window_key: windowKey,
        window_days: windowDays,
      });
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(payload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = fetchMock as typeof fetch;

      const result = await projectsService.getProjectPipelineMetrics('NPF', windowParam);

      expect(result.window_key).toBe(windowKey);
      expect(result.window_days).toBe(windowDays);
      const calledUrl = new URL(String(fetchMock.mock.calls[0][0]));
      expect(calledUrl.pathname).toBe('/api/v1/projects/NPF/pipeline-metrics');
      expect(calledUrl.searchParams.get('window_days')).toBe(windowParam);
    },
  );
});
