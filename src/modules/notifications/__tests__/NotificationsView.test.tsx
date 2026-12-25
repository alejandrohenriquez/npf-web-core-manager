import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Header } from '../../../components/layout/Header';
import { authStorage } from '../../../services/authStorage';
import { AuthProvider } from '../../auth/AuthContext';
import { ProjectOperationsDashboard } from '../../projects/ProjectOperationsDashboard';
import { ProjectSettingsView } from '../../settings/ProjectSettingsView';
import {
  AuthTokenResponse,
  NotificationItem,
  NotificationsListResponse,
  Project,
  ProjectDashboardResponse,
  ProjectSettingsResponse,
  UserProfileResponse,
} from '../../../types';
import { NotificationsView } from '../NotificationsView';
import { groupNotificationsByDay, resolveSafeExternalUrl } from '../notificationUtils';

function makeAuthTokens(): AuthTokenResponse {
  return {
    access_token: 'access-valid',
    refresh_token: 'refresh-valid',
    token_type: 'bearer',
    expires_at: new Date(Date.now() + 600_000).toISOString(),
    refresh_expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    user: {
      id: 'user-1',
      username: 'atorres',
      email: 'atorres@example.com',
      full_name: 'Andrea Torres',
      primary_role: 'OWNER',
      timezone: 'America/Santiago',
      is_active: true,
      is_system_admin: true,
    },
  };
}

function makeProject(): Project {
  return {
    id: 'proj-1',
    key: 'NPF',
    name: 'NP Factory',
    status: 'ACTIVE',
    story_sequence: 27,
    epic_sequence: 4,
    progress_pct: 70,
    ungrouped_changes_count: 0,
    open_questions_count: 1,
    created_at: '2026-01-01T12:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
  };
}

function makeSettings(overrides?: Partial<ProjectSettingsResponse>): ProjectSettingsResponse {
  return {
    project_id: 'proj-1',
    project_key: 'NPF',
    github_org: 'np-factory',
    default_branch: 'main',
    has_github_pat: true,
    github_pat_masked: '••••1234',
    sync_prs_realtime: true,
    auto_tag_releases: false,
    openapi_ci_validation_mode: 'contract_only',
    webhook_retry_policy: 'exponential',
    block_applying_on_open_questions: true,
    verify_test_coverage_before_verifying: false,
    min_openspec_coverage_pct: 80,
    block_merge_on_open_questions: true,
    approval_mode: 'REVIEWER_AGENT',
    constitution_template: null,
    webhook_target_url: null,
    has_webhook_hmac_secret: false,
    webhook_hmac_secret_masked: null,
    alert_human_blockers: true,
    telegram_chat_id: '-100123456',
    has_telegram_bot_token: true,
    telegram_bot_token_masked: '••••9876',
    telegram_notify_human_approvals: true,
    telegram_notify_blocking_questions: true,
    telegram_notify_pr_and_archive_summary: false,
    created_at: '2026-01-01T12:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  };
}

function makeProfile(): UserProfileResponse {
  return {
    id: 'user-1',
    username: 'atorres',
    email: 'atorres@example.com',
    full_name: 'Andrea Torres',
    primary_role: 'OWNER',
    timezone: 'America/Santiago',
    is_active: true,
    is_system_admin: true,
    notify_blocking_questions: true,
    confirm_on_design_approval: true,
    project_memberships: [
      {
        project_id: 'proj-1',
        project_key: 'NPF',
        project_name: 'NP Factory',
        project_status: 'ACTIVE',
        role: 'OWNER',
      },
    ],
    created_at: '2026-01-01T12:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
  };
}

function isoOffsetDays(daysAgo: number, hour = 10, minute = 0): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour, minute, 0);
  return d.toISOString();
}

