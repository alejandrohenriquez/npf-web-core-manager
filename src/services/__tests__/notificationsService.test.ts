import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BASE_URL } from '../apiClient';
import { notificationsService } from '../notificationsService';

describe('notificationsService', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('lists project notifications with all query parameters', async () => {
    const payload = {
      items: [],
      total: 0,
      limit: 20,
      offset: 40,
      counts: {
        all: 0,
        unread: 0,
        GITHUB_PR: 0,
        OPENSPEC_CHANGE: 0,
        QUESTION: 0,
        SYSTEM: 0,
      },
      summary: {
        active_blockers_count: 0,
        pending_prs_count: 0,
        last_synced_at: null,
      },
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await notificationsService.getProjectNotifications('NPF', {
      category: 'GITHUB_PR',
      unread_only: true,
      q: '  PR #142  ',
      limit: 20,
      offset: 40,
    });

    expect(result).toEqual(payload);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(
      `${BASE_URL}/projects/NPF/notifications?category=GITHUB_PR&unread_only=true&q=PR+%23142&limit=20&offset=40`,
    );
    expect(init?.method).toBeUndefined();
  });

  it('lists project notifications without optional query string when omitted', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ items: [], total: 0, limit: 50, offset: 0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await notificationsService.getProjectNotifications('P12NT', { q: '   ' });

    expect(String(fetchMock.mock.calls[0][0])).toBe(`${BASE_URL}/projects/P12NT/notifications`);
  });

  it('marks a single notification as read via PATCH', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 'notif-1', is_read: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const res = await notificationsService.markNotificationRead('notif-1');
    expect(res).toEqual({ id: 'notif-1', is_read: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(`${BASE_URL}/notifications/notif-1/read`);
    expect(init?.method).toBe('PATCH');
  });

  it('marks all notifications as read with optional category filter', async () => {
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(
        JSON.stringify({
          project_key: 'NPF',
          marked_read_count: 3,
          read_at: '2026-12-24T00:00:00Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const resAll = await notificationsService.markAllNotificationsRead('NPF');
    expect(resAll.marked_read_count).toBe(3);
    expect(String(fetchMock.mock.calls[0][0])).toBe(`${BASE_URL}/projects/NPF/notifications/read-all`);
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({});

    await notificationsService.markAllNotificationsRead('NPF', 'GITHUB_PR');
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      category: 'GITHUB_PR',
    });
  });
});
