import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FolderKanban,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  Save,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import {
  useChangePasswordMutation,
  useRevokeUserSessionMutation,
  useUpdateUserProfileMutation,
  useUserProfileQuery,
  useUserSessionsQuery,
} from '../../hooks/useUserProfileQuery';
import { useAuth } from '../auth/AuthContext';
import { ApiError } from '../../services/apiClient';
import { AuthUserSummary, ProjectRole, UserProfileResponse } from '../../types';

const PRESET_TIMEZONES = [
  { value: 'America/Santiago', label: 'America/Santiago (Chile)' },
  { value: 'America/Bogota', label: 'America/Bogota (Colombia)' },
  { value: 'Europe/Madrid', label: 'Europe/Madrid (España)' },
  { value: 'UTC', label: 'UTC (Tiempo Universal Coordinado)' },
];

const PROJECT_ROLE_LABELS: Record<ProjectRole, string> = {
  OWNER: 'Owner',
  ARCHITECT: 'Arquitecto',
  DEVELOPER: 'Desarrollador',
  VIEWER: 'Lector',
};

const PROJECT_ROLE_VARIANTS: Record<ProjectRole, 'default' | 'secondary' | 'outline' | 'success'> = {
  OWNER: 'default',
  ARCHITECT: 'success',
  DEVELOPER: 'secondary',
  VIEWER: 'outline',
};

function toAuthUserSummary(profile: UserProfileResponse): AuthUserSummary {
  const summary: AuthUserSummary = {
    id: profile.id,
    username: profile.username,
    email: profile.email,
    full_name: profile.full_name,
    primary_role: profile.primary_role,
    timezone: profile.timezone,
    is_active: profile.is_active,
    is_system_admin: profile.is_system_admin,
    notify_blocking_questions: profile.notify_blocking_questions,
    confirm_on_design_approval: profile.confirm_on_design_approval,
  };
  if (typeof profile.must_change_password === 'boolean') {
    summary.must_change_password = profile.must_change_password;
  }
  return summary;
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

function formatSessionTimestamp(isoValue: string, timeZone: string): string {
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) {
    return isoValue;
  }

  try {
    return new Intl.DateTimeFormat('es', {
      timeZone: timeZone || 'UTC',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('es', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  }
}

function mapProfileError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'USER_ALREADY_EXISTS' || error.status === 409) {
      return 'Ya existe otra cuenta registrada con ese correo electrónico.';
    }
    if (error.code === 'VALIDATION_ERROR' || error.status === 422) {
      return 'Datos de perfil inválidos. Verifica el formato del correo electrónico, rol y zona horaria.';
    }
    return error.message;
  }
  return 'No se pudieron guardar los cambios del perfil. Verifica la conectividad con el servidor.';
}

function mapPasswordError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'INVALID_CREDENTIALS' || error.status === 401) {
      return 'La contraseña actual es incorrecta. Verifica e intenta nuevamente.';
    }
    if (error.code === 'VALIDATION_ERROR' || error.status === 422) {
      return 'La nueva contraseña no cumple la política mínima de 12 caracteres.';
    }
    return error.message;
  }
  return 'No se pudo actualizar la contraseña. Verifica la conectividad con el servidor.';
}

interface InlineFeedback {
  kind: 'success' | 'error' | 'warning';
  message: string;
}