function makeNotificationItems(): NotificationItem[] {
  return [
    {
      id: 'n-ci',
      project_id: 'proj-1',
      story_id: 's-1',
      change_id: 'c-1',
      repository_id: 'r-1',
      question_id: null,
      category: 'GITHUB_PR',
      event_type: 'CI_FAILED',
      severity: 'ERROR',
      title: 'CI fallido en npf-svc-core-manager',
      message: 'El check ci-openspec-verify falló.',
      badge_label: 'CI Fallido',
      story_key: 'NPF-27',
      change_key: 'NPF-27.1',
      change_slug: 'npf-svc-core-manager-ci',
      repository_name: 'npf-svc-core-manager',
      metadata: {
        workflow_name: 'ci-openspec-verify',
        commit_sha: 'a8f3d1209abcd',
        conclusion: 'FAILURE',
        check_url: 'https://github.com/org/repo/actions/runs/1',
      },
      is_read: false,
      read_at: null,
      created_at: isoOffsetDays(0, 11, 30),
    },
    {
      id: 'n-pr-unsafe',
      project_id: 'proj-1',
      story_id: 's-1',
      change_id: 'c-2',
      repository_id: 'r-2',
      question_id: null,
      category: 'GITHUB_PR',
      event_type: 'PR_READY',
      severity: 'SUCCESS',
      title: 'PR #142 listo para merge',
      message: 'Sin conflictos con main.',
      badge_label: 'PR listo',
      story_key: 'NPF-27',
      change_key: 'NPF-27.2',
      change_slug: 'npf-web-pr',
      repository_name: 'npf-web-core-manager',
      metadata: {
        pr_number: 142,
        pr_url: 'javascript:alert(1)',
        artifact_version: 'v0.14.0',
        target_branch: 'main',
      },
      is_read: false,
      read_at: null,
      created_at: isoOffsetDays(1, 16, 45),
    },
    {
      id: 'n-sys-old',
      project_id: 'proj-1',
      story_id: null,
      change_id: null,
      repository_id: null,
      question_id: null,
      category: 'SYSTEM',
      event_type: 'SYNC_COMPLETED',
      severity: 'INFO',
      title: 'Sincronización completada',
      message: 'Estado actualizado desde npf-watcher.',
      badge_label: null,
      story_key: null,
      change_key: null,
      change_slug: null,
      repository_name: null,
      metadata: {},
      is_read: true,
      read_at: isoOffsetDays(5, 9, 0),
      created_at: isoOffsetDays(5, 8, 30),
    },
  ];
}

function makeListResponse(overrides?: Partial<NotificationsListResponse>): NotificationsListResponse {
  const items = makeNotificationItems();
  return {
    items,
    total: items.length,
    limit: 50,
    offset: 0,
    counts: {
      all: 6,
      unread: 2,
      GITHUB_PR: 2,
      OPENSPEC_CHANGE: 1,
      QUESTION: 1,
      SYSTEM: 2,
    },
    summary: {
      active_blockers_count: 3,
      pending_prs_count: 4,
      last_synced_at: isoOffsetDays(0, 11, 55),
    },
    ...overrides,
  };
}

function makeDashboard(): ProjectDashboardResponse {
  return {
    project_id: 'proj-1',
    project_key: 'NPF',
    project_name: 'NP Factory',
    pending_total: 0,
    backlog_count: 0,
    todo_count: 0,
    in_progress_count: 0,
    in_review_count: 0,
    open_questions_count: 0,
    blocking_questions_count: 0,
    pending_stories: [],
    last_completed_story: null,
    recent_completed_stories: [],
    last_completed_change: null,
    recent_completed_changes: [],
    next_work: null,
    review_items_count: 0,
    review_items: [],
    execution_queue: [],
  };
}

function renderNotificationsRoute(initialPath = '/projects/NPF/notifications') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

  const utils = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AuthProvider>
          <Header />
          <Routes>
            <Route
              path="/projects/:projectKey"
              element={<ProjectOperationsDashboard projectKey="NPF" />}
            />
            <Route
              path="/projects/:projectKey/notifications"
              element={<NotificationsView />}
            />
            <Route path="/projects/:projectKey/settings" element={<ProjectSettingsView />} />
            <Route path="/projects/:projectKey/changes" element={<div>Changes Route</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );

  return { ...utils, queryClient, invalidateSpy };
}

