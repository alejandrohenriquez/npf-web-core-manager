import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Loader2, LogIn, ShieldCheck } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { ApiError } from '../../services/apiClient';
import { resolveSafeRedirectTarget, useAuth } from './AuthContext';

function mapLoginError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'INVALID_CREDENTIALS' || error.status === 401) {
      return 'Credenciales inválidas. Verifica tu usuario, correo electrónico y contraseña.';
    }
    if (error.code === 'USER_INACTIVE' || error.status === 403) {
      return 'Tu cuenta está inactiva y requiere activación por un administrador de CORE MANAGER.';
    }
    if (error.code === 'VALIDATION_ERROR' || error.status === 422) {
      return 'Datos de acceso inválidos. Verifica el formato de usuario y contraseña.';
    }
    return error.message;
  }

  return 'No se pudo conectar con el servidor de CORE MANAGER. Verifica la conectividad con el backend.';
}

export const LoginView: React.FC = () => {
  const { login, sessionNotice, clearSessionNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHint, setShowForgotHint] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const activeBanner = errorMessage || sessionNotice;
  const isErrorBanner = Boolean(errorMessage);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedIdentifier = identifier.trim();
    if (!cleanedIdentifier || !password) {
      setErrorMessage('Ingresa tu usuario o correo electrónico y tu contraseña.');
      return;
    }

    setErrorMessage(null);
    clearSessionNotice();
    setIsSubmitting(true);

    try {
      const stored = await login({
        identifier: cleanedIdentifier,
        password,
        remember_me: rememberMe,
      });
      const state = location.state as { from?: unknown } | null;
      const target = resolveSafeRedirectTarget(state?.from);
      if (stored.user.must_change_password === true) {
        navigate('/change-password', { state: { from: target }, replace: true });
      } else {
        navigate(target, { replace: true });
      }
    } catch (err) {
      setErrorMessage(mapLoginError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div data-container="login-view" className="w-full max-w-md flex flex-col gap-6">
      <section
        data-container="login-card"
        className="bg-white border border-slate-200 rounded-xl p-8 shadow-sm flex flex-col gap-6"
      >
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Iniciar sesión</h1>
          <p className="text-sm text-slate-500">
            Accede con tus credenciales locales de CORE MANAGER para gestionar proyectos y flujos OpenSpec.
          </p>
        </div>

        {activeBanner && (
          <div
            data-container="login-error-banner"
            role="alert"
            className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm ${
              isErrorBanner
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            <AlertCircle
              className={`w-4 h-4 shrink-0 mt-0.5 ${isErrorBanner ? 'text-red-600' : 'text-amber-600'}`}
              aria-hidden="true"
            />
            <span>{activeBanner}</span>
          </div>
        )}

        <form data-container="login-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="login-identifier" className="text-xs font-semibold text-slate-700">
              Usuario o correo electrónico
            </label>
            <Input
              id="login-identifier"
              name="identifier"
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="usuario o correo@dominio"
              autoComplete="username"
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="text-xs font-semibold text-slate-700">
                Contraseña
              </label>
              <button
                type="button"
                onClick={() => setShowForgotHint((prev) => !prev)}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700 hover:underline"
              >
                ¿Olvidaste tu contraseña?
              </button>
            </div>
            <div className="relative flex items-center">
              <Input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                autoComplete="current-password"
                required
                disabled={isSubmitting}
                className="pr-24"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-pressed={showPassword}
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

          <label className="flex items-center gap-2.5 pt-1 cursor-pointer self-start">
            <input
              id="login-remember-me"
              name="remember_me"
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              disabled={isSubmitting}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span className="text-sm text-slate-600">Recordar sesión</span>
          </label>

          {showForgotHint && (
            <p
              data-container="login-forgot-hint"
              className="rounded-lg bg-indigo-50 border border-indigo-200 px-3.5 py-2.5 text-sm text-indigo-900"
            >
              Solicita el restablecimiento de contraseña local al administrador de la instancia CORE MANAGER.
            </p>
          )}

          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting}
            aria-busy={isSubmitting}
            className="mt-2 w-full gap-2 py-2.5"
          >
            {isSubmitting ? (
              <Loader2
                className="w-4 h-4 animate-spin"
                data-testid="login-loading-indicator"
                aria-hidden="true"
              />
            ) : (
              <LogIn className="w-4 h-4" aria-hidden="true" />
            )}
            <span>Entrar al Dashboard</span>
          </Button>
        </form>
      </section>

      <div
        data-container="login-security-footer"
        className="bg-slate-100/80 border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-3"
      >
        <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
        <p className="text-xs text-slate-600 leading-relaxed">
          Sesión emitida localmente por el servidor. Sin redirecciones ni proveedores OAuth externos.
        </p>
      </div>
    </div>
  );
};
