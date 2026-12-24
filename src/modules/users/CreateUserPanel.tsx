import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  X,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { useCreateLocalUserMutation } from '../../hooks/useAdminUsersQuery';
import { ApiError } from '../../services/apiClient';
import { UserResponse } from '../../types';
import { generateTemporaryPassword } from './passwordGenerator';

const PRESET_TIMEZONES = [
  { value: 'America/Santiago', label: 'America/Santiago' },
  { value: 'America/Bogota', label: 'America/Bogota' },
  { value: 'Europe/Madrid', label: 'Europe/Madrid' },
  { value: 'UTC', label: 'UTC' },
];

interface CreateUserPanelProps {
  open: boolean;
  onClose: () => void;
  onCreated: (created: UserResponse) => void;
}

function mapCreateUserError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'USER_ALREADY_EXISTS' || error.status === 409) {
      return 'Ya existe una cuenta local registrada con ese usuario o correo electrónico.';
    }
    if (error.code === 'VALIDATION_ERROR' || error.status === 422) {
      return 'Revisa los datos ingresados. La contraseña debe tener al menos 12 caracteres y el correo debe ser válido.';
    }
    if (error.code === 'FORBIDDEN' || error.status === 403) {
      return 'No tienes privilegios de Administrador del Sistema para crear cuentas.';
    }
    return error.message;
  }
  return 'No se pudo crear la cuenta local. Verifica la conectividad con el servidor.';
}

