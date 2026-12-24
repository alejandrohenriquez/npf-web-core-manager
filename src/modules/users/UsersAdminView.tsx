import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Pencil,
  RefreshCw,
  Search,
  Shield,
  ShieldOff,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import {
  useAdminActiveUsersCountQuery,
  useAdminUsersQuery,
  useUpdateLocalUserMutation,
} from '../../hooks/useAdminUsersQuery';
import { ApiError } from '../../services/apiClient';
import { AdminResetPasswordResponse, UserResponse } from '../../types';
import { useAuth } from '../auth/AuthContext';
import { CreateUserPanel } from './CreateUserPanel';
import { DeactivateUserDialog } from './DeactivateUserDialog';
import { EditUserDialog } from './EditUserDialog';
import { ResetPasswordDialog } from './ResetPasswordDialog';

const PAGE_LIMIT = 20;

interface FeedbackState {
  kind: 'success' | 'error';
  message: string;
}

function getInitials(fullName: string, username: string): string {
  const source = (fullName || username).trim();
  if (!source) return 'U';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function mapReactivateError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'CANNOT_DEACTIVATE_SELF') {
      return 'No puedes desactivar tu propia cuenta.';
    }
    if (error.code === 'LAST_SYSTEM_ADMIN_REQUIRED') {
      return 'Debe permanecer al menos un Administrador del Sistema activo.';
    }
    if (error.code === 'FORBIDDEN' || error.status === 403) {
      return 'Acceso denegado. Tus privilegios administrativos ya no están activos.';
    }
    return error.message;
  }
  return 'No se pudo actualizar el estado de la cuenta.';
}

