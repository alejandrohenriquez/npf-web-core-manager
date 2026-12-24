import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authStorage } from '../authStorage';
import { DEFAULT_BOARD_STORIES_LIMIT, storiesService } from '../storiesService';
import { AuthTokenResponse, Story } from '../../types';

function makeTokens(): AuthTokenResponse {
  return {
    access_token: 'access-stories',
    refresh_token: 'refresh-stories',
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

function makeStory(overrides?: Partial<Story>): Story {
  return {
    id: 'story-1',
    project_id: 'proj-1',
    key: 'NPF-30',
    story_number: 30,
    change_sequence: 1,
    title: 'Tablero Kanban 7 columnas',
    external_refs: ['HU-030'],
    status: 'IN_PROGRESS',
    pipeline_stage: 'APPLYING',
    priority: 'HIGH',
    position: 1,
    tasks_total: 10,
    tasks_completed: 5,
    progress_pct: 50,
    open_questions_count: 0,
    changes: [],
    created_at: '2026-12-24T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  };
}

describe('storiesService', () => {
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

  it('uses encodeURIComponent, default limit=500, and serializes StoriesListParams omitting empties', async () => {
    const sample = [makeStory()];
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ items: sample, total: 1, limit: 500, offset: 0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await storiesService.getStories('NPF/team', {
      q: '  webhook  ',
      epic_ref: 'NPF-E2',
      repository_name: 'npf-web-core-manager',
      priority: 'HIGH',
      external_ref: 'HU-030',
      has_open_questions: true,
      pipeline_stage: 'APPLYING',
      status: 'IN_PROGRESS',
      offset: 20,
    });

    expect(result).toEqual(sample);
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.pathname).toBe('/api/v1/projects/NPF%2Fteam/stories');
    expect(url.searchParams.get('limit')).toBe(String(DEFAULT_BOARD_STORIES_LIMIT));
    expect(url.searchParams.get('limit')).toBe('500');
    expect(url.searchParams.get('offset')).toBe('20');
    expect(url.searchParams.get('q')).toBe('webhook');
    expect(url.searchParams.get('epic_ref')).toBe('NPF-E2');
    expect(url.searchParams.get('repository_name')).toBe('npf-web-core-manager');
    expect(url.searchParams.get('priority')).toBe('HIGH');
    expect(url.searchParams.get('external_ref')).toBe('HU-030');
    expect(url.searchParams.get('has_open_questions')).toBe('true');
    expect(url.searchParams.get('pipeline_stage')).toBe('APPLYING');
    expect(url.searchParams.get('status')).toBe('IN_PROGRESS');
  });

  it('serializes has_open_questions=false explicitly and omits blank/undefined params', async () => {
    const sample = [makeStory()];
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify({ data: sample }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await storiesService.getStories('NPF', {
      q: '   ',
      epic_ref: '',
      external_ref: '  ',
      has_open_questions: false,
      limit: 100,
    });

    expect(result).toEqual(sample);
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.pathname).toBe('/api/v1/projects/NPF/stories');
    expect(url.searchParams.get('limit')).toBe('100');
    expect(url.searchParams.get('has_open_questions')).toBe('false');
    expect(url.searchParams.has('q')).toBe(false);
    expect(url.searchParams.has('epic_ref')).toBe(false);
    expect(url.searchParams.has('external_ref')).toBe(false);
    expect(url.searchParams.has('offset')).toBe(false);

    await storiesService.getStories('NPF');
    const url2 = new URL(String(fetchMock.mock.calls[1][0]));
    expect(url2.searchParams.get('limit')).toBe('500');
    expect(url2.searchParams.has('has_open_questions')).toBe(false);
  });

  it('encodes projectRef in createStory and sends external_refs payload', async () => {
    const created = makeStory({ key: 'NPF-31', external_refs: ['HU-031', 'RF-010'] });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(created), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const res = await storiesService.createStory('NPF/core', {
      title: 'Nueva historia',
      priority: 'CRITICAL',
      external_refs: ['HU-031', 'RF-010'],
      target_repositories: ['npf-web-core-manager'],
    });

    expect(res).toEqual(created);
    const [rawUrl, options] = fetchMock.mock.calls[0];
    const url = new URL(String(rawUrl));
    expect(url.pathname).toBe('/api/v1/projects/NPF%2Fcore/stories');
    expect(options?.method).toBe('POST');
    expect(JSON.parse(String(options?.body))).toEqual({
      title: 'Nueva historia',
      priority: 'CRITICAL',
      external_refs: ['HU-031', 'RF-010'],
      target_repositories: ['npf-web-core-manager'],
    });
  });
});
