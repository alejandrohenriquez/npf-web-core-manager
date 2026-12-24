import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authStorage } from '../authStorage';
import { changesService, DEFAULT_CHANGES_LIMIT, MAX_CHANGES_LIMIT } from '../changesService';
import { AuthTokenResponse, Change, ChangeArtifact, Story } from '../../types';

function makeTokens(): AuthTokenResponse {
  return {
    access_token: 'access-changes',
    refresh_token: 'refresh-changes',
    token_type: 'bearer',
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    refresh_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    user: {
      id: 'user-1',
      username: 'atorres',
      email: 'atorres@example.com',
      full_name: 'Andrea Torres',
      primary_role: 'ARCHITECT',
      timezone: 'America/Santiago',
      is_active: true,
      is_system_admin: false,
    },
  };
}

function makeChange(overrides?: Partial<Change>): Change {
  return {
    id: 'change-1',
    project_id: 'proj-1',
    repository_id: 'repo-1',
    repository_name: 'npf-web-core-manager',
    key: 'NPF-32.1',
    name: 'npf-web-core-manager-npf-32-1',
    change_slug: 'npf-web-core-manager-npf-32-1',
    phase: 'READY',
    sync_state: 'SYNCED',
    origin: 'NATIVE',
    is_planning_complete: true,
    skip_specs: false,
    artifact_status: { proposal: 'done', design: 'done', specs: 'done', tasks: 'done' },
    tasks_total: 16,
    tasks_completed: 4,
    open_questions_count: 0,
    ...overrides,
  };
}

describe('changesService', () => {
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

  it('returns PaginatedResponse<Change>, encodes projectRef, clamps limit, and serializes filters', async () => {
    const sample = makeChange();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ items: [sample], total: 65, limit: 200, offset: 20 }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await changesService.getChanges('NPF/team', {
      ungrouped: true,
      repository_name: '  npf-web-core-manager  ',
      origin: 'NATIVE',
      phase: 'READY',
      q: '  auth  ',
      limit: 500,
      offset: 20,
    });

    expect(result).toEqual({
      items: [sample],
      total: 65,
      limit: 200,
      offset: 20,
    });

    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.pathname).toBe('/api/v1/projects/NPF%2Fteam/changes');
    expect(url.searchParams.get('limit')).toBe(String(MAX_CHANGES_LIMIT));
    expect(url.searchParams.get('offset')).toBe('20');
    expect(url.searchParams.get('ungrouped')).toBe('true');
    expect(url.searchParams.get('repository_name')).toBe('npf-web-core-manager');
    expect(url.searchParams.get('origin')).toBe('NATIVE');
    expect(url.searchParams.get('phase')).toBe('READY');
    expect(url.searchParams.get('q')).toBe('auth');
  });

  it('uses default limit=20 and offset=0 when params are omitted and omits blank strings', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ items: [], total: 0, limit: 20, offset: 0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await changesService.getChanges('NPF', { q: '   ', repository_name: '' });

    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.pathname).toBe('/api/v1/projects/NPF/changes');
    expect(url.searchParams.get('limit')).toBe(String(DEFAULT_CHANGES_LIMIT));
    expect(url.searchParams.get('offset')).toBe('0');
    expect(url.searchParams.has('q')).toBe(false);
    expect(url.searchParams.has('repository_name')).toBe(false);
    expect(url.searchParams.has('ungrouped')).toBe(false);
  });

  it('URL-encodes changeRef in getChange', async () => {
    const sample = makeChange({ key: 'npf-web-core-manager:add-foo' });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(sample), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await changesService.getChange('npf-web-core-manager:add-foo');
    expect(result).toEqual(sample);

    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.pathname).toBe('/api/v1/changes/npf-web-core-manager%3Aadd-foo');
  });

  it('calls POST group-into-story atomically in a single request', async () => {
    const createdStory = { id: 'story-9', key: 'NPF-99', title: 'Agrupada' } as Story;
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(createdStory), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const payload = {
      change_ids: ['c-1', 'c-2'],
      title: 'Agrupada',
      description: 'Desc',
      priority: 'HIGH' as const,
      epic_ref: 'NPF-E2',
      external_refs: ['HU-99'],
    };

    const result = await changesService.groupChangesIntoStory('NPF/core', payload);
    expect(result).toEqual(createdStory);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [rawUrl, options] = fetchMock.mock.calls[0];
    const url = new URL(String(rawUrl));
    expect(url.pathname).toBe('/api/v1/projects/NPF%2Fcore/changes/group-into-story');
    expect(options?.method).toBe('POST');
    expect(JSON.parse(String(options?.body))).toEqual(payload);
  });

  it('URL-encodes changeRef, storyRef, and artifactId in attach, approve, and requestArtifactChanges', async () => {
    const art = { id: 'a-1', review_status: 'APPROVED' } as ChangeArtifact;
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify(art), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await changesService.attachChangesToStory('NPF/32', ['c-1']);
    await changesService.approveArtifact('repo:slug', 'specs/ui/spec.md');
    await changesService.requestArtifactChanges('repo:slug', 'specs/ui/spec.md', {
      reason: 'Falta escenario 409',
    });

    const attachUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(attachUrl.pathname).toBe('/api/v1/stories/NPF%2F32/changes/attach');

    const approveUrl = new URL(String(fetchMock.mock.calls[1][0]));
    expect(approveUrl.pathname).toBe(
      '/api/v1/changes/repo%3Aslug/artifacts/specs%2Fui%2Fspec.md/approve',
    );
    expect(fetchMock.mock.calls[1][1]?.method).toBe('POST');
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      approval_source: 'HUMAN_WEB',
    });

    const requestUrl = new URL(String(fetchMock.mock.calls[2][0]));
    expect(requestUrl.pathname).toBe(
      '/api/v1/changes/repo%3Aslug/artifacts/specs%2Fui%2Fspec.md/request-changes',
    );
    expect(fetchMock.mock.calls[2][1]?.method).toBe('POST');
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({
      reason: 'Falta escenario 409',
      approval_source: 'HUMAN_WEB',
    });
  });

  it('allows explicit approval_source override in approveArtifact and requestArtifactChanges', async () => {
    const art = { id: 'a-2', review_status: 'APPROVED' } as ChangeArtifact;
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify(art), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await changesService.approveArtifact('NPF-36.2', 'design', {
      approval_source: 'REVIEWER_AGENT',
    });
    await changesService.requestArtifactChanges('NPF-36.2', 'design', {
      reason: 'Revisar enum',
      approval_source: 'SERVICE_TOKEN',
    });

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      approval_source: 'REVIEWER_AGENT',
    });
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      reason: 'Revisar enum',
      approval_source: 'SERVICE_TOKEN',
    });
  });
});
