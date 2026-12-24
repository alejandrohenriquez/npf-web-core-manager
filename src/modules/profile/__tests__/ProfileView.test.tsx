import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Header } from '../../../components/layout/Header';
import { AuthProvider } from '../../auth/AuthContext';
import { RequireAuth } from '../../auth/RequireAuth';
import { AUTH_STORAGE_KEY, authStorage } from '../../../services/authStorage';
import { ProfileView } from '../ProfileView';
import { AuthTokenResponse, UserProfileResponse, UserSessionResponse } from '../../../types';

function makeAuthResponse(overrides?: Partial<AuthTokenResponse['user']>): AuthTokenResponse {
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
      primary_role: 'Arquitecta Principal',
      timezone: 'America/Santiago',
      is_active: true,
      is_system_admin: true,
      notify_blocking_questions: true,
      confirm_on_design_approval: false,
      ...overrides,
    },
  };
}

function makeProfile(overrides?: Partial<UserProfileResponse>): UserProfileResponse {
  return {
    id: 'user-1',
    username: 'atorres',
    email: 'atorres@example.com',
    full_name: 'Andrea Torres',
    primary_role: 'Arquitecta Principal',
    timezone: 'Asia/Tokyo',
    is_active: true,
    is_system_admin: true,
    notify_blocking_questions: true,
    confirm_on_design_approval: false,
    project_memberships: [
      {
        project_id: 'p-1',
        project_key: 'NPF',
        project_name: 'NP Factory',
        project_status: 'ACTIVE',
        role: 'OWNER',
      },
      {
        project_id: 'p-2',
        project_key: 'P12NT',
        project_name: 'Proyecto 12NT',
        project_status: 'ACTIVE',
        role: 'ARCHITECT',
      },
      {
        project_id: 'p-3',
        project_key: 'OPS',
        project_name: 'Plataforma Ops',
        project_status: 'ACTIVE',
        role: 'DEVELOPER',
      },
      {
        project_id: 'p-4',
        project_key: 'DOC',
        project_name: 'Portal Docs',
        project_status: 'PAUSED',
        role: 'VIEWER',
      },
    ],
    created_at: '2026-01-01T12:00:00Z',
    updated_at: '2026-12-01T12:00:00Z',
    ...overrides,
  };
}

function makeSessions(): UserSessionResponse[] {
  return [
    {
      id: 'sess-current',
      user_id: 'user-1',
      remember_me: true,
      is_current: true,
      expires_at: '2026-12-20T18:00:00Z',
      refresh_expires_at: '2026-12-27T18:00:00Z',
      revoked_at: null,
      created_at: '2026-12-20T14:00:00Z',
      updated_at: '2026-12-20T14:00:00Z',
    },
    {
      id: 'sess-remote',
      user_id: 'user-1',
      remember_me: false,
      is_current: false,
      expires_at: '2026-12-20T19:00:00Z',
      refresh_expires_at: '2026-12-21T19:00:00Z',
      revoked_at: null,
      created_at: '2026-12-19T10:00:00Z',
      updated_at: '2026-12-19T10:00:00Z',
    },
  ];
}

function renderProfileRoute(initialEntry = '/profile') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AuthProvider>
          <Header />
          <Routes>
            <Route path="/login" element={<h1>Login Screen</h1>} />
            <Route element={<RequireAuth />}>
              <Route path="/" element={<div>Dashboard Home</div>} />
              <Route path="/profile" element={<ProfileView />} />
              <Route path="/projects/:projectKey" element={<div>Cockpit Destino</div>} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

  return { ...result, queryClient };
}

