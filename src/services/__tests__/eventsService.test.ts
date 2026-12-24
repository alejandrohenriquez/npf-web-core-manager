import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authStorage } from '../authStorage';
import { eventsService } from '../eventsService';
import { BASE_URL } from '../apiClient';

describe('eventsService', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    authStorage.saveTokenResponse(
      {
        access_token: 'access-abc',
        refresh_token: 'refresh-xyz',
        token_type: 'bearer',
        expires_at: new Date(Date.now() + 600_000).toISOString(),
        refresh_expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        user: {
          id: 'u-1',
          username: 'dev',
          email: 'dev@example.com',
          full_name: 'Dev User',
          primary_role: 'DEVELOPER',
          timezone: 'America/Santiago',
          is_active: true,
          is_system_admin: false,
        },
      },
      false,
    );
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('requests a global stream ticket with empty JSON body and bearer auth without persisting the ticket', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ticket: 'opaque-ticket-123',
          expires_at: '2026-12-24T00:01:00Z',
          ttl_seconds: 60,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await eventsService.requestStreamTicket();

    expect(result).toEqual({
      ticket: 'opaque-ticket-123',
      expires_at: '2026-12-24T00:01:00Z',
      ttl_seconds: 60,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(`${BASE_URL}/events/stream-ticket`);
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer access-abc');
    expect(JSON.parse(String(init?.body))).toEqual({});

    // Ensure ticket is never stored in localStorage or sessionStorage.
    expect(JSON.stringify(window.localStorage)).not.toContain('opaque-ticket-123');
    expect(JSON.stringify(window.sessionStorage)).not.toContain('opaque-ticket-123');
  });

  it('requests a project-scoped stream ticket when projectKey is provided', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ticket: 'opaque-ticket-npf',
          expires_at: '2026-12-24T00:01:00Z',
          ttl_seconds: 60,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await eventsService.requestStreamTicket('  NPF  ');

    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(init?.body))).toEqual({ project_key: 'NPF' });
  });

  it('builds a safe encoded EventSource URL with optional projectKey and lastEventId', () => {
    const base = BASE_URL.replace(/\/+$/, '');
    expect(eventsService.buildEventsStreamUrl({ ticket: 't+1/2=3' })).toBe(
      `${base}/events/openspec-sync?ticket=t%2B1%2F2%3D3`,
    );

    expect(
      eventsService.buildEventsStreamUrl({
        ticket: 'tok-99',
        projectKey: 'NPF',
        lastEventId: '1735000000-4',
      }),
    ).toBe(
      `${base}/events/openspec-sync?ticket=tok-99&project_key=NPF&last_event_id=1735000000-4`,
    );
  });

  it('rejects empty stream ticket when building SSE URL', () => {
    expect(() => eventsService.buildEventsStreamUrl({ ticket: '   ' })).toThrow(
      /Stream ticket is required/i,
    );
  });
});
