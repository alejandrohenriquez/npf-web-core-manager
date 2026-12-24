import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../AuthContext';
import { LoginView } from '../LoginView';
import { AUTH_STORAGE_KEY, authStorage } from '../../../services/authStorage';
import { AuthTokenResponse } from '../../../types';

function makeAuthResponse(userOverrides?: Partial<AuthTokenResponse['user']>): AuthTokenResponse {
  return {
    access_token: 'access-token-1',
    refresh_token: 'refresh-token-1',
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
      ...userOverrides,
    },
  };
}

function renderLoginView(initialEntry: string | { pathname: string; state?: unknown } = '/login') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginView />} />
            <Route path="/change-password" element={<div>Change Password Destino</div>} />
            <Route path="/" element={<div>Dashboard Destino</div>} />
            <Route path="/projects/:projectKey/kanban" element={<div>Kanban Destino</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('LoginView', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('renders empty local sign-in controls and local-only notice without OAuth options', () => {
    const { container } = renderLoginView();

    const identifierInput = screen.getByLabelText('Usuario o correo electrónico') as HTMLInputElement;
    const passwordInput = screen.getByLabelText('Contraseña') as HTMLInputElement;
    const rememberCheckbox = screen.getByLabelText('Recordar sesión') as HTMLInputElement;

    expect(identifierInput.value).toBe('');
    expect(passwordInput.value).toBe('');
    expect(passwordInput.type).toBe('password');
    expect(rememberCheckbox.checked).toBe(false);
    expect(screen.getByRole('button', { name: 'Entrar al Dashboard' })).toBeEnabled();
    expect(
      screen.getByText('Sesión emitida localmente por el servidor. Sin redirecciones ni proveedores OAuth externos.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /oauth|google|github|sso/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /oauth|google|github|sso/i })).not.toBeInTheDocument();

    expect(container.querySelector('[data-container="login-view"]')).not.toBeNull();
    expect(container.querySelector('[data-container="login-card"]')).not.toBeNull();
    expect(container.querySelector('[data-container="login-form"]')).not.toBeNull();
    expect(container.querySelector('[data-container="login-security-footer"]')).not.toBeNull();
  });

  it('toggles password visibility between Mostrar and Ocultar', async () => {
    const user = userEvent.setup();
    renderLoginView();

    const passwordInput = screen.getByLabelText('Contraseña') as HTMLInputElement;
    await user.type(passwordInput, 'super-secret-123');
    expect(passwordInput.type).toBe('password');

    await user.click(screen.getByRole('button', { name: /mostrar/i }));
    expect(passwordInput.type).toBe('text');
    expect(screen.getByRole('button', { name: /ocultar/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /ocultar/i }));
    expect(passwordInput.type).toBe('password');
    expect(screen.getByRole('button', { name: /mostrar/i })).toBeInTheDocument();
  });

  it('shows administrator password reset hint inline when clicking ¿Olvidaste tu contraseña?', async () => {
    const user = userEvent.setup();
    renderLoginView();

    expect(
      screen.queryByText('Solicita el restablecimiento de contraseña local al administrador de la instancia CORE MANAGER.')
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '¿Olvidaste tu contraseña?' }));

    expect(
      screen.getByText('Solicita el restablecimiento de contraseña local al administrador de la instancia CORE MANAGER.')
    ).toBeInTheDocument();
  });

  it('disables submit button with loading indicator during login request and persists to localStorage when remember_me is checked', async () => {
    const user = userEvent.setup();
    let resolveFetch!: (res: Response) => void;
    const pendingPromise = new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    });

    const fetchMock = vi.fn().mockReturnValue(pendingPromise);
    globalThis.fetch = fetchMock as typeof fetch;

    renderLoginView({
      pathname: '/login',
      state: { from: { pathname: '/projects/NPF/kanban' } },
    });

    await user.type(screen.getByLabelText('Usuario o correo electrónico'), 'atorres@example.com');
    await user.type(screen.getByLabelText('Contraseña'), 'super-secret-123');
    await user.click(screen.getByLabelText('Recordar sesión'));
    await user.click(screen.getByRole('button', { name: 'Entrar al Dashboard' }));

    const submitBtn = screen.getByRole('button', { name: 'Entrar al Dashboard' });
    expect(submitBtn).toBeDisabled();
    expect(submitBtn).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByTestId('login-loading-indicator')).toBeInTheDocument();

    resolveFetch(
      new Response(JSON.stringify(makeAuthResponse()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await waitFor(() => {
      expect(screen.getByText('Kanban Destino')).toBeInTheDocument();
    });

    expect(window.localStorage.getItem(AUTH_STORAGE_KEY)).not.toBeNull();
    expect(window.sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
    expect(authStorage.getSession()?.remember_me).toBe(true);
  });

  it('stores session in sessionStorage when remember_me is unchecked', async () => {
    const user = userEvent.setup();
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(makeAuthResponse()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as typeof fetch;

    renderLoginView();

    await user.type(screen.getByLabelText('Usuario o correo electrónico'), 'atorres');
    await user.type(screen.getByLabelText('Contraseña'), 'super-secret-123');
    await user.click(screen.getByRole('button', { name: 'Entrar al Dashboard' }));

    await waitFor(() => {
      expect(screen.getByText('Dashboard Destino')).toBeInTheDocument();
    });

    expect(window.sessionStorage.getItem(AUTH_STORAGE_KEY)).not.toBeNull();
    expect(window.localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
    expect(authStorage.getSession()?.remember_me).toBe(false);
  });

  it('renders inline error banner for 401 INVALID_CREDENTIALS without storing tokens', async () => {
    const user = userEvent.setup();
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ code: 'INVALID_CREDENTIALS', message: 'Invalid username/email or password' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    ) as typeof fetch;

    renderLoginView();

    await user.type(screen.getByLabelText('Usuario o correo electrónico'), 'atorres');
    await user.type(screen.getByLabelText('Contraseña'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Entrar al Dashboard' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/credenciales inválidas/i);
    expect(authStorage.getSession()).toBeNull();
    expect(screen.getByRole('button', { name: 'Entrar al Dashboard' })).toBeEnabled();
  });

  it('renders inline error banner for 403 USER_INACTIVE and connectivity errors', async () => {
    const user = userEvent.setup();
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({ code: 'USER_INACTIVE', message: 'User account is inactive' }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      )
    ) as typeof fetch;

    renderLoginView();

    await user.type(screen.getByLabelText('Usuario o correo electrónico'), 'inactive-user');
    await user.type(screen.getByLabelText('Contraseña'), 'password-123456');
    await user.click(screen.getByRole('button', { name: 'Entrar al Dashboard' }));

    const inactiveAlert = await screen.findByRole('alert');
    expect(inactiveAlert).toHaveTextContent(/inactiva.*administrador/i);

    globalThis.fetch = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')) as typeof fetch;
    await user.click(screen.getByRole('button', { name: 'Entrar al Dashboard' }));

    const networkAlert = await screen.findByRole('alert');
    expect(networkAlert).toHaveTextContent(/conectar con el servidor/i);
  });

  it('redirects to /change-password preserving return target when login returns must_change_password=true', async () => {
    const user = userEvent.setup();
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(makeAuthResponse({ must_change_password: true })), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as typeof fetch;

    renderLoginView({
      pathname: '/login',
      state: { from: { pathname: '/projects/NPF/kanban' } },
    });

    await user.type(screen.getByLabelText('Usuario o correo electrónico'), 'atorres');
    await user.type(screen.getByLabelText('Contraseña'), 'TempPassword!2026');
    await user.click(screen.getByRole('button', { name: 'Entrar al Dashboard' }));

    await waitFor(() => {
      expect(screen.getByText('Change Password Destino')).toBeInTheDocument();
    });
    expect(authStorage.getSession()?.user.must_change_password).toBe(true);
    expect(screen.queryByText('Kanban Destino')).not.toBeInTheDocument();
  });
});
