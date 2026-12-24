import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  Info,
  Loader2,
  LockKeyhole,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import {
  USER_PROFILE_QUERY_KEY,
  USER_SESSIONS_QUERY_KEY,
  useChangePasswordMutation,
} from '../../hooks/useUserProfileQuery';
import { ApiError } from '../../services/apiClient';
import { resolveSafeRedirectTarget, useAuth } from './AuthContext';

function mapForcePasswordError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'INVALID_CREDENTIALS' || error.status === 401) {
      return 'La contraseña temporal o actual es incorrecta. Verifica e intenta nuevamente.';
    }
    if (error.code === 'VALIDATION_ERROR' || error.status === 422) {
      return 'La nueva contraseña debe tener al menos 12 caracteres y ser distinta de la contraseña temporal o actual.';
    }
    return error.message;
  }
  return 'No se pudo actualizar la contraseña. Verifica la conectividad con el servidor.';
}

export const ForcePasswordChangeView: React.FC = () => {
  const { updateUser } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const changePasswordMutation = useChangePasswordMutation();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const hasMinLength = newPassword.length >= 12;
  const isSameAsCurrent = currentPassword.length > 0 && newPassword.length > 0 && newPassword === currentPassword;
  const differsFromCurrent = newPassword.length > 0 && !isSameAsCurrent;
  const passwordsMatch = newPassword.length > 0 && confirmPassword === newPassword;
  const canSubmit =
    currentPassword.length > 0 &&
    hasMinLength &&
    differsFromCurrent &&
    passwordsMatch &&
    !changePasswordMutation.isPending;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword || !confirmPassword) {
      setErrorMessage('Completa todos los campos para actualizar tu contraseña.');
      return;
    }
    if (newPassword === currentPassword) {
      setErrorMessage('La nueva contraseña debe ser distinta de la contraseña temporal o actual.');
      return;
    }
    if (!hasMinLength) {
      setErrorMessage('La nueva contraseña debe tener al menos 12 caracteres.');
      return;
    }
    if (!passwordsMatch) {
      setErrorMessage('La confirmación no coincide con la nueva contraseña.');
      return;
    }

    setErrorMessage(null);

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

      updateUser({ must_change_password: false });
      queryClient.invalidateQueries({ queryKey: USER_PROFILE_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: USER_SESSIONS_QUERY_KEY });

      const state = location.state as { from?: unknown } | null;
      const target = resolveSafeRedirectTarget(state?.from);
      navigate(target, { replace: true });
    } catch (err) {
      setErrorMessage(mapForcePasswordError(err));
    }
  };

  return (
    <div data-container="force-password-change-view" className="w-full max-w-md flex flex-col gap-6">
      <section
        data-container="force-password-change-card"
        className="bg-white border border-slate-200 rounded-xl p-8 shadow-sm flex flex-col gap-5"
      >
        <div className="flex flex-col gap-2">
          <div className="w-10 h-10 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center">
            <LockKeyhole className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Actualiza tu contraseña</h1>
          <p className="text-sm text-slate-500">
            Por seguridad, debes definir una nueva contraseña antes de acceder al Dashboard y a los proyectos de NP Factory.
          </p>
        </div>

        <div
          data-container="force-password-change-banner"
          className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900"
        >
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
          <span>
            Tu cuenta tiene un cambio de contraseña obligatorio pendiente. El acceso permanecerá restringido hasta completarlo.
          </span>
        </div>

        {errorMessage && (
          <div
            data-container="force-password-change-error-banner"
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form
          data-container="force-password-change-form"
          onSubmit={handleSubmit}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor="fpc-current-password" className="text-xs font-semibold text-slate-700">
              Contraseña temporal o actual
            </label>
            <div className="relative flex items-center">
              <Input
                id="fpc-current-password"
                name="current_password"
                type={showCurrentPassword ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                required
                disabled={changePasswordMutation.isPending}
                className="pr-24"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPassword((prev) => !prev)}
                aria-pressed={showCurrentPassword}
                aria-label={
                  showCurrentPassword
                    ? 'Ocultar contraseña temporal o actual'
                    : 'Mostrar contraseña temporal o actual'
                }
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

          <div className="flex flex-col gap-1.5">
            <label htmlFor="fpc-new-password" className="text-xs font-semibold text-slate-700">
              Nueva contraseña
            </label>
            <div className="relative flex items-center">
              <Input
                id="fpc-new-password"
                name="new_password"
                type={showNewPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                required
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

          <div className="flex flex-col gap-1.5">
            <label htmlFor="fpc-confirm-password" className="text-xs font-semibold text-slate-700">
              Confirmar nueva contraseña
            </label>
            <div className="relative flex items-center">
              <Input
                id="fpc-confirm-password"
                name="confirm_password"
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                required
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

          <ul className="space-y-1 text-xs" aria-live="polite">
            <li
              className={`flex items-center gap-1.5 ${
                hasMinLength ? 'text-emerald-700 font-medium' : 'text-slate-500'
              }`}
            >
              <Check
                className={`w-3.5 h-3.5 ${hasMinLength ? 'text-emerald-600' : 'text-slate-300'}`}
                aria-hidden="true"
              />
              <span>Al menos 12 caracteres</span>
            </li>
            <li
              className={`flex items-center gap-1.5 ${
                isSameAsCurrent
                  ? 'text-red-700 font-medium'
                  : differsFromCurrent && currentPassword.length > 0
                    ? 'text-emerald-700 font-medium'
                    : 'text-slate-500'
              }`}
            >
              <Check
                className={`w-3.5 h-3.5 ${
                  differsFromCurrent && currentPassword.length > 0 ? 'text-emerald-600' : 'text-slate-300'
                }`}
                aria-hidden="true"
              />
              <span>
                {isSameAsCurrent
                  ? 'La nueva contraseña debe ser distinta de la contraseña temporal o actual'
                  : 'Distinta de la contraseña temporal o actual'}
              </span>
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

          <Button
            type="submit"
            variant="primary"
            disabled={!canSubmit}
            aria-busy={changePasswordMutation.isPending}
            className="mt-2 w-full gap-2 py-2.5"
          >
            {changePasswordMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            )}
            <span>Guardar nueva contraseña</span>
          </Button>
        </form>
      </section>

      <div
        data-container="force-password-change-footer"
        className="bg-slate-100/80 border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-3"
      >
        <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
        <p className="text-xs text-slate-600 leading-relaxed">
          Tu contraseña no se guarda en el navegador. Al actualizarla se revocarán tus demás sesiones activas.
        </p>
      </div>
    </div>
  );
};
