import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../auth/AuthContext';
import { authStorage } from '../../../services/authStorage';
import { AuthTokenResponse } from '../../../types';
import {
  RealtimeEventsProvider,
  useRealtimeEvents,
  useRealtimeRefetchInterval,
} from '../RealtimeEventsContext';

class FakeEventSource {
  static instances: FakeEventSource[] = [];
  readonly url: string;
  closed = false;
  onopen: ((ev: Event) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  private listeners = new Map<string, Set<EventListener>>();

  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: EventListener): void {
    const set = this.listeners.get(type) ?? new Set<EventListener>();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, listener: EventListener): void {
    this.listeners.get(type)?.delete(listener);
  }

  close(): void {
    this.closed = true;
  }

  emitOpen(): void {
    this.onopen?.(new Event('open'));
  }

  emitError(): void {
    this.onerror?.(new Event('error'));
  }

  emitNamedEvent(eventName: string, envelope: unknown, lastEventId = ''): void {
    const set = this.listeners.get(eventName);
    if (!set) return;
    const ev = new MessageEvent(eventName, {
      data: JSON.stringify(envelope),
      lastEventId,
    });
    for (const listener of set) {
      listener(ev);
    }
  }
}

function makeSession(mustChangePassword = false): AuthTokenResponse {
  return {
    access_token: 'access-token-1',
    refresh_token: 'refresh-token-1',
    token_type: 'bearer',
    expires_at: new Date(Date.now() + 600_000).toISOString(),
    refresh_expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    user: {
      id: 'u-1',
      username: 'atorres',
      email: 'atorres@example.com',
      full_name: 'Andrea Torres',
      primary_role: 'OWNER',
      timezone: 'America/Santiago',
      is_active: true,
      is_system_admin: true,
      must_change_password: mustChangePassword,
    },
  };
}

const Probe: React.FC = () => {
  const { connectionState, isConnected, lastEventId } = useRealtimeEvents();
  const interval = useRealtimeRefetchInterval(4000);
  return (
    <div>
      <span data-testid="state">{connectionState}</span>
      <span data-testid="connected">{String(isConnected)}</span>
      <span data-testid="last-id">{lastEventId ?? ''}</span>
      <span data-testid="interval">{String(interval)}</span>
    </div>
  );
};

async function flushAsync() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

function renderProvider() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RealtimeEventsProvider>
          <Probe />
        </RealtimeEventsProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
  return { ...utils, queryClient, invalidateSpy };
}

