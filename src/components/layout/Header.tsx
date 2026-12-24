import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useMatch } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  FolderKanban,
  GitBranch,
  HelpCircle,
  Kanban,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  User,
  Users,
  X,
} from 'lucide-react';
import { APP_VERSION } from '../../version';
import { getBackendDisplayHost } from '../../services/apiClient';
import { projectsService } from '../../services/projectsService';
import { useProjectUnreadNotificationsCountQuery } from '../../hooks/useNotificationsQuery';
import { useAuth } from '../../modules/auth/AuthContext';
import { Button } from '../ui/button';

interface HeaderProps {
  minimal?: boolean;
  forcePasswordChange?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  minimal = false,
  forcePasswordChange = false,
}) => {
  const location = useLocation();
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const projectExactMatch = useMatch('/projects/:projectKey');
  const projectSubMatch = useMatch('/projects/:projectKey/*');

  const rawProjectKey = projectExactMatch?.params.projectKey || projectSubMatch?.params.projectKey;
  const activeProjectKey =
    rawProjectKey && rawProjectKey.toLowerCase() !== 'new' ? rawProjectKey : undefined;
  const encodedProjectKey = activeProjectKey ? encodeURIComponent(activeProjectKey) : null;

  const hideNavigation = minimal || forcePasswordChange;
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement | null>(null);

  const unreadCountQuery = useProjectUnreadNotificationsCountQuery(
    !hideNavigation && isAuthenticated && !user?.must_change_password
      ? activeProjectKey
      : undefined,
  );
  const unreadCount = unreadCountQuery.data ?? 0;
  const unreadBadgeText = unreadCount > 99 ? '99+' : String(unreadCount);

  const projectsListQuery = useQuery({
    queryKey: ['projects', 'page', { limit: 200 }],
    queryFn: () => projectsService.getProjectsPage({ limit: 200 }),
    enabled: Boolean(activeProjectKey) && !hideNavigation && isSwitcherOpen,
    staleTime: 30_000,
  });

  useEffect(() => {
    setIsSwitcherOpen(false);
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!isSwitcherOpen && !isMobileMenuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSwitcherOpen(false);
        setIsMobileMenuOpen(false);
      }
    };

    const handleMouseDown = (event: MouseEvent) => {
      if (
        isSwitcherOpen &&
        switcherRef.current &&
        !switcherRef.current.contains(event.target as Node)
      ) {
        setIsSwitcherOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [isSwitcherOpen, isMobileMenuOpen]);

  const navItems = [
    { label: 'Dashboard', path: '/', icon: LayoutDashboard },
    { label: 'Bandeja de Preguntas', path: '/questions', icon: HelpCircle },
  ];

  const projectBasePath = encodedProjectKey ? `/projects/${encodedProjectKey}` : null;
  const projectNavItems = projectBasePath
    ? [
        { label: 'Cockpit', path: projectBasePath, icon: FolderKanban, exact: true },
        { label: 'Kanban', path: `${projectBasePath}/kanban`, icon: Kanban, exact: false },
        { label: 'Changes', path: `${projectBasePath}/changes`, icon: Layers, exact: false },
        {
          label: 'Repositorios',
          path: `${projectBasePath}/repositories`,
          icon: GitBranch,
          exact: false,
        },
        {
          label: 'Constitución',
          path: `${projectBasePath}/constitution`,
          icon: BookOpen,
          exact: false,
        },
        {
          label: 'Configuración',
          path: `${projectBasePath}/settings`,
          icon: Settings,
          exact: false,
        },
      ]
    : [];

  const isPathMatch = (targetPath: string, exact = false) =>
    exact
      ? location.pathname === targetPath || location.pathname === `${targetPath}/`
      : location.pathname === targetPath || location.pathname.startsWith(`${targetPath}/`);

  const isProfileActive = location.pathname === '/profile';
  const isAdminUsersActive = location.pathname === '/admin/users';
  const notificationsPath = projectBasePath ? `${projectBasePath}/notifications` : null;
  const isNotificationsActive = Boolean(notificationsPath && isPathMatch(notificationsPath));
  const isSystemAdmin = Boolean(user?.is_system_admin);
  const notificationsAriaLabel =
    unreadCount > 0 ? `Notificaciones (${unreadCount} sin leer)` : 'Notificaciones';

  const brandContent = (
    <>
      <img
        src="/favicon.png"
        alt="NP Factory"
        className="h-9 w-9 rounded-lg object-contain bg-white border border-slate-200 p-0.5 shadow-sm shrink-0"
      />
      <div className="flex flex-col min-w-0">
        <span className="font-bold text-slate-900 leading-tight whitespace-nowrap">NP Factory</span>
        <span className="hidden sm:block text-[10px] text-slate-400 font-mono tracking-wide whitespace-nowrap">
          CORE MANAGER v{APP_VERSION}
        </span>
      </div>
    </>
  );

  return (
    <header
      data-container="app-header"
      className="sticky top-0 z-40 w-full border-b border-slate-200 bg-white/95 backdrop-blur"
    >
      <div className="flex h-16 items-center justify-between gap-2 px-4 sm:px-6">
        <div className="flex items-center gap-3 xl:gap-5 min-w-0">
          {hideNavigation ? (
            <div data-container="app-brand" className="flex items-center space-x-2.5 shrink-0">
              {brandContent}
            </div>
          ) : (
            <Link to="/" data-container="app-brand" className="flex items-center space-x-2.5 shrink-0">
              {brandContent}
            </Link>
          )}

          {!hideNavigation && (
            <nav
              data-container="app-nav"
              aria-label="Navegación principal"
              className="hidden md:flex items-center gap-1 min-w-0"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex items-center gap-1.5 rounded-md px-2 xl:px-2.5 py-1.5 text-xs xl:text-sm font-medium whitespace-nowrap transition ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              {isSystemAdmin && (
                <Link
                  to="/admin/users"
                  data-container="app-admin-users-link"
                  aria-current={isAdminUsersActive ? 'page' : undefined}
                  className={`flex items-center gap-1.5 rounded-md px-2 xl:px-2.5 py-1.5 text-xs xl:text-sm font-medium whitespace-nowrap transition ${
                    isAdminUsersActive
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Usuarios</span>
                </Link>
              )}

              {activeProjectKey && (
                <>
                  <span className="mx-1 h-5 w-px bg-slate-200 shrink-0" aria-hidden="true" />

                  <div ref={switcherRef} className="relative shrink-0">
                    <button
                      type="button"
                      data-container="app-project-switcher"
                      aria-haspopup="menu"
                      aria-expanded={isSwitcherOpen}
                      aria-label={`Cambiar proyecto (actual: ${activeProjectKey})`}
                      onClick={() => setIsSwitcherOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-xs font-mono font-bold text-indigo-800 hover:bg-indigo-100 transition whitespace-nowrap"
                    >
                      <span className="max-w-[96px] truncate">{activeProjectKey}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-indigo-600 transition-transform ${
                          isSwitcherOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    {isSwitcherOpen && (
                      <div
                        data-container="app-project-switcher-menu"
                        role="menu"
                        aria-label="Selector rápido de proyectos"
                        className="absolute left-0 top-full mt-2 w-64 rounded-xl border border-slate-200 bg-white shadow-lg py-1.5 z-50"
                      >
                        <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Proyectos
                        </div>

                        <div className="max-h-64 overflow-y-auto">
                          {projectsListQuery.isLoading ? (
                            <div className="px-3 py-2 text-xs text-slate-500">
                              Cargando proyectos...
                            </div>
                          ) : projectsListQuery.isError ? (
                            <div className="px-3 py-2 text-xs text-red-700">
                              No se pudo cargar la lista de proyectos.
                            </div>
                          ) : (projectsListQuery.data?.items || []).length === 0 ? (
                            <div className="px-3 py-2 text-xs text-slate-500">
                              No hay proyectos disponibles.
                            </div>
                          ) : (
                            (projectsListQuery.data?.items || []).map((proj) => {
                              const isCurrent = proj.key === activeProjectKey;
                              return (
                                <Link
                                  key={proj.id || proj.key}
                                  to={`/projects/${encodeURIComponent(proj.key)}`}
                                  role="menuitem"
                                  onClick={() => setIsSwitcherOpen(false)}
                                  className={`flex items-center justify-between gap-2 px-3 py-2 text-xs transition ${
                                    isCurrent
                                      ? 'bg-indigo-50 text-indigo-800 font-semibold'
                                      : 'text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="font-mono font-bold text-[11px]">
                                      {proj.key}
                                    </div>
                                    <div className="truncate text-[11px] text-slate-500 font-normal">
                                      {proj.name}
                                    </div>
                                  </div>
                                  {isCurrent && (
                                    <Check
                                      className="w-3.5 h-3.5 text-indigo-600 shrink-0"
                                      aria-hidden="true"
                                    />
                                  )}
                                </Link>
                              );
                            })
                          )}
                        </div>

                        <div className="my-1 border-t border-slate-100" />
                        <Link
                          to="/"
                          role="menuitem"
                          onClick={() => setIsSwitcherOpen(false)}
                          className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-50 transition"
                        >
                          <LayoutDashboard className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Ver todos los proyectos</span>
                        </Link>
                      </div>
                    )}
                  </div>

                  <div
                    data-container="app-project-nav"
                    className="flex items-center gap-0.5 min-w-0"
                  >
                    {projectNavItems.map((item) => {
                      const isActive = isPathMatch(item.path, item.exact);
                      return (
                        <Link
                          key={item.path}
                          to={item.path}
                          aria-current={isActive ? 'page' : undefined}
                          className={`rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                            isActive
                              ? 'bg-indigo-50 text-indigo-700 font-semibold'
                              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          {item.label}
                        </Link>
                      );
                    })}
                  </div>
                </>
              )}
            </nav>
          )}
        </div>

        <div data-container="app-backend-status" className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="hidden 2xl:flex items-center space-x-2 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-mono border border-slate-200 whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>{getBackendDisplayHost()}</span>
          </div>

          {!hideNavigation && notificationsPath && (
            <Link
              to={notificationsPath}
              data-container="app-notifications-link"
              aria-label={notificationsAriaLabel}
              aria-current={isNotificationsActive ? 'page' : undefined}
              className={`relative p-2 rounded-lg border transition shrink-0 ${
                isNotificationsActive
                  ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span
                  data-container="app-notifications-badge"
                  aria-hidden="true"
                  className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold leading-none flex items-center justify-center shadow-sm tabular-nums"
                >
                  {unreadBadgeText}
                </span>
              )}
            </Link>
          )}

          {!minimal && isAuthenticated && user && (
            <div
              data-container="app-user-session"
              className={`${
                hideNavigation ? 'flex' : 'hidden md:flex'
              } items-center gap-2 pl-2 sm:pl-3 border-l border-slate-200 shrink-0`}
            >
              {!forcePasswordChange && (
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
                  <User className="w-3.5 h-3.5 text-indigo-600 shrink-0" aria-hidden="true" />
                  <span className="max-w-[120px] xl:max-w-[160px] truncate" title={user.email}>
                    {user.full_name || user.username}
                  </span>
                </Link>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-container="app-logout-button"
                onClick={() => void logout()}
                disabled={isLoading}
                className="flex items-center space-x-1.5 text-xs whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className={hideNavigation ? 'inline' : 'hidden xl:inline'}>Cerrar sesión</span>
              </Button>
            </div>
          )}

          {!hideNavigation && (
            <button
              type="button"
              data-container="app-mobile-menu-button"
              aria-label={isMobileMenuOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              className="md:hidden inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition shrink-0"
            >
              {isMobileMenuOpen ? (
                <X className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Menu className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {!hideNavigation && isMobileMenuOpen && (
        <div
          id="mobile-nav-drawer"
          data-container="app-mobile-nav-drawer"
          role="dialog"
          aria-label="Menú de navegación móvil"
          className="md:hidden border-t border-slate-200 bg-white shadow-lg px-4 py-4 space-y-4"
        >
          <div className="space-y-1">
            <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Navegación global
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            {isSystemAdmin && (
              <Link
                to="/admin/users"
                aria-current={isAdminUsersActive ? 'page' : undefined}
                onClick={() => setIsMobileMenuOpen(false)}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isAdminUsersActive
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Usuarios</span>
              </Link>
            )}
          </div>

          {activeProjectKey && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between px-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Proyecto activo
                </span>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100">
                  {activeProjectKey}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {projectNavItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = isPathMatch(item.path, item.exact);
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium border transition ${
                        isActive
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-200 font-semibold'
                          : 'bg-slate-50/70 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}

                {notificationsPath && (
                  <Link
                    to={notificationsPath}
                    aria-current={isNotificationsActive ? 'page' : undefined}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`col-span-2 flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium border transition ${
                      isNotificationsActive
                        ? 'bg-indigo-50 text-indigo-700 border-indigo-200 font-semibold'
                        : 'bg-slate-50/70 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Bell className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Notificaciones</span>
                    </span>
                    {unreadCount > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                        {unreadBadgeText}
                      </span>
                    )}
                  </Link>
                )}
              </div>
            </div>
          )}

          <div className="space-y-3 border-t border-slate-100 pt-3">
            <div className="flex items-center justify-between px-2">
              <span className="text-[11px] text-slate-500">Backend</span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-mono border border-slate-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {getBackendDisplayHost()}
              </span>
            </div>

            {!minimal && isAuthenticated && user && (
              <div className="flex flex-col gap-2">
                <Link
                  to="/profile"
                  aria-current={isProfileActive ? 'page' : undefined}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs font-medium text-indigo-900"
                >
                  <User className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
                  <span className="truncate">{user.full_name || user.username}</span>
                </Link>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    void logout();
                  }}
                  disabled={isLoading}
                  className="w-full justify-center gap-2 text-xs"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Cerrar sesión</span>
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
