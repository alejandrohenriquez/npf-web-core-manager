import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { HelpCircle, LayoutDashboard, LogOut, User } from 'lucide-react';
import { APP_VERSION } from '../../version';
import { getBackendDisplayHost } from '../../services/apiClient';
import { useAuth } from '../../modules/auth/AuthContext';
import { Button } from '../ui/button';

interface HeaderProps {
  minimal?: boolean;
}

export const Header: React.FC<HeaderProps> = ({ minimal = false }) => {
  const location = useLocation();
  const { user, isAuthenticated, isLoading, logout } = useAuth();

  const navItems = [
    { label: 'Dashboard', path: '/', icon: LayoutDashboard },
    { label: 'Bandeja de Preguntas', path: '/questions', icon: HelpCircle },
  ];
  const isProfileActive = location.pathname === '/profile';

  const brandContent = (
    <>
      <img
        src="/favicon.png"
        alt="NP Factory"
        className="h-9 w-9 rounded-lg object-contain bg-white border border-slate-200 p-0.5 shadow-sm"
      />
      <div className="flex flex-col">
        <span className="font-bold text-slate-900 leading-tight">NP Factory</span>
        <span className="text-[10px] text-slate-400 font-mono tracking-wide">CORE MANAGER v{APP_VERSION}</span>
      </div>
    </>
  );

  return (
    <header data-container="app-header" className="sticky top-0 z-40 w-full border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="flex h-16 items-center justify-between px-6">
        <div className="flex items-center space-x-6">
          {minimal ? (
            <div data-container="app-brand" className="flex items-center space-x-2.5">
              {brandContent}
            </div>
          ) : (
            <Link to="/" data-container="app-brand" className="flex items-center space-x-2.5">
              {brandContent}
            </Link>
          )}

          {!minimal && (
            <nav data-container="app-nav" className="flex items-center space-x-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={`flex items-center space-x-2 rounded-md px-3 py-2 text-sm font-medium transition ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          )}
        </div>

        <div data-container="app-backend-status" className="flex items-center space-x-3">
          <div className="flex items-center space-x-2 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-mono border border-slate-200">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>{getBackendDisplayHost()}</span>
          </div>

          {!minimal && isAuthenticated && user && (
            <div
              data-container="app-user-session"
              className="flex items-center space-x-2 pl-3 border-l border-slate-200"
            >
              <Link
                to="/profile"
                data-container="app-profile-link"
                aria-current={isProfileActive ? 'page' : undefined}
                className={`flex items-center space-x-2 px-2.5 py-1 rounded-full border text-xs font-medium transition ${
                  isProfileActive
                    ? 'bg-indigo-100 text-indigo-950 border-indigo-300 ring-2 ring-indigo-200'
                    : 'bg-indigo-50 text-indigo-900 border-indigo-200/80 hover:bg-indigo-100 hover:border-indigo-300'
                }`}
              >
                <User className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                <span className="max-w-[180px] truncate" title={user.email}>
                  {user.full_name || user.username}
                </span>
              </Link>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-container="app-logout-button"
                onClick={() => void logout()}
                disabled={isLoading}
                className="flex items-center space-x-1.5 text-xs"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cerrar sesión</span>
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