export const UsersAdminView: React.FC = () => {
  const { user: currentUser } = useAuth();
  const isSystemAdmin = Boolean(currentUser?.is_system_admin);

  const [searchInput, setSearchInput] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'true' | 'false'>('all');
  const [offset, setOffset] = useState(0);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserResponse | null>(null);
  const [resetTarget, setResetTarget] = useState<UserResponse | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<UserResponse | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const isActiveParam = statusFilter === 'all' ? undefined : statusFilter === 'true';

  const usersQuery = useAdminUsersQuery(
    {
      limit: PAGE_LIMIT,
      offset,
      q: searchInput.trim() || undefined,
      is_active: isActiveParam,
    },
    isSystemAdmin
  );
  const activeCountQuery = useAdminActiveUsersCountQuery(isSystemAdmin);
  const reactivateMutation = useUpdateLocalUserMutation();

  if (!isSystemAdmin) {
    return (
      <div data-container="users-admin-view" className="max-w-3xl mx-auto space-y-6">
        <section
          data-container="users-admin-forbidden"
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <ShieldOff className="w-6 h-6 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h1 className="text-lg font-bold text-red-900">Acceso restringido</h1>
              <p className="text-sm text-red-800">
                La gestión de Usuarios Locales y Roles requiere privilegios de Administrador del Sistema.
                No se ejecutaron consultas administrativas.
              </p>
            </div>
          </div>
          <Link to="/">
            <Button variant="outline" size="sm" className="bg-white border-red-200 text-red-900 hover:bg-red-100">
              Volver al Dashboard
            </Button>
          </Link>
        </section>
      </div>
    );
  }

  const pageData = usersQuery.data;
  const users = pageData?.items ?? [];
  const total = pageData?.total ?? 0;
  const effectiveLimit = pageData?.limit ?? PAGE_LIMIT;
  const isServerForbidden =
    usersQuery.error instanceof ApiError && usersQuery.error.status === 403;

  const rangeStart = total === 0 ? 0 : offset + 1;
  const rangeEnd = Math.min(offset + users.length, total);
  const hasPrev = offset > 0;
  const hasNext = offset + effectiveLimit < total;

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    setOffset(0);
  };

  const handleStatusFilterChange = (value: 'all' | 'true' | 'false') => {
    setStatusFilter(value);
    setOffset(0);
  };

  const handleRefresh = () => {
    setFeedback(null);
    void usersQuery.refetch();
    void activeCountQuery.refetch();
  };

  const handleReactivate = async (target: UserResponse) => {
    setFeedback(null);
    try {
      await reactivateMutation.mutateAsync({
        userId: target.id,
        payload: { is_active: true },
      });
      setFeedback({
        kind: 'success',
        message: `La cuenta "${target.username}" fue reactivada correctamente.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: mapReactivateError(err),
      });
    }
  };

  const handleResetComplete = (target: UserResponse, response: AdminResetPasswordResponse) => {
    setResetTarget(null);
    const sessionsLabel =
      response.revoked_sessions_count === 1
        ? '1 sesión revocada'
        : `${response.revoked_sessions_count} sesiones revocadas`;
    const flagLabel = response.must_change_password
      ? 'Cambio obligatorio pendiente en el próximo ingreso.'
      : 'No se exigirá cambio en el próximo ingreso.';
    setFeedback({
      kind: 'success',
      message: `Contraseña restablecida para "${target.username}" (${sessionsLabel}). ${flagLabel}`,
    });
  };

  return (
    <div data-container="users-admin-view" className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <section
        data-container="users-admin-header"
        className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200"
      >
        <div className="flex items-center gap-3.5">
          <Link
            to="/profile"
            aria-label="Volver al Perfil"
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 shadow-sm transition"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Usuarios Locales y Roles</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Administración de cuentas locales de CORE MANAGER, privilegios globales y restablecimiento de contraseñas.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={usersQuery.isFetching}
            className="gap-1.5"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${usersQuery.isFetching ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Recargar</span>
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              setFeedback(null);
              setIsCreateOpen((prev) => !prev);
            }}
            className="gap-1.5"
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            <span>Nuevo usuario local</span>
          </Button>
        </div>
      </section>

      {/* Feedback Banner */}
      {feedback && (
        <div
          data-container="users-admin-feedback"
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm ${
            feedback.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {feedback.kind === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {isServerForbidden && (
        <section
          data-container="users-admin-forbidden"
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-5 flex items-start gap-3"
        >
          <ShieldOff className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-red-900">Acceso denegado por el servidor</h2>
            <p className="text-xs text-red-800 mt-0.5">
              Tu cuenta no dispone de privilegios de Administrador del Sistema vigentes para consultar usuarios.
            </p>
          </div>
        </section>
      )}

      {/* Real KPI Strip */}
      <section data-container="users-admin-kpis" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Cuentas locales</span>
            <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
              {usersQuery.isLoading ? '—' : total}
            </div>
          </div>
          <span className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center">
            <Users className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Cuentas activas</span>
            <div className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
              {activeCountQuery.isLoading ? '—' : (activeCountQuery.data ?? 0)}
            </div>
          </div>
          <span className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <UserCheck className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Autenticación</span>
            <div className="text-base font-semibold text-slate-900 mt-1">Local · CORE MANAGER</div>
          </div>
          <span className="w-10 h-10 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>
      </section>

      {/* Collapsible Create User Panel */}
      <CreateUserPanel
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={(created) => {
          setIsCreateOpen(false);
          setFeedback({
            kind: 'success',
            message: created.must_change_password
              ? `Cuenta local "${created.username}" creada. Se exigirá cambio de contraseña en el primer ingreso.`
              : `Cuenta local "${created.username}" creada correctamente.`,
          });
        }}
      />

      {/* Users Table Card */}
      <section
        data-container="users-table-card"
        className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden"
      >
        <div
          data-container="users-filter-bar"
          className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            <div className="relative w-full sm:w-72">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={searchInput}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Buscar por usuario, correo o nombre..."
                aria-label="Buscar usuarios locales"
                className="pl-9 bg-white"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => handleStatusFilterChange(e.target.value as 'all' | 'true' | 'false')}
              aria-label="Filtrar por estado"
              className="h-9 rounded-md border border-slate-300 bg-white px-3 py-1 text-sm text-slate-700 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <option value="all">Todos</option>
              <option value="true">Activos</option>
              <option value="false">Inactivos</option>
            </select>
          </div>

          <span className="text-xs text-slate-500">
            Membresías por proyecto en solo lectura
          </span>
        </div>

        {usersQuery.isLoading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>Cargando usuarios locales...</span>
          </div>
        ) : usersQuery.isError && !isServerForbidden ? (
          <div className="p-8 space-y-3 text-center">
            <div className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
              <span>No se pudo cargar el listado de usuarios locales.</span>
            </div>
            <div>
              <Button type="button" variant="outline" size="sm" onClick={handleRefresh}>
                Reintentar
              </Button>
            </div>
          </div>
        ) : users.length === 0 ? (
          <div className="p-12 text-center space-y-1">
            <p className="text-sm font-medium text-slate-700">No se encontraron cuentas locales</p>
            <p className="text-xs text-slate-500">
              Ajusta el texto de búsqueda o el filtro de estado para ver otros usuarios.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table data-container="users-table" className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Usuario</th>
                  <th className="px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Rol / Privilegio</th>
                  <th className="px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Proyectos</th>
                  <th className="px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Estado</th>
                  <th className="px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {users.map((rowUser) => {
                  const isSelf = rowUser.id === currentUser?.id;
                  const initials = getInitials(rowUser.full_name, rowUser.username);
                  return (
                    <tr key={rowUser.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <span className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center justify-center text-xs font-semibold shrink-0">
                            {initials}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 truncate">
                              {rowUser.full_name || rowUser.username}
                            </div>
                            <div className="text-xs font-mono text-slate-500 truncate">
                              {rowUser.username} · {rowUser.email}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm text-slate-700">{rowUser.primary_role}</span>
                          {rowUser.is_system_admin && (
                            <Badge variant="default" className="gap-1">
                              <Shield className="w-3 h-3" aria-hidden="true" />
                              <span>Admin</span>
                            </Badge>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        {rowUser.project_memberships.length === 0 ? (
                          <span className="text-xs text-slate-400">Sin proyectos</span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {rowUser.project_memberships.map((m) => (
                              <span
                                key={`${rowUser.id}-${m.project_id}`}
                                className="inline-flex items-center rounded bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-mono text-slate-700"
                              >
                                {m.project_key} · {m.role}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={rowUser.is_active ? 'success' : 'secondary'}>
                            {rowUser.is_active ? 'Activa' : 'Inactiva'}
                          </Badge>
                          {rowUser.must_change_password === true && (
                            <Badge variant="warning">Cambio pendiente</Badge>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setEditingUser(rowUser)}
                            className="gap-1"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                            <span>Editar</span>
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setResetTarget(rowUser)}
                            className="gap-1"
                          >
                            <KeyRound className="w-3 h-3" aria-hidden="true" />
                            <span>Clave</span>
                          </Button>
                          {rowUser.is_active ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isSelf}
                              title={isSelf ? 'No puedes desactivar tu propia cuenta' : undefined}
                              onClick={() => setDeactivateTarget(rowUser)}
                              className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                            >
                              Desactivar
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={reactivateMutation.isPending}
                              onClick={() => void handleReactivate(rowUser)}
                              className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                            >
                              Activar
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!usersQuery.isLoading && !usersQuery.isError && total > effectiveLimit && (
          <div
            data-container="users-pagination"
            className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/50 flex items-center justify-between text-xs text-slate-600"
          >
            <span>
              Mostrando {rangeStart}–{rangeEnd} de {total} cuentas
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!hasPrev}
                onClick={() => setOffset(Math.max(0, offset - effectiveLimit))}
              >
                Anterior
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!hasNext}
                onClick={() => setOffset(offset + effectiveLimit)}
              >
                Siguiente
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* Modals */}
      <EditUserDialog
        user={editingUser}
        onClose={() => setEditingUser(null)}
        onUpdated={(updated) => {
          setEditingUser(null);
          setFeedback({
            kind: 'success',
            message: `Cuenta "${updated.username}" actualizada correctamente.`,
          });
        }}
      />

      <ResetPasswordDialog
        user={resetTarget}
        onClose={() => setResetTarget(null)}
        onResetComplete={handleResetComplete}
      />

      <DeactivateUserDialog
        user={deactivateTarget}
        onClose={() => setDeactivateTarget(null)}
        onDeactivated={(updated) => {
          setDeactivateTarget(null);
          setFeedback({
            kind: 'success',
            message: `La cuenta "${updated.username}" fue desactivada y sus sesiones activas fueron revocadas.`,
          });
        }}
      />
    </div>
  );
};
