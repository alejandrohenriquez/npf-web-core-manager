import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { AuthProvider } from '../modules/auth/AuthContext';
import { authStorage } from '../services/authStorage';
import { request } from '../services/apiClient';
import { AuthTokenResponse } from '../types';

function makeAuthResponse(overrides?: Partial<AuthTokenResponse>): AuthTokenResponse {
  return {
    access_token: 'access-valid',
    refresh_token: 'refresh-valid',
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
    ...overrides,
  };
}

function makeProjectsSummaryPayload() {
  return {
    total_projects_count: 0,
    active_projects_count: 0,
    connected_repositories_count: 0,
    synced_repositories_count: 0,
    open_questions_count: 0,
    blocking_questions_count: 0,
    stories_completed_count: 0,
    stories_total_count: 0,
    outdated_projects_count: 0,
    target_openspec_version: null,
    last_sync_at: null,
    watcher_status: 'OFFLINE',
    watcher_last_heartbeat_at: null,
    watcher_version: null,
  };
}

function makeEmptyProjectsPage() {
  return {
    items: [],
    total: 0,
    limit: 50,
    offset: 0,
  };
}

function mockAuthenticatedBackend(options?: {
  logoutStatus?: number;
  refreshFails401?: boolean;
}) {
  const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
    const url = String(input);

    if (url.endsWith('/auth/login')) {
      return new Response(JSON.stringify(makeAuthResponse()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.endsWith('/auth/refresh')) {
      if (options?.refreshFails401) {
        return new Response(
          JSON.stringify({ code: 'INVALID_REFRESH_TOKEN', message: 'Revoked' }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify(makeAuthResponse({ access_token: 'access-rotated' })), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.endsWith('/auth/logout')) {
      if (options?.logoutStatus === 401) {
        return new Response(
          JSON.stringify({ code: 'UNAUTHORIZED', message: 'Expired' }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(null, { status: 204 });
    }

    if (url.includes('/projects/NPF/epics') || url.includes('/projects/NPF/repositories')) {
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/projects/NPF/stories')) {
      return new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/projects/NPF')) {
      return new Response(
        JSON.stringify({
          id: 'proj-1',
          key: 'NPF',
          name: 'NP Factory',
          status: 'ACTIVE',
          story_sequence: 1,
          epic_sequence: 1,
          progress_pct: 50,
          ungrouped_changes_count: 0,
          open_questions_count: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url.includes('/projects/summary')) {
      return new Response(JSON.stringify(makeProjectsSummaryPayload()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/projects')) {
      return new Response(JSON.stringify(makeEmptyProjectsPage()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/questions/summary')) {
      return new Response(
        JSON.stringify({ ALL: 0, OPEN: 0, ANSWERED: 0, APPLIED: 0, DISMISSED: 0 }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    }

    if (url.includes('/questions')) {
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({}), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  globalThis.fetch = fetchMock as typeof fetch;
  return fetchMock;
}

function renderApp(initialEntries: string[]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

  return { ...result, queryClient };
}

describe('App authentication integration', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('redirects unauthenticated visit on /projects/NPF/kanban to /login with minimal header and returns after login', async () => {
    const user = userEvent.setup();
    mockAuthenticatedBackend();

    const { container } = renderApp(['/projects/NPF/kanban']);

    expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(container.querySelector('[data-container="app-nav"]')).toBeNull();
    expect(container.querySelector('[data-container="app-user-session"]')).toBeNull();
    expect(container.querySelector('[data-container="app-backend-status"]')).not.toBeNull();

    await user.type(screen.getByLabelText('Usuario o correo electrónico'), 'atorres');
    await user.type(screen.getByLabelText('Contraseña'), 'super-secret-123');
    await user.click(screen.getByRole('button', { name: 'Entrar al Dashboard' }));

    await waitFor(() => {
      expect(screen.getByText('Tablero Kanban de Historias Transversales')).toBeInTheDocument();
    });
    expect(container.querySelector('[data-container="app-nav"]')).not.toBeNull();
    expect(container.querySelector('[data-container="app-user-session"]')).toHaveTextContent('Andrea Torres');
  });

  it('redirects authenticated user away from /login to /', async () => {
    authStorage.saveTokenResponse(makeAuthResponse(), true);
    mockAuthenticatedBackend();

    renderApp(['/login']);

    await waitFor(() => {
      expect(screen.getByText('Dashboard de Proyectos')).toBeInTheDocument();
    });
    expect(screen.queryByRole('heading', { name: 'Iniciar sesión' })).not.toBeInTheDocument();
  });

  it('logs out via header button even if /auth/logout returns 401, clearing session, cache, and redirecting to /login', async () => {
    const user = userEvent.setup();
    authStorage.saveTokenResponse(makeAuthResponse(), false);
    const fetchMock = mockAuthenticatedBackend({ logoutStatus: 401 });

    const { container, queryClient } = renderApp(['/']);

    await waitFor(() => {
      expect(screen.getByText('Dashboard de Proyectos')).toBeInTheDocument();
    });
    queryClient.setQueryData(['custom-cache'], { cached: true });

    const userSessionEl = container.querySelector('[data-container="app-user-session"]');
    expect(userSessionEl).toHaveTextContent('Andrea Torres');

    const logoutBtn = screen.getByRole('button', { name: 'Cerrar sesión' });
    await user.click(logoutBtn);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    });

    const logoutCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/auth/logout'));
    expect(logoutCall).toBeDefined();
    expect(new Headers(logoutCall![1]?.headers).get('Authorization')).toBe('Bearer access-valid');
    expect(authStorage.getSession()).toBeNull();
    expect(queryClient.getQueryData(['custom-cache'])).toBeUndefined();
  });

  it('redirects to /login with session-expired notice when refresh fails with 401', async () => {
    authStorage.saveTokenResponse(makeAuthResponse(), true);
    mockAuthenticatedBackend({ refreshFails401: true });

    const { queryClient } = renderApp(['/questions']);

    await waitFor(() => {
      expect(screen.getByText('Bandeja Global de Preguntas Abiertas')).toBeInTheDocument();
    });
    queryClient.setQueryData(['questions-extra'], [1, 2, 3]);

    // Simulate backend returning 401 for a protected call
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: 'INVALID_REFRESH_TOKEN', message: 'Revoked' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as typeof fetch;

    await act(async () => {
      await expect(request('projects')).rejects.toMatchObject({ status: 401 });
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/expirado|revocada/i);
    expect(authStorage.getSession()).toBeNull();
    expect(queryClient.getQueryData(['questions-extra'])).toBeUndefined();
  });

  it('sends the rotated active bearer and refresh tokens on logout after a single-flight refresh', async () => {
    const user = userEvent.setup();
    authStorage.saveTokenResponse(
      makeAuthResponse({
        access_token: 'access-initial',
        refresh_token: 'refresh-initial',
      }),
      true
    );

    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const authHeader = new Headers(init?.headers).get('Authorization');

      if (url.endsWith('/auth/refresh')) {
        return new Response(
          JSON.stringify(
            makeAuthResponse({
              access_token: 'access-rotated',
              refresh_token: 'refresh-rotated',
            })
          ),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.endsWith('/auth/logout')) {
        return new Response(null, { status: 204 });
      }

      if (authHeader === 'Bearer access-initial') {
        return new Response(
          JSON.stringify({ code: 'UNAUTHORIZED', message: 'Access token expired' }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.includes('/projects')) {
        return new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.includes('/questions')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    renderApp(['/']);

    await waitFor(() => {
      expect(screen.getByText('Dashboard de Proyectos')).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(authStorage.getAccessToken()).toBe('access-rotated');
    });

    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    });

    const logoutCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/auth/logout'));
    expect(logoutCall).toBeDefined();
    expect(new Headers(logoutCall![1]?.headers).get('Authorization')).toBe('Bearer access-rotated');
    expect(JSON.parse(String(logoutCall![1]?.body))).toEqual({ refresh_token: 'refresh-rotated' });
  });

  it('keeps persisted must_change_password session gated with minimal header and allows logout from /change-password', async () => {
    const user = userEvent.setup();
    const pendingSession = makeAuthResponse();
    pendingSession.user.must_change_password = true;
    authStorage.saveTokenResponse(pendingSession, true);
    const fetchMock = mockAuthenticatedBackend();

    const { container } = renderApp(['/']);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Actualiza tu contraseña' })).toBeInTheDocument();
    });
    expect(container.querySelector('[data-container="app-nav"]')).toBeNull();
    expect(container.querySelector('[data-container="app-profile-link"]')).toBeNull();
    expect(container.querySelector('[data-container="app-backend-status"]')).not.toBeNull();
    expect(container.querySelector('[data-container="app-logout-button"]')).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    });
    expect(authStorage.getSession()).toBeNull();
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/auth/logout'))).toBe(true);
  });
});
