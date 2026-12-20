import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, resolveSafeRedirectTarget, useAuth } from '../AuthContext';
import { RequireAuth } from '../RequireAuth';
import { RedirectIfAuthenticated } from '../RedirectIfAuthenticated';
import { Header } from '../../../components/layout/Header';
import { authStorage } from '../../../services/authStorage';
import { request } from '../../../services/apiClient';
import { AuthTokenResponse } from '../../../types';

function makeAuthResponse(): AuthTokenResponse {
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
  };
}

const LoginHarness: React.FC = () => {
  const { login, sessionNotice } = useAuth();
  return (
    <div>
      <h1>Login Screen</h1>
      {sessionNotice && <div role="alert">{sessionNotice}</div>}
      <button
        type="button"
        onClick={() =>
          login({
            identifier: 'atorres',
            password: 'password-1234',
            remember_me: false,
          })
        }
      >
        Trigger Login
      </button>
    </div>
  );
};

const ProtectedProbe: React.FC<{ label: string }> = ({ label }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  return (
    <div>
      <div>{label}</div>
      <div data-testid="current-path">{`${location.pathname}${location.search}`}</div>
      <div data-testid="current-user">{user?.username}</div>
      <button type="button" onClick={() => void logout()}>
        Logout
      </button>
    </div>
  );
};

function renderWithAuthRoutes(initialEntries: string[]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  queryClient.setQueryData(['projects'], [{ id: 'p1', key: 'NPF' }]);

  const utils = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <AuthProvider>
          <Header />
          <Routes>
            <Route element={<RedirectIfAuthenticated />}>
              <Route path="/login" element={<LoginHarness />} />
            </Route>
            <Route element={<RequireAuth />}>
              <Route path="/" element={<ProtectedProbe label="Dashboard Home" />} />
              <Route path="/profile" element={<ProtectedProbe label="Profile View" />} />
              <Route path="/projects/:projectKey/kanban" element={<ProtectedProbe label="Kanban View" />} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

  return { ...utils, queryClient };
}

describe('AuthContext and route guards', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('redirects unauthenticated visitor from protected route to /login and returns after login', async () => {
    const user = userEvent.setup();
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(makeAuthResponse()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as typeof fetch;

    renderWithAuthRoutes(['/projects/NPF/kanban?epic=E1']);

    expect(screen.getByText('Login Screen')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Trigger Login' }));

    await waitFor(() => {
      expect(screen.getByText('Kanban View')).toBeInTheDocument();
    });
    expect(screen.getByTestId('current-path')).toHaveTextContent('/projects/NPF/kanban?epic=E1');
    expect(screen.getByTestId('current-user')).toHaveTextContent('atorres');
  });

  it('redirects already authenticated visitor away from /login to /', () => {
    authStorage.saveTokenResponse(makeAuthResponse(), true);

    renderWithAuthRoutes(['/login']);

    expect(screen.getByText('Dashboard Home')).toBeInTheDocument();
    expect(screen.queryByText('Login Screen')).not.toBeInTheDocument();
  });

  it('clears query cache, session storage, and redirects to /login with notice when apiClient reports expired session', async () => {
    authStorage.saveTokenResponse(makeAuthResponse(), false);

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: 'INVALID_REFRESH_TOKEN', message: 'Revoked' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as typeof fetch;

    const { queryClient } = renderWithAuthRoutes(['/']);
    expect(screen.getByText('Dashboard Home')).toBeInTheDocument();
    expect(queryClient.getQueryData(['projects'])).toBeDefined();

    await act(async () => {
      await expect(request('projects')).rejects.toMatchObject({ status: 401 });
    });

    await waitFor(() => {
      expect(screen.getByText('Login Screen')).toBeInTheDocument();
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/expirado|revocada/i);
    expect(queryClient.getQueryData(['projects'])).toBeUndefined();
    expect(authStorage.getSession()).toBeNull();
  });

  it('validates redirect target against open redirects', () => {
    expect(resolveSafeRedirectTarget({ pathname: '/questions', search: '?status=OPEN' })).toBe('/questions?status=OPEN');
    expect(resolveSafeRedirectTarget('https://evil.example/phish')).toBe('/');
    expect(resolveSafeRedirectTarget('//evil.example/phish')).toBe('/');
    expect(resolveSafeRedirectTarget({ pathname: '//evil.example' })).toBe('/');
    expect(resolveSafeRedirectTarget({ pathname: '/login' })).toBe('/');
    expect(resolveSafeRedirectTarget(null)).toBe('/');
  });

  it('redirects unauthenticated visit to /profile to /login and returns after login', async () => {
    const user = userEvent.setup();
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(makeAuthResponse()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as typeof fetch;

    renderWithAuthRoutes(['/profile']);

    expect(screen.getByText('Login Screen')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Trigger Login' }));

    await waitFor(() => {
      expect(screen.getByText('Profile View')).toBeInTheDocument();
    });
    expect(screen.getByTestId('current-path')).toHaveTextContent('/profile');
  });

  it('navigates to /profile when clicking app-profile-link inside app-user-session without logging out', async () => {
    const user = userEvent.setup();
    authStorage.saveTokenResponse(makeAuthResponse(), true);
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as typeof fetch;

    const { container } = renderWithAuthRoutes(['/']);
    expect(screen.getByText('Dashboard Home')).toBeInTheDocument();

    const profileLink = container.querySelector('[data-container="app-profile-link"]') as HTMLAnchorElement;
    expect(profileLink).not.toBeNull();
    expect(profileLink).toHaveAttribute('href', '/profile');

    await user.click(profileLink);

    await waitFor(() => {
      expect(screen.getByText('Profile View')).toBeInTheDocument();
    });
    expect(authStorage.getSession()).not.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