describe('RealtimeEventsContext', () => {
  const originalFetch = globalThis.fetch;
  const originalEventSource = globalThis.EventSource;

  beforeEach(() => {
    vi.useFakeTimers();
    FakeEventSource.instances = [];
    window.localStorage.clear();
    window.sessionStorage.clear();
    globalThis.EventSource = FakeEventSource as unknown as typeof EventSource;
  });

  afterEach(() => {
    vi.useRealTimers();
    globalThis.fetch = originalFetch;
    globalThis.EventSource = originalEventSource;
    vi.restoreAllMocks();
  });

  it('returns fallbackMs safely when rendered without RealtimeEventsProvider', () => {
    render(<Probe />);
    expect(screen.getByTestId('state')).toHaveTextContent('POLLING');
    expect(screen.getByTestId('interval')).toHaveTextContent('4000');
  });

  it('stays IDLE and does not request stream tickets when unauthenticated', async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as typeof fetch;

    renderProvider();
    await flushAsync();

    expect(screen.getByTestId('state')).toHaveTextContent('IDLE');
    expect(screen.getByTestId('interval')).toHaveTextContent('4000');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(FakeEventSource.instances).toHaveLength(0);
  });

  it('stays IDLE when user has must_change_password === true', async () => {
    authStorage.saveTokenResponse(makeSession(true), false);
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as typeof fetch;

    renderProvider();
    await flushAsync();

    expect(screen.getByTestId('state')).toHaveTextContent('IDLE');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(FakeEventSource.instances).toHaveLength(0);
  });

  it('opens EventSource with fresh ticket, pauses polling on open, and never stores ticket', async () => {
    authStorage.saveTokenResponse(makeSession(false), false);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ticket: 'ticket-one',
          expires_at: '2026-12-24T00:01:00Z',
          ttl_seconds: 60,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    renderProvider();
    await flushAsync();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(FakeEventSource.instances).toHaveLength(1);
    expect(FakeEventSource.instances[0].url).toContain('ticket=ticket-one');
    expect(JSON.stringify(window.localStorage)).not.toContain('ticket-one');
    expect(JSON.stringify(window.sessionStorage)).not.toContain('ticket-one');

    act(() => {
      FakeEventSource.instances[0].emitOpen();
    });

    expect(screen.getByTestId('state')).toHaveTextContent('CONNECTED');
    expect(screen.getByTestId('connected')).toHaveTextContent('true');
    expect(screen.getByTestId('interval')).toHaveTextContent('false');
  });

  it('invalidates exact query keys for all 5 domain events (scoped and unscoped)', async () => {
    authStorage.saveTokenResponse(makeSession(false), false);
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ticket: 'ticket-events',
          expires_at: '2026-12-24T00:01:00Z',
          ttl_seconds: 60,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    ) as typeof fetch;

    const { invalidateSpy } = renderProvider();
    await flushAsync();
    const es = FakeEventSource.instances[0];
    act(() => es.emitOpen());

    const calledKeys = () =>
      invalidateSpy.mock.calls.map((call) => JSON.stringify(call[0]?.queryKey));

    // 1. openspec.sync.completed with project_key
    invalidateSpy.mockClear();
    act(() => {
      es.emitNamedEvent('openspec.sync.completed', {
        id: '1735000000-1',
        event: 'openspec.sync.completed',
        project_key: 'NPF',
        project_id: 'p-1',
        timestamp: '2026-12-24T00:00:01Z',
        data: {},
      });
    });
    expect(screen.getByTestId('last-id')).toHaveTextContent('1735000000-1');
    expect(calledKeys()).toEqual([
      '["projects"]',
      '["projects_summary"]',
      '["project","NPF"]',
      '["project_dashboard","NPF"]',
      '["pipeline_metrics","NPF"]',
      '["changes","NPF"]',
      '["stories","NPF"]',
      '["repositories","NPF"]',
      '["repositories_summary","NPF"]',
      '["repository_detail","NPF"]',
      '["repository_graph","NPF"]',
      '["project_constitution","NPF"]',
      '["notifications","NPF"]',
    ]);

    // 2. story.updated with project_key
    invalidateSpy.mockClear();
    act(() => {
      es.emitNamedEvent('story.updated', {
        id: '1735000000-2',
        event: 'story.updated',
        project_key: 'NPF',
        project_id: 'p-1',
        timestamp: '2026-12-24T00:00:02Z',
        data: {},
      });
    });
    expect(calledKeys()).toEqual([
      '["stories","NPF"]',
      '["project_dashboard","NPF"]',
      '["pipeline_metrics","NPF"]',
      '["projects"]',
      '["projects_summary"]',
      '["project","NPF"]',
      '["notifications","NPF"]',
    ]);

    // 3. change.updated with project_key
    invalidateSpy.mockClear();
    act(() => {
      es.emitNamedEvent('change.updated', {
        id: '1735000000-3',
        event: 'change.updated',
        project_key: 'NPF',
        project_id: 'p-1',
        timestamp: '2026-12-24T00:00:03Z',
        data: {},
      });
    });
    expect(calledKeys()).toEqual([
      '["changes","NPF"]',
      '["change_detail"]',
      '["stories","NPF"]',
      '["project_dashboard","NPF"]',
      '["pipeline_metrics","NPF"]',
      '["projects"]',
      '["projects_summary"]',
      '["repositories","NPF"]',
      '["repositories_summary","NPF"]',
      '["repository_detail","NPF"]',
      '["notifications","NPF"]',
    ]);

    // 4. question.created with project_key
    invalidateSpy.mockClear();
    act(() => {
      es.emitNamedEvent('question.created', {
        id: '1735000000-4',
        event: 'question.created',
        project_key: 'NPF',
        project_id: 'p-1',
        timestamp: '2026-12-24T00:00:04Z',
        data: {},
      });
    });
    expect(calledKeys()).toEqual([
      '["questions"]',
      '["stories","NPF"]',
      '["changes","NPF"]',
      '["project_dashboard","NPF"]',
      '["projects"]',
      '["projects_summary"]',
      '["notifications","NPF"]',
    ]);

    // 5. notification.created without project_key (global prefix fallback)
    invalidateSpy.mockClear();
    act(() => {
      es.emitNamedEvent('notification.created', {
        id: '1735000000-5',
        event: 'notification.created',
        project_key: null,
        project_id: null,
        timestamp: '2026-12-24T00:00:05Z',
        data: {},
      });
    });
    expect(screen.getByTestId('last-id')).toHaveTextContent('1735000000-5');
    expect(calledKeys()).toEqual([
      '["notifications"]',
      '["project_dashboard"]',
      '["projects"]',
      '["projects_summary"]',
    ]);
  });

  it('closes EventSource on error and reconnects with fresh ticket preserving last_event_id', async () => {
    authStorage.saveTokenResponse(makeSession(false), false);
    let ticketCounter = 0;
    const fetchMock = vi.fn().mockImplementation(async () => {
      ticketCounter += 1;
      return new Response(
        JSON.stringify({
          ticket: `ticket-${ticketCounter}`,
          expires_at: '2026-12-24T00:01:00Z',
          ttl_seconds: 60,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      );
    });
    globalThis.fetch = fetchMock as typeof fetch;

    renderProvider();
    await flushAsync();

    const firstEs = FakeEventSource.instances[0];
    act(() => {
      firstEs.emitOpen();
      firstEs.emitNamedEvent('notification.created', {
        id: '1735000000-4',
        event: 'notification.created',
        project_key: 'NPF',
        project_id: 'p-1',
        timestamp: '2026-12-24T00:00:04Z',
        data: {},
      });
      firstEs.emitError();
    });

    expect(firstEs.closed).toBe(true);
    expect(screen.getByTestId('state')).toHaveTextContent('RECONNECTING');
    expect(screen.getByTestId('interval')).toHaveTextContent('4000');

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    await flushAsync();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(FakeEventSource.instances).toHaveLength(2);
    expect(FakeEventSource.instances[1].url).toContain('ticket=ticket-2');
    expect(FakeEventSource.instances[1].url).toContain('last_event_id=1735000000-4');
  });

  it('clears lastEventId and invalidates core caches on stream.reset', async () => {
    authStorage.saveTokenResponse(makeSession(false), false);
    let ticketCounter = 0;
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      ticketCounter += 1;
      return new Response(
        JSON.stringify({
          ticket: `ticket-reset-${ticketCounter}`,
          expires_at: '2026-12-24T00:01:00Z',
          ttl_seconds: 60,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const { invalidateSpy } = renderProvider();
    await flushAsync();
    const es = FakeEventSource.instances[0];
    act(() => {
      es.emitOpen();
      es.emitNamedEvent('notification.created', {
        id: '1735000000-9',
        event: 'notification.created',
        project_key: 'NPF',
        project_id: 'p-1',
        timestamp: '2026-12-24T00:00:09Z',
        data: {},
      });
    });

    invalidateSpy.mockClear();
    act(() => {
      es.emitNamedEvent('stream.reset', {
        id: null,
        event: 'stream.reset',
        project_key: null,
        project_id: null,
        timestamp: '2026-12-24T00:00:10Z',
        data: { reason: 'last_event_id_expired' },
      });
    });

    expect(screen.getByTestId('last-id')).toHaveTextContent('');
    expect(invalidateSpy.mock.calls.map((c) => JSON.stringify(c[0]?.queryKey))).toEqual([
      '["projects"]',
      '["projects_summary"]',
      '["project_dashboard"]',
      '["pipeline_metrics"]',
      '["stories"]',
      '["changes"]',
      '["questions"]',
      '["notifications"]',
      '["repositories_summary"]',
      '["repository_detail"]',
    ]);

    act(() => es.emitError());
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    await flushAsync();

    expect(FakeEventSource.instances[1].url).not.toContain('last_event_id');
  });

  it('stops retrying and stays in POLLING when stream-ticket returns 403 FORBIDDEN', async () => {
    authStorage.saveTokenResponse(makeSession(false), false);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: 'FORBIDDEN', message: 'Denied' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    renderProvider();
    await flushAsync();

    expect(screen.getByTestId('state')).toHaveTextContent('POLLING');
    expect(screen.getByTestId('interval')).toHaveTextContent('4000');

    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    await flushAsync();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(FakeEventSource.instances).toHaveLength(0);
  });

  it('degrades to POLLING immediately when EventSource is undefined', async () => {
    authStorage.saveTokenResponse(makeSession(false), false);
    // @ts-expect-error simulating missing EventSource
    globalThis.EventSource = undefined;
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as typeof fetch;

    renderProvider();
    await flushAsync();

    expect(screen.getByTestId('state')).toHaveTextContent('POLLING');
    expect(screen.getByTestId('interval')).toHaveTextContent('4000');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