describe('ProfileView integration', () => {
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

  it('loads profile from /users/me, navigates from header chip, keeps username readonly, shows admin badge and preserves custom timezone', async () => {
    const user = userEvent.setup();
    const profile = makeProfile({ timezone: 'Asia/Tokyo', is_system_admin: true });
    const sessions = makeSessions();

    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/users/me/sessions')) {
        return new Response(JSON.stringify(sessions), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/users/me')) {
        return new Response(JSON.stringify(profile), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { container } = renderProfileRoute('/');

    const profileLink = container.querySelector('[data-container="app-profile-link"]') as HTMLAnchorElement;
    expect(profileLink).not.toBeNull();
    await user.click(profileLink);

    await waitFor(() => {
      expect(container.querySelector('[data-container="profile-account-form"]')).not.toBeNull();
    });

    expect(profileLink).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Administrador del Sistema')).toBeInTheDocument();

    const usernameInput = screen.getByLabelText('Usuario') as HTMLInputElement;
    expect(usernameInput.value).toBe('atorres');
    expect(usernameInput).toHaveAttribute('readonly');

    expect((screen.getByLabelText('Nombre completo') as HTMLInputElement).value).toBe('Andrea Torres');
    expect((screen.getByLabelText('Correo electrónico') as HTMLInputElement).value).toBe('atorres@example.com');
    expect((screen.getByLabelText('Rol principal') as HTMLInputElement).value).toBe('Arquitecta Principal');
    expect((screen.getByLabelText('Zona horaria') as HTMLSelectElement).value).toBe('Asia/Tokyo');
    expect((screen.getByLabelText(/Notificar preguntas bloqueantes/i) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText(/Solicitar confirmación al aprobar diseños/i) as HTMLInputElement).checked).toBe(false);

    expect(container.querySelector('[data-container="profile-header"]')).not.toBeNull();
    expect(container.querySelector('[data-container="profile-account-card"]')).not.toBeNull();
    expect(container.querySelector('[data-container="profile-notifications-card"]')).not.toBeNull();
    expect(container.querySelector('[data-container="profile-security-card"]')).not.toBeNull();
    expect(container.querySelector('[data-container="profile-password-form"]')).not.toBeNull();
    expect(container.querySelector('[data-container="profile-projects-card"]')).not.toBeNull();
    expect(container.querySelector('[data-container="profile-sessions-card"]')).not.toBeNull();
    expect(container.querySelector('[data-container="profile-logout-card"]')).not.toBeNull();
  });

  it('saves edited account details and notification preferences, updates header immediately, and does not persist memberships/timestamps in storage', async () => {
    const user = userEvent.setup();
    let currentProfile = makeProfile();

    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/users/me/sessions')) {
        return new Response(JSON.stringify(makeSessions()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/users/me') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body));
        currentProfile = {
          ...currentProfile,
          ...body,
          updated_at: '2026-12-20T15:00:00Z',
        };
        return new Response(JSON.stringify(currentProfile), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/users/me')) {
        return new Response(JSON.stringify(currentProfile), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { container } = renderProfileRoute();

    const fullNameInput = await screen.findByLabelText('Nombre completo');
    const emailInput = screen.getByLabelText('Correo electrónico');
    const roleInput = screen.getByLabelText('Rol principal');
    const timezoneSelect = screen.getByLabelText('Zona horaria');
    const blockingCheckbox = screen.getByLabelText(/Notificar preguntas bloqueantes/i);
    const confirmCheckbox = screen.getByLabelText(/Solicitar confirmación al aprobar diseños/i);

    await user.clear(fullNameInput);
    await user.type(fullNameInput, 'Andrea T. Gómez');
    await user.clear(emailInput);
    await user.type(emailInput, 'andrea.gomez@example.com');
    await user.clear(roleInput);
    await user.type(roleInput, 'Tech Lead');
    await user.selectOptions(timezoneSelect, 'Europe/Madrid');
    await user.click(blockingCheckbox);
    await user.click(confirmCheckbox);

    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/perfil y preferencias actualizados/i);
    });

    const patchCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url).endsWith('/users/me') && init?.method === 'PATCH'
    );
    expect(patchCall).toBeDefined();
    expect(JSON.parse(String(patchCall![1]?.body))).toEqual({
      full_name: 'Andrea T. Gómez',
      email: 'andrea.gomez@example.com',
      primary_role: 'Tech Lead',
      timezone: 'Europe/Madrid',
      notify_blocking_questions: false,
      confirm_on_design_approval: true,
    });

    const profileLink = container.querySelector('[data-container="app-profile-link"]');
    expect(profileLink).toHaveTextContent('Andrea T. Gómez');

    const stored = JSON.parse(window.localStorage.getItem(AUTH_STORAGE_KEY)!) as Record<string, unknown>;
    const storedUser = stored.user as Record<string, unknown>;
    expect(storedUser.full_name).toBe('Andrea T. Gómez');
    expect(storedUser.email).toBe('andrea.gomez@example.com');
    expect(storedUser.notify_blocking_questions).toBe(false);
    expect(storedUser.confirm_on_design_approval).toBe(true);
    expect(storedUser).not.toHaveProperty('project_memberships');
    expect(storedUser).not.toHaveProperty('created_at');
    expect(storedUser).not.toHaveProperty('updated_at');
  });

  it('shows inline error on 409 USER_ALREADY_EXISTS and 422 VALIDATION_ERROR while preserving user edits and stored summary', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/users/me/sessions')) {
        return new Response(JSON.stringify(makeSessions()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/users/me') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body));
        if (body.email === 'duplicado@example.com') {
          return new Response(
            JSON.stringify({ code: 'USER_ALREADY_EXISTS', message: 'Email already registered' }),
            { status: 409, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({ code: 'VALIDATION_ERROR', message: 'Invalid timezone' }),
          { status: 422, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/users/me')) {
        return new Response(JSON.stringify(makeProfile()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    renderProfileRoute();

    const emailInput = (await screen.findByLabelText('Correo electrónico')) as HTMLInputElement;
    await user.clear(emailInput);
    await user.type(emailInput, 'duplicado@example.com');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/ya existe otra cuenta.*correo/i);
    expect(emailInput.value).toBe('duplicado@example.com');
    expect(authStorage.getSession()?.user.email).toBe('atorres@example.com');

    await user.clear(emailInput);
    await user.type(emailInput, 'otro@example.com');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/datos de perfil inválidos/i);
    expect(emailInput.value).toBe('otro@example.com');
    expect(authStorage.getSession()?.user.email).toBe('atorres@example.com');
  });

  it('renders local-only identity without OAuth or admin-users link, validates password live, and toggles visibility', async () => {
    const user = userEvent.setup();
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/users/me/sessions')) {
        return new Response(JSON.stringify(makeSessions()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(makeProfile()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const { container } = renderProfileRoute();

    await waitFor(() => {
      expect(screen.getByText('atorres · Sesión local')).toBeInTheDocument();
    });

    const securityCard = container.querySelector('[data-container="profile-security-card"]') as HTMLElement;
    expect(within(securityCard).queryByRole('button', { name: /oauth|google|github|sso/i })).not.toBeInTheDocument();
    expect(within(securityCard).queryByRole('link', { name: /oauth|google|github|sso/i })).not.toBeInTheDocument();
    expect(within(securityCard).queryByRole('link', { name: /administrar usuarios/i })).not.toBeInTheDocument();
    expect(within(securityCard).queryByRole('button', { name: /administrar usuarios/i })).not.toBeInTheDocument();

    const currentInput = screen.getByLabelText('Contraseña actual') as HTMLInputElement;
    const newInput = screen.getByLabelText('Nueva contraseña') as HTMLInputElement;
    const confirmInput = screen.getByLabelText('Confirmar nueva contraseña') as HTMLInputElement;
    const submitBtn = screen.getByRole('button', { name: 'Actualizar contraseña' });

    expect(submitBtn).toBeDisabled();

    await user.type(currentInput, 'current-secret-123');
    await user.type(newInput, 'short');
    await user.type(confirmInput, 'different');
    expect(submitBtn).toBeDisabled();
    expect(screen.getByText('Las contraseñas no coinciden')).toBeInTheDocument();

    await user.clear(newInput);
    await user.type(newInput, 'very-strong-password-123');
    expect(submitBtn).toBeDisabled();

    await user.clear(confirmInput);
    await user.type(confirmInput, 'very-strong-password-123');
    expect(screen.getByText('Las contraseñas coinciden')).toBeInTheDocument();
    expect(submitBtn).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Mostrar contraseña actual' }));
    expect(currentInput.type).toBe('text');
    expect(newInput.type).toBe('password');
    await user.click(screen.getByRole('button', { name: 'Ocultar contraseña actual' }));
    expect(currentInput.type).toBe('password');
  });

  it('handles 401 INVALID_CREDENTIALS on change-password without logging out or altering unsaved profile edits', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/change-password')) {
        return new Response(
          JSON.stringify({ code: 'INVALID_CREDENTIALS', message: 'Wrong current password' }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/users/me/sessions')) {
        return new Response(JSON.stringify(makeSessions()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(makeProfile()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    renderProfileRoute();

    const fullNameInput = (await screen.findByLabelText('Nombre completo')) as HTMLInputElement;
    await user.clear(fullNameInput);
    await user.type(fullNameInput, 'Cambio sin guardar');

    await user.type(screen.getByLabelText('Contraseña actual'), 'wrong-current-pass');
    await user.type(screen.getByLabelText('Nueva contraseña'), 'brand-new-strong-password');
    await user.type(screen.getByLabelText('Confirmar nueva contraseña'), 'brand-new-strong-password');
    await user.click(screen.getByRole('button', { name: 'Actualizar contraseña' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/contraseña actual es incorrecta/i);
    expect(screen.queryByRole('heading', { name: 'Login Screen' })).not.toBeInTheDocument();
    expect(authStorage.getSession()).not.toBeNull();
    expect(fullNameInput.value).toBe('Cambio sin guardar');

    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/auth/refresh'))).toBe(false);
    expect(
      fetchMock.mock.calls.some(([url, init]) => String(url).endsWith('/users/me') && init?.method === 'PATCH')
    ).toBe(false);
  });

  it('clears password fields and refetches sessions on successful password change', async () => {
    const user = userEvent.setup();
    let sessionsCalls = 0;

    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/change-password')) {
        return new Response(JSON.stringify({ status: 'password_updated' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/users/me/sessions')) {
        sessionsCalls += 1;
        const data = sessionsCalls === 1 ? makeSessions() : [makeSessions()[0]];
        return new Response(JSON.stringify(data), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(makeProfile()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    renderProfileRoute();

    const currentInput = (await screen.findByLabelText('Contraseña actual')) as HTMLInputElement;
    const newInput = screen.getByLabelText('Nueva contraseña') as HTMLInputElement;
    const confirmInput = screen.getByLabelText('Confirmar nueva contraseña') as HTMLInputElement;

    await user.type(currentInput, 'current-secret-123');
    await user.type(newInput, 'new-strong-password-456');
    await user.type(confirmInput, 'new-strong-password-456');
    await user.click(screen.getByRole('button', { name: 'Actualizar contraseña' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/contraseña actualizada.*demás sesiones/i);
    });

    const changeCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/auth/change-password'));
    expect(JSON.parse(String(changeCall![1]?.body))).toEqual({
      current_password: 'current-secret-123',
      new_password: 'new-strong-password-456',
    });

    expect(currentInput.value).toBe('');
    expect(newInput.value).toBe('');
    expect(confirmInput.value).toBe('');
    expect(authStorage.getSession()).not.toBeNull();

    await waitFor(() => {
      expect(sessionsCalls).toBeGreaterThanOrEqual(2);
      expect(screen.queryByRole('button', { name: 'Revocar' })).not.toBeInTheDocument();
    });
  });

  it('renders localized project membership roles with cockpit links and handles empty memberships state', async () => {
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/users/me/sessions')) {
        return new Response(JSON.stringify(makeSessions()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(makeProfile()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { container, unmount } = renderProfileRoute();

    await screen.findByText('Proyecto 12NT');
    const projectsCard = container.querySelector(
      '[data-container="profile-projects-card"]'
    ) as HTMLElement;
    expect(projectsCard).not.toBeNull();
    expect(within(projectsCard).getByText('NP Factory')).toBeInTheDocument();
    expect(within(projectsCard).getByText('Owner')).toBeInTheDocument();
    expect(within(projectsCard).getByText('Arquitecto')).toBeInTheDocument();
    expect(within(projectsCard).getByText('Desarrollador')).toBeInTheDocument();
    expect(within(projectsCard).getByText('Lector')).toBeInTheDocument();

    const links = within(projectsCard).getAllByRole('link', { name: /abrir cockpit/i });
    expect(links[0]).toHaveAttribute('href', '/projects/NPF');
    expect(links[1]).toHaveAttribute('href', '/projects/P12NT');

    unmount();

    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/users/me/sessions')) {
        return new Response(JSON.stringify(makeSessions()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(makeProfile({ project_memberships: [] })), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    renderProfileRoute();
    expect(await screen.findByText(/aún no tienes proyectos asignados/i)).toBeInTheDocument();
  });

  it('lists active sessions, revokes non-current session on 204, handles 404 SESSION_NOT_FOUND, and logs out current session', async () => {
    const user = userEvent.setup();
    let activeSessions = makeSessions();
    let deleteStatus = 204;

    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/users/me/sessions/') && init?.method === 'DELETE') {
        if (deleteStatus === 204) {
          activeSessions = activeSessions.filter((s) => !url.endsWith(s.id));
          return new Response(null, { status: 204 });
        }
        activeSessions = activeSessions.filter((s) => !url.endsWith(s.id));
        return new Response(
          JSON.stringify({ code: 'SESSION_NOT_FOUND', message: 'Session not found' }),
          { status: 404, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/users/me/sessions')) {
        return new Response(JSON.stringify(activeSessions), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/auth/logout')) {
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify(makeProfile()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { container, unmount, queryClient } = renderProfileRoute();

    const sessionsCard = (await screen.findByText('Sesión actual')).closest(
      '[data-container="profile-sessions-card"]'
    ) as HTMLElement;
    expect(within(sessionsCard).getByText('Recordada')).toBeInTheDocument();
    expect(within(sessionsCard).getByText('Temporal')).toBeInTheDocument();
    const revokeButtons = within(sessionsCard).getAllByRole('button', { name: 'Revocar' });
    expect(revokeButtons).toHaveLength(1);

    await user.click(revokeButtons[0]);

    await waitFor(() => {
      expect(within(sessionsCard).getByRole('status')).toHaveTextContent(/sesión revocada correctamente/i);
    });
    await waitFor(() => {
      expect(within(sessionsCard).queryByRole('button', { name: 'Revocar' })).not.toBeInTheDocument();
    });

    const logoutCard = container.querySelector('[data-container="profile-logout-card"]') as HTMLElement;
    queryClient.setQueryData(['temp-key'], 'temp-value');
    await user.click(within(logoutCard).getByRole('button', { name: 'Cerrar sesión' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Login Screen' })).toBeInTheDocument();
    });
    expect(authStorage.getSession()).toBeNull();
    expect(queryClient.getQueryData(['temp-key'])).toBeUndefined();
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/auth/logout'))).toBe(true);

    unmount();

    // Test 404 SESSION_NOT_FOUND path cleanly
    authStorage.saveTokenResponse(makeAuthResponse(), true);
    activeSessions = makeSessions();
    deleteStatus = 404;

    renderProfileRoute();
    const revokeBtn = await screen.findByRole('button', { name: 'Revocar' });
    await user.click(revokeBtn);

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/ya no estaba activa/i);
    });
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Revocar' })).not.toBeInTheDocument();
    });
  });

  it('shows profile-admin-users-link exclusively for system admins and syncs must_change_password from /users/me', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/users/me/sessions')) {
        return new Response(JSON.stringify(makeSessions()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify(makeProfile({ is_system_admin: true, must_change_password: false })),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const { container, unmount } = renderProfileRoute();
    await waitFor(() => {
      expect(container.querySelector('[data-container="profile-admin-users-link"]')).not.toBeNull();
    });
    expect(container.querySelector('[data-container="profile-admin-users-link"]')).toHaveAttribute(
      'href',
      '/admin/users'
    );
    unmount();

    // Standard user without system admin does not see link; must_change_password=true syncs into storage
    authStorage.saveTokenResponse(makeAuthResponse({ is_system_admin: false, must_change_password: false }), true);
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/users/me/sessions')) {
        return new Response(JSON.stringify(makeSessions()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify(makeProfile({ is_system_admin: false, must_change_password: true })),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const standardRender = renderProfileRoute();
    await waitFor(() => {
      expect(authStorage.getSession()?.user.must_change_password).toBe(true);
    });
    expect(standardRender.container.querySelector('[data-container="profile-admin-users-link"]')).toBeNull();
    standardRender.unmount();
  });
});