const FeedbackBanner: React.FC<{ feedback: InlineFeedback; containerName?: string }> = ({
  feedback,
  containerName,
}) => {
  const styles = {
    success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    error: 'border-red-200 bg-red-50 text-red-800',
    warning: 'border-amber-200 bg-amber-50 text-amber-800',
  }[feedback.kind];

  const Icon = feedback.kind === 'success' ? CheckCircle2 : AlertCircle;
  const iconColor = {
    success: 'text-emerald-600',
    error: 'text-red-600',
    warning: 'text-amber-600',
  }[feedback.kind];

  return (
    <div
      data-container={containerName}
      role={feedback.kind === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm ${styles}`}
    >
      <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} aria-hidden="true" />
      <span>{feedback.message}</span>
    </div>
  );
};

export const ProfileView: React.FC = () => {
  const { user, updateUser, logout, isLoading: isAuthLoading } = useAuth();
  const profileQuery = useUserProfileQuery();
  const sessionsQuery = useUserSessionsQuery();
  const updateProfileMutation = useUpdateUserProfileMutation();
  const changePasswordMutation = useChangePasswordMutation();
  const revokeSessionMutation = useRevokeUserSessionMutation();

  const profile = profileQuery.data;
  const sessions = sessionsQuery.data ?? [];

  // Account & notification preferences state (Form A)
  const hasInitializedFormRef = useRef(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [primaryRole, setPrimaryRole] = useState('');
  const [timezone, setTimezone] = useState('UTC');
  const [notifyBlockingQuestions, setNotifyBlockingQuestions] = useState(true);
  const [confirmOnDesignApproval, setConfirmOnDesignApproval] = useState(true);
  const [profileFeedback, setProfileFeedback] = useState<InlineFeedback | null>(null);

  // Password change state (Form B — completely independent)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<InlineFeedback | null>(null);

  // Sessions revocation feedback state
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [sessionsFeedback, setSessionsFeedback] = useState<InlineFeedback | null>(null);

  useEffect(() => {
    if (profile && !hasInitializedFormRef.current) {
      setFullName(profile.full_name);
      setEmail(profile.email);
      setPrimaryRole(profile.primary_role);
      setTimezone(profile.timezone);
      setNotifyBlockingQuestions(profile.notify_blocking_questions);
      setConfirmOnDesignApproval(profile.confirm_on_design_approval);
      hasInitializedFormRef.current = true;
    }
  }, [profile]);

  useEffect(() => {
    if (
      user &&
      profile &&
      typeof profile.must_change_password === 'boolean' &&
      Boolean(user.must_change_password) !== profile.must_change_password
    ) {
      updateUser({ must_change_password: profile.must_change_password });
    }
  }, [profile, updateUser, user]);

  const timezoneOptions = useMemo(() => {
    const known = new Set(PRESET_TIMEZONES.map((opt) => opt.value));
    const options = [...PRESET_TIMEZONES];
    if (profile?.timezone && !known.has(profile.timezone)) {
      options.unshift({
        value: profile.timezone,
        label: `${profile.timezone} (Actual)`,
      });
      known.add(profile.timezone);
    }
    if (timezone && !known.has(timezone)) {
      options.unshift({
        value: timezone,
        label: `${timezone} (Actual)`,
      });
    }
    return options;
  }, [profile?.timezone, timezone]);

  const hasMinPasswordLength = newPassword.length >= 12;
  const passwordsMatch = newPassword.length > 0 && confirmPassword === newPassword;
  const canSubmitPassword =
    currentPassword.length > 0 &&
    hasMinPasswordLength &&
    passwordsMatch &&
    !changePasswordMutation.isPending;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileFeedback(null);

    try {
      const updated = await updateProfileMutation.mutateAsync({
        full_name: fullName.trim(),
        email: email.trim(),
        primary_role: primaryRole.trim(),
        timezone: timezone.trim(),
        notify_blocking_questions: notifyBlockingQuestions,
        confirm_on_design_approval: confirmOnDesignApproval,
      });

      setFullName(updated.full_name);
      setEmail(updated.email);
      setPrimaryRole(updated.primary_role);
      setTimezone(updated.timezone);
      setNotifyBlockingQuestions(updated.notify_blocking_questions);
      setConfirmOnDesignApproval(updated.confirm_on_design_approval);
      updateUser(toAuthUserSummary(updated));

      setProfileFeedback({
        kind: 'success',
        message: 'Perfil y preferencias actualizados correctamente.',
      });
    } catch (err) {
      setProfileFeedback({
        kind: 'error',
        message: mapProfileError(err),
      });
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmitPassword) return;
    setPasswordFeedback(null);

    try {
      await changePasswordMutation.mutateAsync({
        current_password: currentPassword,
        new_password: newPassword,
      });

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setPasswordFeedback({
        kind: 'success',
        message: 'Contraseña actualizada. Se cerraron las demás sesiones activas.',
      });
    } catch (err) {
      setPasswordFeedback({
        kind: 'error',
        message: mapPasswordError(err),
      });
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setSessionsFeedback(null);
    setRevokingSessionId(sessionId);

    try {
      await revokeSessionMutation.mutateAsync(sessionId);
      setSessionsFeedback({
        kind: 'success',
        message: 'Sesión revocada correctamente.',
      });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.code === 'SESSION_NOT_FOUND')) {
        setSessionsFeedback({
          kind: 'warning',
          message: 'La sesión seleccionada ya no estaba activa. Se actualizó la lista.',
        });
      } else {
        setSessionsFeedback({
          kind: 'error',
          message:
            err instanceof ApiError
              ? err.message
              : 'No se pudo revocar la sesión. Intenta nuevamente.',
        });
      }
    } finally {
      setRevokingSessionId(null);
    }
  };

  if (profileQuery.isLoading) {
    return (
      <div data-container="profile-view" className="p-12 text-center text-slate-500 flex items-center justify-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        <span>Cargando perfil de usuario...</span>
      </div>
    );
  }

  if (profileQuery.isError || !profile) {
    return (
      <div data-container="profile-view" className="max-w-2xl mx-auto space-y-4">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-700"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Volver al Dashboard de Proyectos</span>
        </Link>
        <FeedbackBanner
          feedback={{
            kind: 'error',
            message:
              profileQuery.error instanceof ApiError
                ? profileQuery.error.message
                : 'No se pudo cargar la información de tu perfil.',
          }}
        />
        <Button type="button" variant="outline" size="sm" onClick={() => void profileQuery.refetch()}>
          Reintentar
        </Button>
      </div>
    );
  }

  const displayName = profile.full_name || profile.username;
  const initials = getInitials(profile.full_name, profile.username);
  const effectiveTimeZone = profile.timezone || 'UTC';

  return (
    <div data-container="profile-view" className="max-w-5xl mx-auto space-y-6">
      {/* Profile Header */}
      <div data-container="profile-header" className="space-y-4">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-700 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Volver al Dashboard de Proyectos</span>
        </Link>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-full bg-indigo-600 text-white font-bold text-lg flex items-center justify-center shadow-sm shrink-0">
              {initials}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{displayName}</h1>
                {profile.is_system_admin && (
                  <Badge variant="default" className="gap-1">
                    <Shield className="w-3 h-3" aria-hidden="true" />
                    <span>Administrador del Sistema</span>
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
                <span className="font-medium text-slate-700">{profile.primary_role}</span>
                <span aria-hidden="true">·</span>
                <span>{profile.email}</span>
              </div>
            </div>
          </div>
          {profile.is_system_admin && (
            <Link
              to="/admin/users"
              data-container="profile-admin-users-link"
              className="inline-flex items-center gap-2 rounded-md border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100 hover:border-indigo-300 transition-colors"
            >
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>Administrar usuarios</span>
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left column: Account + Notifications + Security/Password */}
        <div className="lg:col-span-2 space-y-6">
          {/* Form A: Account details + Notification preferences */}
          <form data-container="profile-account-form" onSubmit={handleSaveProfile} className="space-y-6">
            <Card data-container="profile-account-card">
              <CardHeader>
                <CardTitle>Datos de la Cuenta</CardTitle>
                <CardDescription>
                  Actualiza tu información personal, rol principal y zona horaria en CORE MANAGER.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {profileFeedback && <FeedbackBanner feedback={profileFeedback} />}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="profile-username" className="block text-xs font-semibold text-slate-700">
                      Usuario
                    </label>
                    <Input
                      id="profile-username"
                      name="username"
                      type="text"
                      value={profile.username}
                      readOnly
                      className="bg-slate-100 text-slate-600 cursor-not-allowed font-mono"
                    />
                    <p className="text-[11px] text-slate-400">
                      El nombre de usuario es fijo y no puede modificarse.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="profile-full-name" className="block text-xs font-semibold text-slate-700">
                      Nombre completo
                    </label>
                    <Input
                      id="profile-full-name"
                      name="full_name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      disabled={updateProfileMutation.isPending}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="profile-email" className="block text-xs font-semibold text-slate-700">
                      Correo electrónico
                    </label>
                    <Input
                      id="profile-email"
                      name="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      disabled={updateProfileMutation.isPending}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="profile-primary-role" className="block text-xs font-semibold text-slate-700">
                      Rol principal
                    </label>
                    <Input
                      id="profile-primary-role"
                      name="primary_role"
                      type="text"
                      value={primaryRole}
                      onChange={(e) => setPrimaryRole(e.target.value)}
                      required
                      disabled={updateProfileMutation.isPending}
                    />
                  </div>

                  <div className="space-y-1.5 md:col-span-2">
                    <label htmlFor="profile-timezone" className="block text-xs font-semibold text-slate-700">
                      Zona horaria
                    </label>
                    <select
                      id="profile-timezone"
                      name="timezone"
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      disabled={updateProfileMutation.isPending}
                      className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {timezoneOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card data-container="profile-notifications-card">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                  <CardTitle>Preferencias de Notificación</CardTitle>
                </div>
                <CardDescription>
                  Configura qué alertas y confirmaciones deseas recibir durante el flujo OpenSpec.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <label
                  htmlFor="profile-notify-blocking"
                  className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <input
                    id="profile-notify-blocking"
                    name="notify_blocking_questions"
                    type="checkbox"
                    checked={notifyBlockingQuestions}
                    onChange={(e) => setNotifyBlockingQuestions(e.target.checked)}
                    disabled={updateProfileMutation.isPending}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div className="space-y-0.5">
                    <span className="block text-sm font-medium text-slate-900">
                      Notificar preguntas bloqueantes
                    </span>
                    <span className="block text-xs text-slate-500">
                      Muestra alertas cuando existan preguntas abiertas que detienen el avance de una historia.
                    </span>
                  </div>
                </label>

                <label
                  htmlFor="profile-confirm-approval"
                  className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <input
                    id="profile-confirm-approval"
                    name="confirm_on_design_approval"
                    type="checkbox"
                    checked={confirmOnDesignApproval}
                    onChange={(e) => setConfirmOnDesignApproval(e.target.checked)}
                    disabled={updateProfileMutation.isPending}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div className="space-y-0.5">
                    <span className="block text-sm font-medium text-slate-900">
                      Solicitar confirmación al aprobar diseños
                    </span>
                    <span className="block text-xs text-slate-500">
                      Pide confirmación explícita antes de registrar la aprobación de `proposal.md` o `design.md`.
                    </span>
                  </div>
                </label>

                <div className="flex justify-end pt-2 border-t border-slate-100">
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={updateProfileMutation.isPending}
                    aria-busy={updateProfileMutation.isPending}
                    className="gap-2"
                  >
                    {updateProfileMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Save className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>Guardar cambios</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>

          {/* Form B: Local Authentication & Independent Password Change */}
          <Card data-container="profile-security-card">
            <CardHeader>
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                <CardTitle>Autenticación Local & Seguridad</CardTitle>
              </div>
              <CardDescription>
                Gestiona tu credencial local de acceso. Al actualizar la contraseña se revocarán tus demás sesiones activas.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-semibold text-slate-900 font-mono">
                    {`${profile.username} · Sesión local`}
                  </span>
                </div>
                <span className="text-xs text-slate-500">
                  Usuario y contraseña local · Sin proveedores OAuth externos
                </span>
              </div>

              <form data-container="profile-password-form" onSubmit={handleChangePassword} className="space-y-4">
                {passwordFeedback && <FeedbackBanner feedback={passwordFeedback} />}

                <div className="space-y-1.5">
                  <label htmlFor="profile-current-password" className="block text-xs font-semibold text-slate-700">
                    Contraseña actual
                  </label>
                  <div className="relative flex items-center">
                    <Input
                      id="profile-current-password"
                      name="current_password"
                      type={showCurrentPassword ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      autoComplete="current-password"
                      disabled={changePasswordMutation.isPending}
                      className="pr-24"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPassword((prev) => !prev)}
                      aria-pressed={showCurrentPassword}
                      aria-label={showCurrentPassword ? 'Ocultar contraseña actual' : 'Mostrar contraseña actual'}
                      className="absolute right-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                    >
                      {showCurrentPassword ? (
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{showCurrentPassword ? 'Ocultar' : 'Mostrar'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="profile-new-password" className="block text-xs font-semibold text-slate-700">
                      Nueva contraseña
                    </label>
                    <div className="relative flex items-center">
                      <Input
                        id="profile-new-password"
                        name="new_password"
                        type={showNewPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        autoComplete="new-password"
                        disabled={changePasswordMutation.isPending}
                        className="pr-24"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-pressed={showNewPassword}
                        aria-label={showNewPassword ? 'Ocultar nueva contraseña' : 'Mostrar nueva contraseña'}
                        className="absolute right-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                      >
                        {showNewPassword ? (
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{showNewPassword ? 'Ocultar' : 'Mostrar'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="profile-confirm-password" className="block text-xs font-semibold text-slate-700">
                      Confirmar nueva contraseña
                    </label>
                    <div className="relative flex items-center">
                      <Input
                        id="profile-confirm-password"
                        name="confirm_password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                        disabled={changePasswordMutation.isPending}
                        className="pr-24"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-pressed={showConfirmPassword}
                        aria-label={
                          showConfirmPassword
                            ? 'Ocultar confirmación de contraseña'
                            : 'Mostrar confirmación de contraseña'
                        }
                        className="absolute right-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{showConfirmPassword ? 'Ocultar' : 'Mostrar'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                <ul className="space-y-1 text-xs" aria-live="polite">
                  <li
                    className={`flex items-center gap-1.5 ${
                      hasMinPasswordLength ? 'text-emerald-700 font-medium' : 'text-slate-500'
                    }`}
                  >
                    <Check
                      className={`w-3.5 h-3.5 ${hasMinPasswordLength ? 'text-emerald-600' : 'text-slate-300'}`}
                      aria-hidden="true"
                    />
                    <span>Al menos 12 caracteres</span>
                  </li>
                  <li
                    className={`flex items-center gap-1.5 ${
                      passwordsMatch
                        ? 'text-emerald-700 font-medium'
                        : confirmPassword.length > 0
                          ? 'text-amber-700 font-medium'
                          : 'text-slate-500'
                    }`}
                  >
                    <Check
                      className={`w-3.5 h-3.5 ${passwordsMatch ? 'text-emerald-600' : 'text-slate-300'}`}
                      aria-hidden="true"
                    />
                    <span>
                      {confirmPassword.length > 0 && !passwordsMatch
                        ? 'Las contraseñas no coinciden'
                        : 'Las contraseñas coinciden'}
                    </span>
                  </li>
                </ul>

                <div className="flex justify-end pt-2 border-t border-slate-100">
                  <Button
                    type="submit"
                    variant="secondary"
                    disabled={!canSubmitPassword}
                    aria-busy={changePasswordMutation.isPending}
                    className="gap-2 border border-slate-300"
                  >
                    {changePasswordMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <KeyRound className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>Actualizar contraseña</span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Right column: Assigned Projects + Active Sessions + Logout */}
        <div className="space-y-6">
          <Card data-container="profile-projects-card">
            <CardHeader>
              <div className="flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                <CardTitle>Proyectos Asignados</CardTitle>
              </div>
              <CardDescription>
                Membresías y rol activo en cada proyecto de NP Factory.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {profile.project_memberships.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-sm text-slate-500">
                  Aún no tienes proyectos asignados en CORE MANAGER.
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {profile.project_memberships.map((membership) => (
                    <li
                      key={membership.project_id}
                      className="rounded-lg border border-slate-200 p-3 flex flex-col gap-2 hover:border-indigo-200 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">
                              {membership.project_key}
                            </span>
                            <span className="text-[11px] font-medium text-slate-400">
                              {membership.project_status}
                            </span>
                          </div>
                          <div className="text-sm font-semibold text-slate-900 truncate mt-1">
                            {membership.project_name}
                          </div>
                        </div>
                        <Badge variant={PROJECT_ROLE_VARIANTS[membership.role] ?? 'outline'}>
                          {PROJECT_ROLE_LABELS[membership.role] ?? membership.role}
                        </Badge>
                      </div>
                      <Link
                        to={`/projects/${membership.project_key}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 hover:underline self-start"
                      >
                        <span>Abrir cockpit</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card data-container="profile-sessions-card">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Laptop className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                <CardTitle>Sesiones Activas</CardTitle>
              </div>
              <CardDescription>
                Revisa tus sesiones locales abiertas y revoca dispositivos que ya no reconozcas.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {sessionsFeedback && <FeedbackBanner feedback={sessionsFeedback} />}

              {sessionsQuery.isLoading ? (
                <div className="text-sm text-slate-500 flex items-center gap-2 py-2">
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Cargando sesiones activas...</span>
                </div>
              ) : sessionsQuery.isError ? (
                <div className="space-y-2">
                  <FeedbackBanner
                    feedback={{
                      kind: 'error',
                      message: 'No se pudieron cargar las sesiones activas.',
                    }}
                  />
                  <Button type="button" variant="outline" size="sm" onClick={() => void sessionsQuery.refetch()}>
                    Reintentar
                  </Button>
                </div>
              ) : sessions.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-sm text-slate-500">
                  No se encontraron sesiones activas.
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {sessions.map((session) => {
                    const isRevoking = revokingSessionId === session.id;
                    return (
                      <li
                        key={session.id}
                        className="rounded-lg border border-slate-200 p-3 space-y-2 bg-white"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          {session.is_current && <Badge variant="success">Sesión actual</Badge>}
                          <Badge variant={session.remember_me ? 'secondary' : 'outline'}>
                            {session.remember_me ? 'Recordada' : 'Temporal'}
                          </Badge>
                        </div>
                        <div className="text-xs text-slate-500 space-y-0.5">
                          <div>
                            <span className="font-medium text-slate-700">Creada: </span>
                            <span>{formatSessionTimestamp(session.created_at, effectiveTimeZone)}</span>
                          </div>
                          <div>
                            <span className="font-medium text-slate-700">Expira: </span>
                            <span>{formatSessionTimestamp(session.refresh_expires_at, effectiveTimeZone)}</span>
                          </div>
                        </div>
                        {!session.is_current && (
                          <div className="pt-1 flex justify-end">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => void handleRevokeSession(session.id)}
                              disabled={isRevoking}
                              className="gap-1.5 text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                            >
                              {isRevoking ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>Revocar</span>
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card data-container="profile-logout-card">
            <CardHeader>
              <CardTitle>Sesión Actual</CardTitle>
              <CardDescription>
                Cierra tu sesión local en este navegador y elimina los tokens almacenados.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                type="button"
                variant="danger"
                onClick={() => void logout()}
                disabled={isAuthLoading}
                className="w-full gap-2"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Cerrar sesión</span>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
