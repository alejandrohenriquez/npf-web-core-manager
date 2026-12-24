import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Loader2, Save } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/dialog';
import { Input } from '../../components/ui/input';
import { useUpdateLocalUserMutation } from '../../hooks/useAdminUsersQuery';
import { ApiError } from '../../services/apiClient';
import { UserResponse } from '../../types';

const PRESET_TIMEZONES = [
  { value: 'America/Santiago', label: 'America/Santiago' },
  { value: 'America/Bogota', label: 'America/Bogota' },
  { value: 'Europe/Madrid', label: 'Europe/Madrid' },
  { value: 'UTC', label: 'UTC' },
];

interface EditUserDialogProps {
  user: UserResponse | null;
  onClose: () => void;
  onUpdated: (updated: UserResponse) => void;
}

function mapEditUserError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'LAST_SYSTEM_ADMIN_REQUIRED') {
      return 'No se puede revocar el privilegio del último Administrador del Sistema activo.';
    }
    if (error.code === 'USER_ALREADY_EXISTS' || error.status === 409) {
      return 'Ya existe otra cuenta registrada con ese correo electrónico.';
    }
    if (error.code === 'VALIDATION_ERROR' || error.status === 422) {
      return 'Los datos ingresados no son válidos. Verifica correo electrónico, rol y zona horaria.';
    }
    if (error.code === 'FORBIDDEN' || error.status === 403) {
      return 'No tienes privilegios de Administrador del Sistema para editar esta cuenta.';
    }
    return error.message;
  }
  return 'No se pudo actualizar la cuenta local. Verifica la conectividad con el servidor.';
}

export const EditUserDialog: React.FC<EditUserDialogProps> = ({ user, onClose, onUpdated }) => {
  const updateMutation = useUpdateLocalUserMutation();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [primaryRole, setPrimaryRole] = useState('');
  const [timezone, setTimezone] = useState('UTC');
  const [isSystemAdmin, setIsSystemAdmin] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name);
      setEmail(user.email);
      setPrimaryRole(user.primary_role);
      setTimezone(user.timezone || 'UTC');
      setIsSystemAdmin(user.is_system_admin);
      setErrorMessage(null);
    }
  }, [user]);

  const timezoneOptions = useMemo(() => {
    const known = new Set(PRESET_TIMEZONES.map((opt) => opt.value));
    const options = [...PRESET_TIMEZONES];
    if (user?.timezone && !known.has(user.timezone)) {
      options.unshift({ value: user.timezone, label: `${user.timezone} (Actual)` });
      known.add(user.timezone);
    }
    if (timezone && !known.has(timezone)) {
      options.unshift({ value: timezone, label: `${timezone} (Actual)` });
    }
    return options;
  }, [user?.timezone, timezone]);

  if (!user) return null;

  const handleClose = () => {
    setErrorMessage(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    try {
      const updated = await updateMutation.mutateAsync({
        userId: user.id,
        payload: {
          full_name: fullName.trim(),
          email: email.trim(),
          primary_role: primaryRole.trim(),
          timezone: timezone.trim() || 'UTC',
          is_system_admin: isSystemAdmin,
        },
      });
      onUpdated(updated);
    } catch (err) {
      setErrorMessage(mapEditUserError(err));
    }
  };

  return (
    <Dialog
      open={Boolean(user)}
      onClose={handleClose}
      title={`Editar usuario · ${user.username}`}
      containerName="users-edit-dialog"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="edit-user-full-name" className="block text-xs font-semibold text-slate-700">
            Nombre completo
          </label>
          <Input
            id="edit-user-full-name"
            name="full_name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            disabled={updateMutation.isPending}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="edit-user-email" className="block text-xs font-semibold text-slate-700">
            Correo electrónico
          </label>
          <Input
            id="edit-user-email"
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            disabled={updateMutation.isPending}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="edit-user-primary-role" className="block text-xs font-semibold text-slate-700">
              Rol principal
            </label>
            <Input
              id="edit-user-primary-role"
              name="primary_role"
              type="text"
              value={primaryRole}
              onChange={(e) => setPrimaryRole(e.target.value)}
              required
              disabled={updateMutation.isPending}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="edit-user-timezone" className="block text-xs font-semibold text-slate-700">
              Zona horaria
            </label>
            <select
              id="edit-user-timezone"
              name="timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              disabled={updateMutation.isPending}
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

        <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 cursor-pointer hover:bg-slate-50">
          <input
            id="edit-user-is-admin"
            name="is_system_admin"
            type="checkbox"
            checked={isSystemAdmin}
            onChange={(e) => setIsSystemAdmin(e.target.checked)}
            disabled={updateMutation.isPending}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <div className="space-y-0.5">
            <span className="block text-sm font-medium text-slate-900">Administrador del Sistema</span>
            <span className="block text-xs text-slate-500">
              Permite gestionar cuentas locales, roles globales y configuración de proyectos.
            </span>
          </div>
        </label>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <Button type="button" variant="outline" size="sm" onClick={handleClose} disabled={updateMutation.isPending}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={updateMutation.isPending} className="gap-1.5">
            {updateMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Guardar cambios</span>
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
