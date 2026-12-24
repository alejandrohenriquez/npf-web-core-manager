import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UsersAdminView } from '../UsersAdminView';
import { ApiError } from '../../../services/apiClient';
import { usersService } from '../../../services/usersService';
import { AuthUserSummary, PaginatedResponse, UserResponse } from '../../../types';

const mockUseAuth = vi.fn();

vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../../../services/usersService', () => ({
  usersService: {
    listUsers: vi.fn(),
    createUser: vi.fn(),
    updateUser: vi.fn(),
    resetUserPassword: vi.fn(),
  },
}));

const mockedUsersService = vi.mocked(usersService);

function makeUser(overrides?: Partial<UserResponse>): UserResponse {
  return {
    id: 'user-admin',
    username: 'atorres',
    email: 'atorres@npfactory.dev',
    full_name: 'Andrés Torres',
    primary_role: 'Arquitecto Técnico',
    timezone: 'America/Santiago',
    is_active: true,
    is_system_admin: true,
    notify_blocking_questions: true,
    confirm_on_design_approval: true,
    must_change_password: false,
    project_memberships: [
      {
        project_id: 'proj-1',
        project_key: 'NPF',
        project_name: 'NP Factory',
        project_status: 'ACTIVE',
        role: 'OWNER',
      },
    ],
    created_at: '2026-01-01T10:00:00Z',
    updated_at: '2026-01-02T10:00:00Z',
    ...overrides,
  };
}

function makeAuthUser(overrides?: Partial<AuthUserSummary>): AuthUserSummary {
  return {
    id: 'user-admin',
    username: 'atorres',
    email: 'atorres@npfactory.dev',
    full_name: 'Andrés Torres',
    primary_role: 'Arquitecto Técnico',
    timezone: 'America/Santiago',
    is_active: true,
    is_system_admin: true,
    must_change_password: false,
    ...overrides,
  };
}

