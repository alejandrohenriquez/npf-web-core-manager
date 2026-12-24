import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/dialog';
import { Input } from '../../components/ui/input';
import { useResetUserPasswordMutation } from '../../hooks/useAdminUsersQuery';
import { ApiError } from '../../services/apiClient';
import { AdminResetPasswordResponse, UserResponse } from '../../types';
import { generateTemporaryPassword } from './passwordGenerator';

interface ResetPasswordDialogProps {
  user: UserResponse | null;
  onClose: () => void;
  onResetComplete: (target: UserResponse, response: AdminResetPasswordResponse) => void;
}

function mapResetPasswordError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 404) {
      return 'La cuenta seleccionada no fue encontrada en el servidor.';
    }
    if (error.code === 'VALIDATION_ERROR' || error.status === 422) {
      return 'La nueva contraseña debe tener al menos 12 caracteres.';
    }
    if (error.code === 'FORBIDDEN' || error.status === 403) {
      return 'No tienes privilegios de Administrador del Sistema para restablecer contraseñas.';
    }
    return error.message;
  }
  return 'No se pudo restablecer la contraseña. Verifica la conectividad con el servidor.';
}

export const ResetPasswordDialog: React.FC<ResetPasswordDialogProps> = ({
  user,
  onClose,
  onResetComplete,
}) => {
  const resetMutation = useResetUserPasswordMutation();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [copied, setCopied] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const clearState = () => {
    setNewPassword('');
    setConfirmPassword('');
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setMustChangePassword(true);
    setCopied(false);
    setErrorMessage(null);
  };

  useEffect(() => {
    if (user) {
      clearState();
    }
  }, [user]);

  if (!user) return null;

  const hasMinLength = newPassword.length >= 12;
  const passwordsMatch = newPassword.length > 0 && confirmPassword === newPassword;
  const canSubmit = hasMinLength && passwordsMatch && !resetMutation.isPending;

  const handleClose = () => {
    clearState();
    onClose();
  };

  const handleGenerate = () => {
    const generated = generateTemporaryPassword(16);
    setNewPassword(generated);
    setConfirmPassword(generated);
    setCopied(false);
    setErrorMessage(null);
  };

  const handleCopy = async () => {
    if (!newPassword) return;
    try {
      await navigator.clipboard.writeText(newPassword);
      setCopied(true);
    } catch {
      setErrorMessage('No se pudo copiar la contraseña al portapapeles.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setErrorMessage(null);

    try {
      const response = await resetMutation.mutateAsync({
        userId: user.id,
        payload: {
          new_password: newPassword,
          must_change_password: mustChangePassword,
        },
      });
      clearState();
      onResetComplete(user, response);
    } catch (err) {
      setErrorMessage(mapResetPasswordError(err));
    }
  };

  return (
    <Dialog
      open={Boolean(user)}
      onClose={handleClose}
      title={`Restablecer contraseña · ${user.username}`}
      containerName="users-reset-password-dialog"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs text-slate-600">
          Establece una nueva contraseña local para <strong>{user.full_name || user.username}</strong>.
          Al confirmar se revocarán todas sus sesiones activas.
        </p>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleGenerate}
            disabled={resetMutation.isPending}
            className="gap-1.5"
          >
            <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Generar contraseña segura</span>
          </Button>
          {newPassword && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopy()}
              className="gap-1.5"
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
          <label htmlFor="reset-new-password" className="block text-xs font-semibold text-slate-700">
            Nueva contraseña (mín. 12 caracteres)
          </label>
          <div className="relative flex items-center">
            <Input
              id="reset-new-password"
              name="new_password"
              type={showNewPassword ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setCopied(false);
              }}
              autoComplete="new-password"
              required
              disabled={resetMutation.isPending}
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
          <label htmlFor="reset-confirm-password" className="block text-xs font-semibold text-slate-700">
            Confirmar nueva contraseña
          </label>
          <div className="relative flex items-center">
            <Input
              id="reset-confirm-password"
              name="confirm_password"
              type={showConfirmPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              required
              disabled={resetMutation.isPending}
              className="pr-24"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-pressed={showConfirmPassword}
              aria-label={showConfirmPassword ? 'Ocultar confirmación' : 'Mostrar confirmación'}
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

        <ul className="space-y-1 text-xs" aria-live="polite">
          <li className={hasMinLength ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
            {hasMinLength ? '✓ Al menos 12 caracteres' : '• Al menos 12 caracteres'}
          </li>
          <li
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
                : '• Confirma la nueva contraseña'}
          </li>
        </ul>

        <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 cursor-pointer hover:bg-slate-50">
          <input
            id="reset-must-change-password"
            name="must_change_password"
            type="checkbox"
            checked={mustChangePassword}
            onChange={(e) => setMustChangePassword(e.target.checked)}
            disabled={resetMutation.isPending}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <div className="space-y-0.5">
            <span className="block text-sm font-medium text-slate-900">
              Requerir cambio en el próximo inicio de sesión
            </span>
            <span className="block text-xs text-slate-500">
              Obliga al usuario a definir una contraseña propia al ingresar.
            </span>
          </div>
        </label>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <Button type="button" variant="outline" size="sm" onClick={handleClose} disabled={resetMutation.isPending}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={!canSubmit} className="gap-1.5">
            {resetMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Restablecer contraseña</span>
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