export const CreateUserPanel: React.FC<CreateUserPanelProps> = ({ open, onClose, onCreated }) => {
  const createMutation = useCreateLocalUserMutation();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [primaryRole, setPrimaryRole] = useState('DEVELOPER');
  const [timezone, setTimezone] = useState('America/Santiago');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSystemAdmin, setIsSystemAdmin] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [copied, setCopied] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!open) return null;

  const hasMinLength = password.length >= 12;
  const passwordsMatch = password.length > 0 && confirmPassword === password;
  const canSubmit =
    username.trim().length > 0 &&
    email.trim().length > 0 &&
    hasMinLength &&
    passwordsMatch &&
    !createMutation.isPending;

  const clearSecrets = () => {
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setCopied(false);
  };

  const resetAll = () => {
    setUsername('');
    setEmail('');
    setFullName('');
    setPrimaryRole('DEVELOPER');
    setTimezone('America/Santiago');
    setIsSystemAdmin(false);
    setMustChangePassword(true);
    setErrorMessage(null);
    clearSecrets();
  };

  const handleClose = () => {
    clearSecrets();
    setErrorMessage(null);
    onClose();
  };

  const handleGeneratePassword = () => {
    const generated = generateTemporaryPassword(16);
    setPassword(generated);
    setConfirmPassword(generated);
    setCopied(false);
    setErrorMessage(null);
  };

  const handleCopyPassword = async () => {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
    } catch {
      setErrorMessage('No se pudo copiar al portapapeles en este entorno.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setErrorMessage(null);

    try {
      const created = await createMutation.mutateAsync({
        username: username.trim(),
        email: email.trim(),
        full_name: fullName.trim(),
        primary_role: primaryRole.trim() || 'DEVELOPER',
        timezone: timezone.trim() || 'UTC',
        password,
        is_active: true,
        is_system_admin: isSystemAdmin,
        must_change_password: mustChangePassword,
      });
      resetAll();
      onCreated(created);
    } catch (err) {
      setErrorMessage(mapCreateUserError(err));
    }
  };

  return (
    <section
      data-container="users-create-panel"
      className="bg-white border border-indigo-200 rounded-xl p-6 shadow-sm space-y-4"
    >
      <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Crear cuenta local</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Define credenciales iniciales seguras (mínimo 12 caracteres). Por defecto se exigirá cambio de contraseña en el primer ingreso.
          </p>
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Cerrar formulario"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form
        data-container="users-create-form"
        onSubmit={handleSubmit}
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
      >
        <div className="space-y-1.5">
          <label htmlFor="create-user-username" className="block text-xs font-semibold text-slate-700">
            Usuario local
          </label>
          <Input
            id="create-user-username"
            name="username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="snavarro"
            required
            disabled={createMutation.isPending}
            className="font-mono"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="create-user-email" className="block text-xs font-semibold text-slate-700">
            Correo electrónico
          </label>
          <Input
            id="create-user-email"
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="snavarro@npfactory.dev"
            required
            disabled={createMutation.isPending}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="create-user-full-name" className="block text-xs font-semibold text-slate-700">
            Nombre completo
          </label>
          <Input
            id="create-user-full-name"
            name="full_name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Sofía Navarro"
            disabled={createMutation.isPending}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="create-user-primary-role" className="block text-xs font-semibold text-slate-700">
            Rol principal
          </label>
          <Input
            id="create-user-primary-role"
            name="primary_role"
            type="text"
            value={primaryRole}
            onChange={(e) => setPrimaryRole(e.target.value)}
            placeholder="Arquitecto Técnico"
            disabled={createMutation.isPending}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="create-user-timezone" className="block text-xs font-semibold text-slate-700">
            Zona horaria
          </label>
          <select
            id="create-user-timezone"
            name="timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            disabled={createMutation.isPending}
            className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {PRESET_TIMEZONES.map((tz) => (
              <option key={tz.value} value={tz.value}>
                {tz.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleGeneratePassword}
            disabled={createMutation.isPending}
            className="h-9 flex-1 gap-1.5"
          >
            <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Generar contraseña segura</span>
          </Button>
          {password && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopyPassword()}
              aria-label="Copiar contraseña temporal"
              className="h-9 gap-1 px-2.5"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copied ? 'Copiada' : 'Copiar'}</span>
            </Button>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="create-user-password" className="block text-xs font-semibold text-slate-700">
            Contraseña temporal (mín. 12)
          </label>
          <div className="relative flex items-center">
            <Input
              id="create-user-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setCopied(false);
              }}
              autoComplete="new-password"
              required
              disabled={createMutation.isPending}
              className="pr-24"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-pressed={showPassword}
              aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              className="absolute right-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            >
              {showPassword ? (
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{showPassword ? 'Ocultar' : 'Mostrar'}</span>
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="create-user-confirm-password" className="block text-xs font-semibold text-slate-700">
            Confirmar contraseña
          </label>
          <Input
            id="create-user-confirm-password"
            name="confirm_password"
            type={showPassword ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            required
            disabled={createMutation.isPending}
          />
        </div>

        <div className="flex flex-col justify-center gap-2 pt-1">
          <label className="flex items-start gap-2 cursor-pointer text-xs text-slate-700">
            <input
              id="create-user-must-change"
              name="must_change_password"
              type="checkbox"
              checked={mustChangePassword}
              onChange={(e) => setMustChangePassword(e.target.checked)}
              disabled={createMutation.isPending}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Requerir cambio de contraseña en el próximo ingreso</span>
          </label>
          <label className="flex items-start gap-2 cursor-pointer text-xs text-slate-700">
            <input
              id="create-user-is-admin"
              name="is_system_admin"
              type="checkbox"
              checked={isSystemAdmin}
              onChange={(e) => setIsSystemAdmin(e.target.checked)}
              disabled={createMutation.isPending}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Administrador del Sistema</span>
          </label>
        </div>

        <div className="md:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-4 text-xs" aria-live="polite">
            <span className={hasMinLength ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
              {hasMinLength ? '✓ Mínimo 12 caracteres' : '• Mínimo 12 caracteres'}
            </span>
            <span
              className={
                passwordsMatch
                  ? 'text-emerald-700 font-medium'
                  : confirmPassword.length > 0
                    ? 'text-amber-700 font-medium'
                    : 'text-slate-500'
              }
            >
              {passwordsMatch
                ? '✓ Las contraseñas coinciden'
                : confirmPassword.length > 0
                  ? '• Las contraseñas no coinciden'
                  : '• Confirma la contraseña'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleClose} disabled={createMutation.isPending}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={!canSubmit} className="gap-1.5">
              {createMutation.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Crear cuenta</span>
            </Button>
          </div>
        </div>
      </form>
    </section>
  );
};