function renderView(currentUser: AuthUserSummary) {
  mockUseAuth.mockReturnValue({
    user: currentUser,
    isAuthenticated: true,
    isLoading: false,
    sessionNotice: null,
    login: vi.fn(),
    logout: vi.fn(),
    updateUser: vi.fn(),
    clearSessionNotice: vi.fn(),
  });

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/admin/users']}>
        <UsersAdminView />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('UsersAdminView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('blocks non-admin users fail-closed without calling GET /api/v1/users', () => {
    renderView(makeAuthUser({ is_system_admin: false }));

    expect(screen.getByText(/Acceso restringido/i)).toBeInTheDocument();
    expect(document.querySelector('[data-container="users-admin-forbidden"]')).not.toBeNull();
    expect(screen.getByRole('link', { name: /Volver al Dashboard/i })).toHaveAttribute('href', '/');
    expect(mockedUsersService.listUsers).not.toHaveBeenCalled();
  });

  it('renders paginated users, real KPIs, badges, read-only memberships, and self-deactivate disabled', async () => {
    const admin = makeUser();
    const pendingUser = makeUser({
      id: 'user-2',
      username: 'mfernandez',
      email: 'mfernandez@npfactory.dev',
      full_name: 'María Fernández',
      primary_role: 'DEVELOPER',
      is_system_admin: false,
      must_change_password: true,
      project_memberships: [
        {
          project_id: 'proj-2',
          project_key: 'P12NT',
          project_name: 'Proyecto 12NT',
          project_status: 'ACTIVE',
          role: 'ARCHITECT',
        },
      ],
    });
    const inactiveUser = makeUser({
      id: 'user-3',
      username: 'lsilva',
      email: 'lsilva@npfactory.dev',
      full_name: 'Lucía Silva',
      is_active: false,
      is_system_admin: false,
      project_memberships: [],
    });

    mockedUsersService.listUsers.mockImplementation(async (params) => {
      if (params?.is_active === true && params?.limit === 1) {
        return { items: [admin], total: 2, limit: 1, offset: 0 };
      }
      return {
        items: [admin, pendingUser, inactiveUser],
        total: 25,
        limit: 20,
        offset: params?.offset ?? 0,
      } satisfies PaginatedResponse<UserResponse>;
    });

    renderView(makeAuthUser());

    await waitFor(() => {
      expect(screen.getByText('María Fernández')).toBeInTheDocument();
    });

    // KPIs
    const kpis = document.querySelector('[data-container="users-admin-kpis"]')!;
    expect(within(kpis as HTMLElement).getByText('25')).toBeInTheDocument();
    expect(within(kpis as HTMLElement).getByText('2')).toBeInTheDocument();
    expect(within(kpis as HTMLElement).getByText(/Local · CORE MANAGER/i)).toBeInTheDocument();

    // Badges and read-only memberships
    expect(screen.getByText('Admin')).toBeInTheDocument();
    expect(screen.getByText('Cambio pendiente')).toBeInTheDocument();
    expect(screen.getByText('Inactiva')).toBeInTheDocument();
    expect(screen.getByText('NPF · OWNER')).toBeInTheDocument();
    expect(screen.getByText('P12NT · ARCHITECT')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Agregar miembro/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Eliminar miembro/i })).toBeNull();

    // Self deactivation is disabled
    const selfRow = screen.getByText('Andrés Torres').closest('tr')!;
    expect(within(selfRow).getByRole('button', { name: 'Desactivar' })).toBeDisabled();

    // Pagination renders because total (25) > limit (20)
    expect(document.querySelector('[data-container="users-pagination"]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => {
      expect(mockedUsersService.listUsers).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 20, offset: 20 })
      );
    });
  });

  it('filters by query and status resetting offset to 0', async () => {
    mockedUsersService.listUsers.mockResolvedValue({
      items: [makeUser()],
      total: 25,
      limit: 20,
      offset: 0,
    });

    renderView(makeAuthUser());
    await waitFor(() => expect(screen.getByText('Andrés Torres')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => {
      expect(mockedUsersService.listUsers).toHaveBeenCalledWith(
        expect.objectContaining({ offset: 20 })
      );
    });

    fireEvent.change(screen.getByLabelText('Buscar usuarios locales'), {
      target: { value: 'maria' },
    });
    await waitFor(() => {
      expect(mockedUsersService.listUsers).toHaveBeenCalledWith(
        expect.objectContaining({ q: 'maria', offset: 0 })
      );
    });

    fireEvent.change(screen.getByLabelText('Filtrar por estado'), {
      target: { value: 'false' },
    });
    await waitFor(() => {
      expect(mockedUsersService.listUsers).toHaveBeenCalledWith(
        expect.objectContaining({ q: 'maria', is_active: false, offset: 0 })
      );
    });
  });

  it('creates a local user with must_change_password=true sent explicitly by default and clears password state', async () => {
    mockedUsersService.listUsers.mockResolvedValue({
      items: [makeUser()],
      total: 1,
      limit: 20,
      offset: 0,
    });
    mockedUsersService.createUser.mockResolvedValue(
      makeUser({
        id: 'user-new',
        username: 'snavarro',
        email: 'snavarro@npfactory.dev',
        full_name: 'Sofía Navarro',
        must_change_password: true,
      })
    );

    renderView(makeAuthUser());
    await waitFor(() => expect(screen.getByText('Andrés Torres')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Nuevo usuario local/i }));

    const mustChangeCheckbox = screen.getByLabelText(
      /Requerir cambio de contraseña en el próximo ingreso/i
    ) as HTMLInputElement;
    expect(mustChangeCheckbox.checked).toBe(true);

    fireEvent.change(screen.getByLabelText('Usuario local'), { target: { value: 'snavarro' } });
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'snavarro@npfactory.dev' },
    });
    fireEvent.change(screen.getByLabelText('Nombre completo'), {
      target: { value: 'Sofía Navarro' },
    });
    fireEvent.change(screen.getByLabelText(/Contraseña temporal/i), {
      target: { value: 'TempPassword!2026' },
    });
    fireEvent.change(screen.getByLabelText('Confirmar contraseña'), {
      target: { value: 'TempPassword!2026' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));

    await waitFor(() => {
      expect(mockedUsersService.createUser).toHaveBeenCalledWith(
        expect.objectContaining({
          username: 'snavarro',
          email: 'snavarro@npfactory.dev',
          full_name: 'Sofía Navarro',
          password: 'TempPassword!2026',
          must_change_password: true,
        })
      );
    });

    expect(
      await screen.findByText(/Cuenta local "snavarro" creada/i)
    ).toBeInTheDocument();
    expect(document.querySelector('[data-container="users-create-panel"]')).toBeNull();

    // Reopening panel confirms password fields were cleared
    fireEvent.click(screen.getByRole('button', { name: /Nuevo usuario local/i }));
    expect((screen.getByLabelText(/Contraseña temporal/i) as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Confirmar contraseña') as HTMLInputElement).value).toBe('');
  });

  it('shows 409 USER_ALREADY_EXISTS inside create panel keeping non-password inputs', async () => {
    mockedUsersService.listUsers.mockResolvedValue({
      items: [makeUser()],
      total: 1,
      limit: 20,
      offset: 0,
    });
    mockedUsersService.createUser.mockRejectedValue(
      new ApiError(409, 'USER_ALREADY_EXISTS', 'Duplicate')
    );

    renderView(makeAuthUser());
    await waitFor(() => expect(screen.getByText('Andrés Torres')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Nuevo usuario local/i }));
    fireEvent.change(screen.getByLabelText('Usuario local'), { target: { value: 'atorres' } });
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'atorres@npfactory.dev' },
    });
    fireEvent.change(screen.getByLabelText(/Contraseña temporal/i), {
      target: { value: 'TempPassword!2026' },
    });
    fireEvent.change(screen.getByLabelText('Confirmar contraseña'), {
      target: { value: 'TempPassword!2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));

    expect(
      await screen.findByText(/Ya existe una cuenta local registrada con ese usuario o correo electrónico/i)
    ).toBeInTheDocument();
    expect((screen.getByLabelText('Usuario local') as HTMLInputElement).value).toBe('atorres');
  });

  it('handles edit LAST_SYSTEM_ADMIN_REQUIRED conflict and reset password dialog with CSPRNG generator', async () => {
    const admin = makeUser();
    const other = makeUser({
      id: 'user-2',
      username: 'mfernandez',
      email: 'mfernandez@npfactory.dev',
      full_name: 'María Fernández',
      is_system_admin: false,
    });
    mockedUsersService.listUsers.mockResolvedValue({
      items: [admin, other],
      total: 2,
      limit: 20,
      offset: 0,
    });
    mockedUsersService.updateUser.mockRejectedValueOnce(
      new ApiError(409, 'LAST_SYSTEM_ADMIN_REQUIRED', 'Last admin')
    );
    mockedUsersService.resetUserPassword.mockResolvedValue({
      status: 'password_reset',
      user_id: other.id,
      revoked_sessions_count: 3,
      must_change_password: true,
    });

    renderView(makeAuthUser());
    await waitFor(() => expect(screen.getByText('María Fernández')).toBeInTheDocument());

    // Edit error: LAST_SYSTEM_ADMIN_REQUIRED
    const adminRow = screen.getByText('Andrés Torres').closest('tr')!;
    fireEvent.click(within(adminRow).getByRole('button', { name: 'Editar' }));
    const editDialog = document.querySelector('[data-container="users-edit-dialog"]') as HTMLElement;
    fireEvent.click(within(editDialog).getByLabelText(/Administrador del Sistema/i));
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Guardar cambios' }));
    expect(
      await within(editDialog).findByText(/último Administrador del Sistema activo/i)
    ).toBeInTheDocument();
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Cancelar' }));

    // Reset password dialog with generator and must_change_password checked by default
    const otherRow = screen.getByText('María Fernández').closest('tr')!;
    fireEvent.click(within(otherRow).getByRole('button', { name: 'Clave' }));
    const resetDialog = document.querySelector(
      '[data-container="users-reset-password-dialog"]'
    ) as HTMLElement;

    const resetCheckbox = within(resetDialog).getByLabelText(
      /Requerir cambio en el próximo inicio de sesión/i
    ) as HTMLInputElement;
    expect(resetCheckbox.checked).toBe(true);

    fireEvent.click(within(resetDialog).getByRole('button', { name: /Generar contraseña segura/i }));
    const generatedValue = (
      resetDialog.querySelector('#reset-new-password') as HTMLInputElement
    ).value;
    expect(generatedValue.length).toBeGreaterThanOrEqual(16);

    fireEvent.click(within(resetDialog).getByRole('button', { name: 'Restablecer contraseña' }));

    await waitFor(() => {
      expect(mockedUsersService.resetUserPassword).toHaveBeenCalledWith(other.id, {
        new_password: generatedValue,
        must_change_password: true,
      });
    });

    expect(
      await screen.findByText(/3 sesiones revocadas.*Cambio obligatorio pendiente/i)
    ).toBeInTheDocument();
  });

  it('deactivates with confirmation and reactivates an inactive account', async () => {
    const other = makeUser({
      id: 'user-2',
      username: 'mfernandez',
      email: 'mfernandez@npfactory.dev',
      full_name: 'María Fernández',
      is_system_admin: false,
      is_active: true,
    });
    const inactive = makeUser({
      id: 'user-3',
      username: 'lsilva',
      email: 'lsilva@npfactory.dev',
      full_name: 'Lucía Silva',
      is_system_admin: false,
      is_active: false,
    });

    mockedUsersService.listUsers.mockResolvedValue({
      items: [other, inactive],
      total: 2,
      limit: 20,
      offset: 0,
    });
    mockedUsersService.updateUser
      .mockResolvedValueOnce({ ...other, is_active: false })
      .mockResolvedValueOnce({ ...inactive, is_active: true });

    renderView(makeAuthUser());
    await waitFor(() => expect(screen.getByText('María Fernández')).toBeInTheDocument());

    const activeRow = screen.getByText('María Fernández').closest('tr')!;
    fireEvent.click(within(activeRow).getByRole('button', { name: 'Desactivar' }));
    const confirmDialog = document.querySelector(
      '[data-container="users-status-confirm-dialog"]'
    ) as HTMLElement;
    expect(within(confirmDialog).getByText(/revocará de inmediato todas las sesiones activas/i)).toBeInTheDocument();
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Confirmar desactivación' }));

    await waitFor(() => {
      expect(mockedUsersService.updateUser).toHaveBeenCalledWith(other.id, { is_active: false });
    });
    expect(await screen.findByText(/fue desactivada y sus sesiones activas fueron revocadas/i)).toBeInTheDocument();

    const inactiveRow = screen.getByText('Lucía Silva').closest('tr')!;
    fireEvent.click(within(inactiveRow).getByRole('button', { name: 'Activar' }));

    await waitFor(() => {
      expect(mockedUsersService.updateUser).toHaveBeenCalledWith(inactive.id, { is_active: true });
    });
    expect(await screen.findByText(/fue reactivada correctamente/i)).toBeInTheDocument();
  });

  it('renders empty and retryable error states cleanly', async () => {
    mockedUsersService.listUsers.mockRejectedValue(new Error('network down'));

    renderView(makeAuthUser());

    expect(
      await screen.findByText(/No se pudo cargar el listado de usuarios locales/i, {}, { timeout: 3000 })
    ).toBeInTheDocument();

    mockedUsersService.listUsers.mockResolvedValue({ items: [], total: 0, limit: 20, offset: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText(/No se encontraron cuentas locales/i)).toBeInTheDocument();
  });
});