describe('NotificationsView and notificationUtils', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    authStorage.saveTokenResponse(makeAuthTokens(), false);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('sanitizes external URLs and groups notifications into Hoy, Ayer and previous dates descending', () => {
    expect(resolveSafeExternalUrl('https://github.com/org/repo/pull/1')).toBe(
      'https://github.com/org/repo/pull/1',
    );
    expect(resolveSafeExternalUrl('http://localhost:8010/check')).toBe('http://localhost:8010/check');
    expect(resolveSafeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(resolveSafeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(resolveSafeExternalUrl('/relative')).toBeNull();
    expect(resolveSafeExternalUrl('https://user:pass@example.com')).toBeNull();
    expect(resolveSafeExternalUrl('https://@example.com')).toBeNull();
    expect(resolveSafeExternalUrl('http://user@example.com/path')).toBeNull();
    const longValidUrl = `https://example.com/${'a'.repeat(550)}`;
    expect(resolveSafeExternalUrl(longValidUrl)).toBe(longValidUrl);

    const now = new Date(2026, 11, 24, 15, 0, 0);
    const items = makeNotificationItems();
    items[0].created_at = new Date(2026, 11, 24, 11, 0, 0).toISOString();
    items[1].created_at = new Date(2026, 11, 23, 18, 0, 0).toISOString();
    items[2].created_at = new Date(2026, 11, 19, 9, 0, 0).toISOString();

    const groups = groupNotificationsByDay(items, now);
    expect(groups.map((g) => g.key)).toEqual(['today', 'yesterday', '2026-12-19']);
    expect(groups[0].label).toBe('Hoy');
    expect(groups[1].label).toBe('Ayer');
  });

  it('renders canonical data-containers, filter counts, summary, Telegram active card and GITHUB_PR sanitization', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/notifications')) {
        return new Response(JSON.stringify(makeListResponse()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/settings')) {
        return new Response(JSON.stringify(makeSettings()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(makeProject()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const { container } = renderNotificationsRoute();

    await waitFor(() => {
      expect(screen.getByText('CI fallido en npf-svc-core-manager')).toBeInTheDocument();
    });

    for (const name of [
      'notifications-view',
      'notifications-header',
      'notifications-sse-status',
      'notifications-sidebar',
      'notifications-filters',
      'notifications-summary-card',
      'notifications-telegram-card',
      'notifications-feed',
      'notifications-search-bar',
      'notifications-group',
      'notification-item',
      'app-notifications-link',
    ]) {
      expect(container.querySelector(`[data-container="${name}"]`)).not.toBeNull();
    }

    // SSE fallback badge
    expect(container.querySelector('[data-container="notifications-sse-status"]')).toHaveTextContent(
      'Polling',
    );

    // Filter counts
    const filtersEl = container.querySelector('[data-container="notifications-filters"]') as HTMLElement;
    expect(within(filtersEl).getByText('Todas').closest('button')).toHaveTextContent('6');
    expect(within(filtersEl).getByText('No leídas').closest('button')).toHaveTextContent('2');
    expect(within(filtersEl).getByText('GitHub & PRs').closest('button')).toHaveTextContent('2');
    expect(within(filtersEl).getByText('Changes OpenSpec').closest('button')).toHaveTextContent('1');
    expect(within(filtersEl).getByText('Preguntas').closest('button')).toHaveTextContent('1');
    expect(within(filtersEl).getByText('Sistema').closest('button')).toHaveTextContent('2');

    // Operational summary
    const summaryEl = container.querySelector(
      '[data-container="notifications-summary-card"]',
    ) as HTMLElement;
    expect(summaryEl).toHaveTextContent('3');
    expect(summaryEl).toHaveTextContent('4');

    // Day groups
    const groups = Array.from(container.querySelectorAll('[data-container="notifications-group"]'));
    expect(groups.map((g) => g.getAttribute('data-group'))).toEqual([
      'today',
      'yesterday',
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    ]);

    // Telegram active card without secrets or fake handles
    const telegramCard = container.querySelector(
      '[data-container="notifications-telegram-card"]',
    ) as HTMLElement;
    expect(telegramCard).toHaveTextContent('Activo');
    expect(telegramCard).toHaveTextContent('-100123456');
    expect(telegramCard).not.toHaveTextContent('9876');
    expect(telegramCard).not.toHaveTextContent('@npf_opendata_ops');
    expect(within(telegramCard).getByRole('link', { name: /Configurar canal/i })).toHaveAttribute(
      'href',
      '/projects/NPF/settings#sec-webhooks',
    );
    expect(
      within(container.querySelector('[data-container="notifications-header"]') as HTMLElement).getByRole(
        'link',
        { name: /Preferencias/i },
      ),
    ).toHaveAttribute('href', '/projects/NPF/settings#sec-webhooks');

    // CI_FAILED metadata & safe link
    expect(screen.getByText('ci-openspec-verify')).toBeInTheDocument();
    expect(screen.getByText('a8f3d12')).toBeInTheDocument();
    expect(screen.getByText('FAILURE')).toBeInTheDocument();
    const safeCheckLink = screen.getByRole('link', { name: /Ver check CI/i });
    expect(safeCheckLink).toHaveAttribute('href', 'https://github.com/org/repo/actions/runs/1');
    expect(safeCheckLink).toHaveAttribute('rel', 'noopener noreferrer');

    // Unsafe javascript: URL must NOT render
    expect(screen.queryByRole('link', { name: /Ver PR #142/i })).toBeNull();
  });

  it('shows Sin configurar in Telegram card when token or chat_id is missing', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/notifications')) {
        return new Response(JSON.stringify(makeListResponse()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/settings')) {
        return new Response(
          JSON.stringify(
            makeSettings({
              has_telegram_bot_token: false,
              telegram_chat_id: null,
            }),
          ),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify(makeProject()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const { container } = renderNotificationsRoute();

    await waitFor(() => {
      expect(
        container.querySelector('[data-container="notifications-telegram-card"]'),
      ).toHaveTextContent('Sin configurar');
    });
  });

  it('supports filtering, debounced search and pagination', async () => {
    const user = userEvent.setup();
    const requestedUrls: string[] = [];

    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes('/notifications')) {
        return new Response(
          JSON.stringify(makeListResponse({ total: 60, limit: 50, offset: url.includes('offset=50') ? 50 : 0 })),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/settings')) {
        return new Response(JSON.stringify(makeSettings()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(makeProject()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const { container } = renderNotificationsRoute();
    await waitFor(() => {
      expect(container.querySelector('[data-container="notifications-pagination"]')).not.toBeNull();
    });

    await user.click(screen.getByRole('button', { name: /GitHub & PRs/i }));
    await waitFor(() => {
      expect(
        requestedUrls.some(
          (u) => u.includes('category=GITHUB_PR') && u.includes('unread_only=false') && u.includes('offset=0'),
        ),
      ).toBe(true);
    });

    await user.click(screen.getByRole('button', { name: /No leídas/i }));
    await waitFor(() => {
      expect(
        requestedUrls.some(
          (u) => u.includes('unread_only=true') && !u.includes('category=') && u.includes('offset=0'),
        ),
      ).toBe(true);
    });

    // Pagination next
    await user.click(screen.getByRole('button', { name: /Siguiente/i }));
    await waitFor(() => {
      expect(requestedUrls.some((u) => u.includes('offset=50'))).toBe(true);
    });

    // Debounced search resets offset to 0
    const searchBox = screen.getByLabelText('Buscar notificaciones');
    fireEvent.change(searchBox, { target: { value: 'PR #142' } });
    await waitFor(
      () => {
        expect(
          requestedUrls.some((u) => u.includes('q=PR+%23142') && u.includes('offset=0')),
        ).toBe(true);
      },
      { timeout: 1500 },
    );
  });

  it('persists mark-read and mark-all-read actions with inline feedback and disables when unread === 0', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/notifications/n-ci/read') && init?.method === 'PATCH') {
        return new Response(
          JSON.stringify({ ...makeNotificationItems()[0], is_read: true }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/notifications/read-all') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            project_key: 'NPF',
            marked_read_count: 2,
            read_at: '2026-12-24T00:00:00Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/notifications')) {
        return new Response(JSON.stringify(makeListResponse()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/settings')) {
        return new Response(JSON.stringify(makeSettings()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(makeProject()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { invalidateSpy, unmount } = renderNotificationsRoute();
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Marcar como leída' })).toHaveLength(2);
    });

    await user.click(screen.getAllByRole('button', { name: 'Marcar como leída' })[0]);
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([u, i]) => String(u).includes('/notifications/n-ci/read') && i?.method === 'PATCH',
        ),
      ).toBe(true);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['notifications', 'NPF'] });

    await user.click(screen.getByRole('button', { name: /Marcar todo como leído/i }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Se marcaron 2 notificaciones como leídas.');
    });
    const readAllCall = fetchMock.mock.calls.find(
      ([u, i]) => String(u).includes('/notifications/read-all') && i?.method === 'POST',
    );
    expect(readAllCall).toBeDefined();
    expect(JSON.parse(String(readAllCall![1]?.body))).toEqual({});
    unmount();

    // When unread === 0, button must be disabled
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/notifications')) {
        return new Response(
          JSON.stringify(
            makeListResponse({
              counts: {
                all: 2,
                unread: 0,
                GITHUB_PR: 0,
                OPENSPEC_CHANGE: 1,
                QUESTION: 0,
                SYSTEM: 1,
              },
            }),
          ),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/settings')) {
        return new Response(JSON.stringify(makeSettings()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(makeProject()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    renderNotificationsRoute();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Marcar todo como leído/i })).toBeDisabled();
    });
  });

  it('handles loading, global empty, filtered empty (Limpiar filtros) and error with Reintentar', async () => {
    const user = userEvent.setup();
    let mode: 'loading' | 'error' | 'empty_global' | 'ok' = 'loading';
    const pendingRef: { resolve: ((res: Response) => void) | null } = { resolve: null };

    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/settings')) {
        return new Response(JSON.stringify(makeSettings()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/notifications')) {
        if (mode === 'loading') {
          return new Promise<Response>((resolve) => {
            pendingRef.resolve = resolve;
          });
        }
        if (mode === 'error') {
          return new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: 'boom secret' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (mode === 'empty_global') {
          return new Response(
            JSON.stringify(
              makeListResponse({
                items: [],
                total: 0,
                counts: {
                  all: 0,
                  unread: 0,
                  GITHUB_PR: 0,
                  OPENSPEC_CHANGE: 0,
                  QUESTION: 0,
                  SYSTEM: 0,
                },
              }),
            ),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify(makeListResponse()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(makeProject()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const { container, unmount } = renderNotificationsRoute();
    expect(container.querySelector('[data-container="notifications-header"]')).not.toBeNull();
    expect(screen.getByText(/Cargando notificaciones de NPF/i)).toBeInTheDocument();

    pendingRef.resolve?.(
      new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: 'boom secret' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    mode = 'error';

    await waitFor(() => {
      expect(container.querySelector('[data-container="notifications-error-state"]')).not.toBeNull();
    });
    expect(container.querySelector('[data-container="notifications-error-state"]')).not.toHaveTextContent(
      'boom secret',
    );

    mode = 'empty_global';
    await user.click(screen.getByRole('button', { name: /Reintentar/i }));
    await waitFor(() => {
      expect(screen.getByText('Sin notificaciones registradas aún')).toBeInTheDocument();
    });
    unmount();

    // Filtered empty state shows Limpiar filtros
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/settings')) {
        return new Response(JSON.stringify(makeSettings()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/notifications')) {
        return new Response(
          JSON.stringify(
            makeListResponse({
              items: url.includes('category=QUESTION') ? [] : makeNotificationItems(),
              total: url.includes('category=QUESTION') ? 0 : 3,
            }),
          ),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify(makeProject()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    renderNotificationsRoute();
    await waitFor(() => {
      expect(screen.getByText('CI fallido en npf-svc-core-manager')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Preguntas/i }));
    await waitFor(() => {
      expect(screen.getByText('No hay notificaciones que coincidan')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    await waitFor(() => {
      expect(screen.getByText('CI fallido en npf-svc-core-manager')).toBeInTheDocument();
    });
  });

  it('navigates from cockpit to notifications and scrolls #sec-webhooks into view in settings', async () => {
    const user = userEvent.setup();
    const scrollIntoViewSpy = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoViewSpy;

    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/dashboard')) {
        return new Response(JSON.stringify(makeDashboard()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/notifications')) {
        return new Response(JSON.stringify(makeListResponse()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/settings')) {
        return new Response(JSON.stringify(makeSettings()), {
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

    const { container } = renderNotificationsRoute('/projects/NPF');
    await waitFor(() => {
      expect(container.querySelector('[data-container="cockpit-header"]')).not.toBeNull();
    });

    const cockpitNotifLink = within(
      container.querySelector('[data-container="cockpit-header"]') as HTMLElement,
    ).getByRole('link', { name: /Notificaciones/i });
    await user.click(cockpitNotifLink);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Centro de Notificaciones' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('link', { name: /Configurar canal/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Configuración del Proyecto' })).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(scrollIntoViewSpy).toHaveBeenCalled();
    });
  });
});
