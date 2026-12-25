import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authStorage } from '../authStorage';
import { projectsService } from '../projectsService';
import {
  AuthTokenResponse,
  GitHubProjectSyncResponse,
  GitHubRepositorySyncResult,
  ProjectRepository,
  RepositoryDetailResponse,
  RepositoryMapSummaryResponse,
} from '../../types';

function makeTokens(): AuthTokenResponse {
  return {
    access_token: 'access-repos',
    refresh_token: 'refresh-repos',
    token_type: 'bearer',
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    refresh_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    user: {
      id: 'user-1',
      username: 'atorres',
      email: 'atorres@example.com',
      full_name: 'Andrea Torres',
      primary_role: 'DEVELOPER',
      timezone: 'America/Santiago',
      is_active: true,
      is_system_admin: false,
    },
  };
}

function makeRepo(overrides?: Partial<ProjectRepository>): ProjectRepository {
  return {
    id: 'repo-1',
    project_id: 'proj-1',
    name: 'npf-svc-core-manager',
    repo_type: 'SERVICE',
    specs_count: 8,
    specs_inventory: ['projects', 'repositories'],
    github_status: 'CONNECTED',
    created_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

describe('projectsService repository and GitHub sync methods', () => {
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

  it('builds q and github_status query params in getRepositories and omits ALL or empty q', async () => {
    const repos = [makeRepo()];
    const fetchMock = vi
      .fn()
      .mockImplementation(async () =>
        new Response(JSON.stringify(repos), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    globalThis.fetch = fetchMock as typeof fetch;

    const filtered = await projectsService.getRepositories('NPF/team', {
      q: '  core  ',
      github_status: 'CONNECTED',
    });
    expect(filtered).toEqual(repos);
    const url1 = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url1.pathname).toBe('/api/v1/projects/NPF%2Fteam/repositories');
    expect(url1.searchParams.get('q')).toBe('core');
    expect(url1.searchParams.get('github_status')).toBe('CONNECTED');

    await projectsService.getRepositories('NPF', { q: '   ', github_status: 'ALL' });
    const url2 = new URL(String(fetchMock.mock.calls[1][0]));
    expect(url2.pathname).toBe('/api/v1/projects/NPF/repositories');
    expect(url2.search).toBe('');

    await projectsService.getRepositories('NPF');
    const url3 = new URL(String(fetchMock.mock.calls[2][0]));
    expect(url3.pathname).toBe('/api/v1/projects/NPF/repositories');
    expect(url3.search).toBe('');
  });

  it('fetches repository map summary with encoded projectRef', async () => {
    const summary: RepositoryMapSummaryResponse = {
      total_repositories_count: 5,
      active_repositories_count: 4,
      synced_repositories_count: 4,
      applied_changes_total: 12,
      applied_changes_in_main: 9,
      applied_changes_in_pr: 3,
      applied_changes_today: 2,
      latest_artifact: {
        artifact_type: 'CONTAINER',
        name: 'npf-svc-core-manager',
        version: 'v0.14.0',
      },
      github_status_counts: {
        CONNECTED: 3,
        SYNCING: 1,
        ERROR: 0,
        NOT_CONNECTED: 1,
      },
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(summary), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await projectsService.getRepositoryMapSummary('NPF / main');
    expect(result).toEqual(summary);
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.pathname).toBe('/api/v1/projects/NPF%20%2F%20main/repositories/summary');
  });

  it('fetches repository detail encoding both projectRef and repoRef', async () => {
    const detail: RepositoryDetailResponse = {
      ...makeRepo(),
      changes: [],
      active_pr: null,
      ci_checks: [],
      published_artifacts: [],
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(detail), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await projectsService.getRepositoryDetail('NPF', 'org/npf-svc-core-manager');
    expect(result).toEqual(detail);
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.pathname).toBe('/api/v1/projects/NPF/repositories/org%2Fnpf-svc-core-manager');
  });

  it('posts project GitHub sync with default and custom payloads', async () => {
    const responsePayload: GitHubProjectSyncResponse = {
      status: 'partial',
      project_key: 'NPF',
      synced_at: '2026-12-24T04:00:00Z',
      repositories_count: 2,
      synced_count: 1,
      failed_count: 1,
      pull_requests_synced: 2,
      ci_checks_synced: 6,
      artifacts_synced: 3,
      notifications_created: 1,
      results: [],
    };
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify(responsePayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const resDefault = await projectsService.syncProjectGitHub('NPF/1');
    expect(resDefault).toEqual(responsePayload);
    const [url1, init1] = fetchMock.mock.calls[0];
    expect(new URL(String(url1)).pathname).toBe('/api/v1/projects/NPF%2F1/github/sync');
    expect(init1?.method).toBe('POST');
    expect(JSON.parse(String(init1?.body))).toEqual({ include_packages: true });

    await projectsService.syncProjectGitHub('NPF', { include_packages: false, branch: 'main' });
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      include_packages: false,
      branch: 'main',
    });
  });

  it('posts repository GitHub sync encoding projectRef and repoRef', async () => {
    const repoResult: GitHubRepositorySyncResult = {
      repository_id: 'repo-1',
      repository_name: 'npf-svc-core-manager',
      github_status: 'CONNECTED',
      pull_requests_synced: 1,
      ci_checks_synced: 3,
      artifacts_synced: 2,
      notifications_created: 0,
      synced_at: '2026-12-24T04:00:00Z',
    };
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify(repoResult), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await projectsService.syncRepositoryGitHub('NPF', 'svc/core');
    expect(result).toEqual(repoResult);
    const [url, init] = fetchMock.mock.calls[0];
    expect(new URL(String(url)).pathname).toBe(
      '/api/v1/projects/NPF/repositories/svc%2Fcore/github/sync',
    );
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ include_packages: true });
  });

  it('patches repository respecting model_fields_set (omitted vs string vs null) and encodes refs', async () => {
    const updated = makeRepo({
      name: 'org/npf-web-admin',
      repo_type: 'WEB',
      stitch_project_id: '3433082274676256234',
      stitch_project_url: 'https://stitch.withgoogle.com/projects/3433082274676256234',
    });
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify(updated), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const res1 = await projectsService.updateRepository('NPF/team', 'org/npf-web-admin', {
      stitch_project_id: '3433082274676256234',
    });
    expect(res1).toEqual(updated);
    const [url1, init1] = fetchMock.mock.calls[0];
    expect(new URL(String(url1)).pathname).toBe(
      '/api/v1/projects/NPF%2Fteam/repositories/org%2Fnpf-web-admin',
    );
    expect(init1?.method).toBe('PATCH');
    expect(JSON.parse(String(init1?.body))).toEqual({
      stitch_project_id: '3433082274676256234',
    });

    await projectsService.updateRepository('NPF', 'npf-web-admin', {
      stitch_project_id: null,
    });
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      stitch_project_id: null,
    });

    await projectsService.updateRepository('NPF', 'npf-web-admin', {
      exclude_from_graph: true,
    });
    const thirdBody = JSON.parse(String(fetchMock.mock.calls[2][1]?.body)) as Record<string, unknown>;
    expect(thirdBody).toEqual({ exclude_from_graph: true });
    expect(thirdBody).not.toHaveProperty('stitch_project_id');
  });
});
