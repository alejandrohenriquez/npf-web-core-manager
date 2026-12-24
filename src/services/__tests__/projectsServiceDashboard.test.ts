import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authStorage } from '../authStorage';
import { projectsService } from '../projectsService';
import { AuthTokenResponse, Project, ProjectsSummaryResponse } from '../../types';

function makeTokens(): AuthTokenResponse {
  return {
    access_token: 'access-dashboard',
    refresh_token: 'refresh-dashboard',
    token_type: 'bearer',
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    refresh_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    user: {
      id: 'user-1',
      username: 'atorres',
      email: 'atorres@example.com',
      full_name: 'Andrea Torres',
      primary_role: 'ADMIN',
      timezone: 'America/Santiago',
      is_active: true,
      is_system_admin: true,
    },
  };
}

function makeProject(overrides?: Partial<Project>): Project {
  return {
    id: 'proj-1',
    key: 'NPF',
    name: 'NP Factory',
    workspace_path: '/workspace/np-factory',
    status: 'ACTIVE',
    story_sequence: 10,
    epic_sequence: 2,
    progress_pct: 75,
    ungrouped_changes_count: 1,
    open_questions_count: 2,
    repositories_count: 6,
    synced_repositories_count: 6,
    stories_completed_count: 12,
    stories_total_count: 16,
    openspec_version: '2.4.1',
    is_openspec_outdated: false,
    last_synced_at: '2026-12-24T00:00:00Z',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  };
}

function makeSummary(overrides?: Partial<ProjectsSummaryResponse>): ProjectsSummaryResponse {
  return {
    total_projects_count: 3,
    active_projects_count: 2,
    connected_repositories_count: 7,
    synced_repositories_count: 6,
    open_questions_count: 4,
    blocking_questions_count: 2,
    stories_completed_count: 10,
    stories_total_count: 16,
    outdated_projects_count: 1,
    target_openspec_version: '2.4.1',
    last_sync_at: '2026-12-24T00:00:00Z',
    watcher_status: 'ONLINE',
    watcher_last_heartbeat_at: '2026-12-24T00:00:00Z',
    watcher_version: '0.1.0',
    ...overrides,
  };
}

describe('projectsService dashboard methods', () => {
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

  it('calls GET /api/v1/projects/summary and returns typed summary metrics', async () => {
    const summary = makeSummary();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(summary), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await projectsService.getProjectsSummary();

    expect(result).toEqual(summary);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/v1\/projects\/summary$/);
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Authorization')).toBe(
      'Bearer access-dashboard',
    );
  });

  it('builds query params cleanly in getProjectsPage omitting blanks and undefined values', async () => {
    const pagePayload = {
      items: [makeProject()],
      total: 65,
      limit: 50,
      offset: 50,
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(pagePayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await projectsService.getProjectsPage({
      q: '  npf  ',
      status: 'ARCHIVED',
      openspec_outdated: true,
      limit: 50,
      offset: 50,
    });

    expect(result).toEqual(pagePayload);
    const calledUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(calledUrl.pathname).toBe('/api/v1/projects');
    expect(calledUrl.searchParams.get('q')).toBe('npf');
    expect(calledUrl.searchParams.get('status')).toBe('ARCHIVED');
    expect(calledUrl.searchParams.get('openspec_outdated')).toBe('true');
    expect(calledUrl.searchParams.get('limit')).toBe('50');
    expect(calledUrl.searchParams.get('offset')).toBe('50');

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [], total: 0, limit: 50, offset: 0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    await projectsService.getProjectsPage({ q: '   ', status: undefined, openspec_outdated: undefined });
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/api\/v1\/projects$/);
  });

  it('normalizes legacy { data: [] } responses safely in getProjectsPage', async () => {
    const proj = makeProject({ key: 'LEG' });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: [proj] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await projectsService.getProjectsPage({ limit: 25, offset: 0 });

    expect(result).toEqual({
      items: [proj],
      total: 1,
      limit: 25,
      offset: 0,
    });
  });

  it('preserves backward compatibility of getProjects()', async () => {
    const p1 = makeProject({ id: 'p1', key: 'ONE' });
    const p2 = makeProject({ id: 'p2', key: 'TWO' });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ items: [p1], total: 1, limit: 50, offset: 0 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: [p2] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    globalThis.fetch = fetchMock as typeof fetch;

    expect(await projectsService.getProjects()).toEqual([p1]);
    expect(await projectsService.getProjects()).toEqual([p2]);
  });

  it('encodes projectRef safely in getProjectDashboard', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ project_id: 'p1', project_key: 'NPF/A' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await projectsService.getProjectDashboard('NPF/A B', 30);

    expect(String(fetchMock.mock.calls[0][0])).toContain(
      '/api/v1/projects/NPF%2FA%20B/dashboard?recent_limit=30',
    );
  });
});
