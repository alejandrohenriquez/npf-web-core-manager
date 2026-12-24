import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../AuthContext';
import { ForcePasswordChangeView } from '../ForcePasswordChangeView';
import { authStorage } from '../../../services/authStorage';
import { AuthTokenResponse } from '../../../types';

function makeAuthResponse(mustChangePassword = true, rememberMe = true): AuthTokenResponse {
  return {
    access_token: 'access-temp',
    refresh_token: 'refresh-temp',
    token_type: 'bearer',
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    refresh_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    user: {
      id: 'user-1',
      username: 'mfernandez',
      email: 'mfernandez@npfactory.dev',
      full_name: 'María Fernández',
      primary_role: 'DEVELOPER',
      timezone: 'America/Santiago',
      is_active: true,
      is_system_admin: false,
      must_change_password: mustChangePassword,
    },
  };
}

const DestinationProbe: React.FC<{ label: string }> = ({ label }) => {
  const location = useLocation();
  return (
    <div>
      <div>{label}</div>
      <div data-testid="dest-path">{`${location.pathname}${location.search}`}</div>
    </div>
  );
};

function renderForcePasswordChange(initialEntry: string | { pathname: string; state?: unknown } = '/change-password') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

  const utils = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<div>Login Destino</div>} />
            <Route path="/change-password" element={<ForcePasswordChangeView />} />
            <Route path="/" element={<DestinationProbe label="Dashboard Destino" />} />
            <Route path="/projects/:projectKey/kanban" element={<DestinationProbe label="Kanban Destino" />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

  return { ...utils, queryClient, invalidateSpy };
}

describe('ForcePasswordChangeView', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    authStorage.saveTokenResponse(makeAuthResponse(true), true);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('renders required data-containers, validates 12-char policy, blocks reusing current password, and toggles visibility', async () => {
    const user = userEvent.setup();
    const { container } = renderForcePasswordChange();

    expect(container.querySelector('[data-container="force-password-change-view"]')).not.toBeNull();
    expect(container.querySelector('[data-container="force-password-change-card"]')).not.toBeNull();
    expect(container.querySelector('[data-container="force-password-change-banner"]')).not.toBeNull();
    expect(container.querySelector('[data-container="force-password-change-form"]')).not.toBeNull();
    expect(container.querySelector('[data-container="force-password-change-footer"]')).not.toBeNull();

    const currentInput = container.querySelector('#fpc-current-password') as HTMLInputElement;
    const newInput = container.querySelector('#fpc-new-password') as HTMLInputElement;
    const confirmInput = container.querySelector('#fpc-confirm-password') as HTMLInputElement;
    const submitBtn = screen.getByRole('button', { name: 'Guardar nueva contraseña' });

    expect(submitBtn).toBeDisabled();

    // Too short
    await user.type(currentInput, 'TempPassword!2026');
    await user.type(newInput, 'short');
    await user.type(confirmInput, 'short');
    expect(submitBtn).toBeDisabled();

    // Same as current password
    await user.clear(newInput);
    await user.type(newInput, 'TempPassword!2026');
    await user.clear(confirmInput);
    await user.type(confirmInput, 'TempPassword!2026');
    expect(submitBtn).toBeDisabled();
    expect(
      screen.getByText(/La nueva contraseña debe ser distinta de la contraseña temporal o actual/i)
    ).toBeInTheDocument();

    // Toggle visibility
    await user.click(screen.getByRole('button', { name: 'Mostrar contraseña temporal o actual' }));
    expect(currentInput.type).toBe('text');
    await user.click(screen.getByRole('button', { name: 'Ocultar contraseña temporal o actual' }));
    expect(currentInput.type).toBe('password');

    // Valid distinct password matching confirmation
    await user.clear(newInput);
    await user.type(newInput, 'NewSecurePass!2027');
    await user.clear(confirmInput);
    await user.type(confirmInput, 'NewSecurePass!2027');
    expect(submitBtn).toBeEnabled();
  });

  it('shows 401 INVALID_CREDENTIALS and 422 VALIDATION_ERROR without refresh, logout, or clearing flag', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 'INVALID_CREDENTIALS', message: 'Wrong password' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 'VALIDATION_ERROR', message: 'Must differ from current' }), {
          status: 422,
          headers: { 'Content-Type': 'application/json' },
        })
      );
    globalThis.fetch = fetchMock as typeof fetch;

    const { container } = renderForcePasswordChange();
    const currentInput = container.querySelector('#fpc-current-password') as HTMLInputElement;
    const newInput = container.querySelector('#fpc-new-password') as HTMLInputElement;
    const confirmInput = container.querySelector('#fpc-confirm-password') as HTMLInputElement;

    await user.type(currentInput, 'WrongTempPass!1');
    await user.type(newInput, 'NewSecurePass!2027');
    await user.type(confirmInput, 'NewSecurePass!2027');
    await user.click(screen.getByRole('button', { name: 'Guardar nueva contraseña' }));

    const errorBanner401 = await screen.findByRole('alert');
    expect(errorBanner401).toHaveAttribute('data-container', 'force-password-change-error-banner');
    expect(errorBanner401).toHaveTextContent(/contraseña temporal o actual es incorrecta/i);
    expect(authStorage.getSession()?.user.must_change_password).toBe(true);
    expect(screen.queryByText('Login Destino')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Guardar nueva contraseña' }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/al menos 12 caracteres y ser distinta/i);
    });
    expect(authStorage.getSession()?.user.must_change_password).toBe(true);
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/auth/refresh'))).toBe(false);
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/auth/logout'))).toBe(false);
  });

  it('clears must_change_password, invalidates profile and sessions, preserves remember_me, and navigates to safe return target on success', async () => {
    const user = userEvent.setup();
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ status: 'password_updated' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as typeof fetch;

    const { container, invalidateSpy } = renderForcePasswordChange({
      pathname: '/change-password',
      state: { from: '/projects/NPF/kanban?epic=E1' },
    });

    await user.type(container.querySelector('#fpc-current-password') as HTMLInputElement, 'TempPassword!2026');
    await user.type(container.querySelector('#fpc-new-password') as HTMLInputElement, 'BrandNewPass!2027');
    await user.type(container.querySelector('#fpc-confirm-password') as HTMLInputElement, 'BrandNewPass!2027');
    await user.click(screen.getByRole('button', { name: 'Guardar nueva contraseña' }));

    await waitFor(() => {
      expect(screen.getByText('Kanban Destino')).toBeInTheDocument();
    });
    expect(screen.getByTestId('dest-path')).toHaveTextContent('/projects/NPF/kanban?epic=E1');
    expect(authStorage.getSession()?.user.must_change_password).toBe(false);
    expect(authStorage.getSession()?.remember_me).toBe(true);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['users', 'me'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['users', 'me', 'sessions'] });
  });
});
