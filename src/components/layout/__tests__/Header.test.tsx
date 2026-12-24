import React from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Header } from '../Header';
import { AuthProvider } from '../../../modules/auth/AuthContext';
import { authStorage } from '../../../services/authStorage';
import { AuthTokenResponse, Project } from '../../../types';

function makeAuthResponse(overrides?: Partial<AuthTokenResponse['user']>): AuthTokenResponse {
  return {
    access_token: 'access-header',
    refresh_token: 'refresh-header',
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
      ...overrides,
    },
  };
}

function makeProject(key: string, name: string): Project {
  return {
    id: `proj-${key}`,
    key,
    name,
    status: 'ACTIVE',
    story_sequence: 1,
    epic_sequence: 1,
    progress_pct: 50,
    ungrouped_changes_count: 0,
    open_questions_count: 0,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
  };
}

function makeNotificationsPayload(unread: number) {
  return {
    items: [],
    total: unread,
    limit: 1,
    offset: 0,
    counts: {
      all: unread,
      unread,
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
}

const LocationProbe: React.FC = () => {
  const location = useLocation();
  return <div data-testid="location-probe">{location.pathname}</div>;
};

function renderHeader(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AuthProvider>
          <Header />
          <Routes>
            <Route path="*" element={<LocationProbe />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );

  return { ...result, queryClient };
}

describe('Header contextual navigation and /projects/new fix', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    authStorage.saveTokenResponse(makeAuthResponse(), true);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('excludes /projects/new and /projects/NEW from activeProjectKey without rendering bell or fetching notifications', () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as typeof fetch;

    const lowerRender = renderHeader('/projects/new');
    expect(lowerRender.container.querySelector('[data-container="app-notifications-link"]')).toBeNull();
    expect(lowerRender.container.querySelector('[data-container="app-project-switcher"]')).toBeNull();
    expect(lowerRender.container.querySelector('[data-container="app-project-nav"]')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    lowerRender.unmount();

    const upperRender = renderHeader('/projects/NEW');
    expect(upperRender.container.querySelector('[data-container="app-notifications-link"]')).toBeNull();
    expect(upperRender.container.querySelector('[data-container="app-project-switcher"]')).toBeNull();
    expect(upperRender.container.querySelector('[data-container="app-project-nav"]')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    upperRender.unmount();
  });

  it('does not fetch projects or notifications on global routes / and /profile', () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as typeof fetch;

    const homeRender = renderHeader('/');
    expect(homeRender.container.querySelector('[data-container="app-project-switcher"]')).toBeNull();
    expect(homeRender.container.querySelector('[data-container="app-notifications-link"]')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    homeRender.unmount();

    const profileRender = renderHeader('/profile');
    expect(profileRender.container.querySelector('[data-container="app-project-switcher"]')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    profileRender.unmount();
  });

  it('renders contextual active links with URL-encoding inside /projects/:projectKey/*', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(makeNotificationsPayload(0)), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const { container, unmount } = renderHeader('/projects/NPF/kanban');
    const projectNav = container.querySelector('[data-container="app-project-nav"]') as HTMLElement;
    expect(projectNav).not.toBeNull();

    expect(within(projectNav).getByRole('link', { name: 'Cockpit' })).toHaveAttribute(
      'href',
      '/projects/NPF',
    );
    expect(within(projectNav).getByRole('link', { name: 'Cockpit' })).not.toHaveAttribute(
      'aria-current',
    );
    expect(within(projectNav).getByRole('link', { name: 'Kanban' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(projectNav).getByRole('link', { name: 'Changes' })).toHaveAttribute(
      'href',
      '/projects/NPF/changes',
    );
    expect(within(projectNav).getByRole('link', { name: 'Repositorios' })).toHaveAttribute(
      'href',
      '/projects/NPF/repositories',
    );
    expect(within(projectNav).getByRole('link', { name: 'Constitución' })).toHaveAttribute(
      'href',
      '/projects/NPF/constitution',
    );
    expect(within(projectNav).getByRole('link', { name: 'Configuración' })).toHaveAttribute(
      'href',
      '/projects/NPF/settings',
    );
    expect(container.querySelector('[data-container="app-notifications-link"]')).toHaveAttribute(
      'href',
      '/projects/NPF/notifications',
    );
    unmount();

    const encodedRender = renderHeader('/projects/NPF%20A/changes/NPF-1.1');
    const encodedNav = encodedRender.container.querySelector(
      '[data-container="app-project-nav"]',
    ) as HTMLElement;
    expect(within(encodedNav).getByRole('link', { name: 'Changes' })).toHaveAttribute(
      'href',
      '/projects/NPF%20A/changes',
    );
    expect(within(encodedNav).getByRole('link', { name: 'Changes' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/projects/NPF%20A/notifications'))).toBe(true);
    });
    encodedRender.unmount();
  });

  it('displays unread notifications badge (0 hidden, 5, 99+), refetches on prefix invalidation, and degrades silently on error', async () => {
    let unread = 5;
    let shouldFail = false;

    const fetchMock = vi.fn().mockImplementation(async () => {
      if (shouldFail) {
        return new Response(JSON.stringify({ code: 'FORBIDDEN', message: 'secret detail' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(makeNotificationsPayload(unread)), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { container, queryClient } = renderHeader('/projects/NPF');

    await waitFor(() => {
      expect(container.querySelector('[data-container="app-notifications-badge"]')).toHaveTextContent(
        '5',
      );
    });
    expect(container.querySelector('[data-container="app-notifications-link"]')).toHaveAttribute(
      'aria-label',
      'Notificaciones (5 sin leer)',
    );

    // Verify cap at 99+ via shared query key prefix invalidation
    unread = 142;
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ['notifications', 'NPF'] });
    });
    await waitFor(() => {
      expect(container.querySelector('[data-container="app-notifications-badge"]')).toHaveTextContent(
        '99+',
      );
    });

    // 0 hides the badge
    unread = 0;
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ['notifications', 'NPF'] });
    });
    await waitFor(() => {
      expect(container.querySelector('[data-container="app-notifications-badge"]')).toBeNull();
    });

    // Error degrades silently without crashing or leaking secret detail
    shouldFail = true;
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ['notifications', 'NPF'] });
    });
    await waitFor(() => {
      expect(container.querySelector('[data-container="app-notifications-link"]')).not.toBeNull();
    });
    expect(container.querySelector('[data-container="app-notifications-badge"]')).toBeNull();
    expect(container.textContent).not.toContain('secret detail');
  });

  it('loads project switcher lazily, navigates to another project, and closes on Escape or outside click', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/notifications')) {
        return new Response(JSON.stringify(makeNotificationsPayload(0)), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/projects?limit=200')) {
        return new Response(
          JSON.stringify({
            items: [makeProject('NPF', 'NP Factory'), makeProject('P12NT', 'Proyecto 12NT')],
            total: 2,
            limit: 200,
            offset: 0,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { container } = renderHeader('/projects/NPF');

    const switcherBtn = container.querySelector(
      '[data-container="app-project-switcher"]',
    ) as HTMLButtonElement;
    expect(switcherBtn).toHaveAttribute('aria-expanded', 'false');
    expect(container.querySelector('[data-container="app-project-switcher-menu"]')).toBeNull();

    // No lazy fetch before opening switcher
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/projects?limit=200'))).toBe(false);

    // Open switcher -> triggers lazy fetch
    await user.click(switcherBtn);
    await waitFor(() => {
      expect(container.querySelector('[data-container="app-project-switcher-menu"]')).not.toBeNull();
    });
    expect(switcherBtn).toHaveAttribute('aria-expanded', 'true');
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/projects?limit=200'))).toBe(true);

    // Close via Escape
    await user.keyboard('{Escape}');
    expect(switcherBtn).toHaveAttribute('aria-expanded', 'false');
    expect(container.querySelector('[data-container="app-project-switcher-menu"]')).toBeNull();

    // Reopen and close via outside click
    await user.click(switcherBtn);
    expect(container.querySelector('[data-container="app-project-switcher-menu"]')).not.toBeNull();
    await user.click(document.body);
    expect(container.querySelector('[data-container="app-project-switcher-menu"]')).toBeNull();

    // Reopen and switch project
    await user.click(switcherBtn);
    const menu = container.querySelector('[data-container="app-project-switcher-menu"]') as HTMLElement;
    await user.click(within(menu).getByRole('menuitem', { name: /P12NT/i }));
    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/projects/P12NT');
    });
    expect(container.querySelector('[data-container="app-project-switcher-menu"]')).toBeNull();
  });

  it('conditionally mounts mobile nav drawer without duplicate links when closed and closes on Escape or navigation', async () => {
    const user = userEvent.setup();
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(makeNotificationsPayload(3)), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as typeof fetch;

    const { container } = renderHeader('/projects/NPF');
    await waitFor(() => {
      expect(container.querySelector('[data-container="app-notifications-badge"]')).toHaveTextContent(
        '3',
      );
    });

    const mobileBtn = container.querySelector(
      '[data-container="app-mobile-menu-button"]',
    ) as HTMLButtonElement;
    expect(mobileBtn).toHaveAttribute('aria-expanded', 'false');
    expect(container.querySelector('[data-container="app-mobile-nav-drawer"]')).toBeNull();
    expect(screen.getAllByRole('link', { name: 'Kanban' })).toHaveLength(1);

    // Open mobile drawer
    await user.click(mobileBtn);
    const drawer = container.querySelector('[data-container="app-mobile-nav-drawer"]') as HTMLElement;
    expect(drawer).not.toBeNull();
    expect(mobileBtn).toHaveAttribute('aria-expanded', 'true');
    expect(within(drawer).getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: 'Bandeja de Preguntas' })).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: 'Usuarios' })).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: 'Cockpit' })).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: 'Kanban' })).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: 'Changes' })).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: 'Repositorios' })).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: 'Constitución' })).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: 'Configuración' })).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: /Notificaciones/i })).toHaveTextContent('3');
    expect(within(drawer).getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument();

    // Escape closes drawer
    await user.keyboard('{Escape}');
    expect(container.querySelector('[data-container="app-mobile-nav-drawer"]')).toBeNull();
    expect(mobileBtn).toHaveAttribute('aria-expanded', 'false');

    // Reopen and navigate -> closes drawer automatically
    await user.click(mobileBtn);
    const reopenedDrawer = container.querySelector(
      '[data-container="app-mobile-nav-drawer"]',
    ) as HTMLElement;
    await user.click(within(reopenedDrawer).getByRole('link', { name: 'Kanban' }));
    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/projects/NPF/kanban');
    });
    expect(container.querySelector('[data-container="app-mobile-nav-drawer"]')).toBeNull();
  });

  it('hides Usuarios link inside mobile drawer for non-admin users', async () => {
    const user = userEvent.setup();
    authStorage.saveTokenResponse(makeAuthResponse({ is_system_admin: false }), true);
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(makeNotificationsPayload(0)), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as typeof fetch;

    const { container } = renderHeader('/projects/NPF');
    expect(container.querySelector('[data-container="app-admin-users-link"]')).toBeNull();

    await user.click(
      container.querySelector('[data-container="app-mobile-menu-button"]') as HTMLButtonElement,
    );
    const drawer = container.querySelector('[data-container="app-mobile-nav-drawer"]') as HTMLElement;
    expect(within(drawer).queryByRole('link', { name: 'Usuarios' })).toBeNull();
  });
});
