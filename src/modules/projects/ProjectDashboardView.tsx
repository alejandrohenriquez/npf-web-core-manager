import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FolderKanban,
  GitFork,
  HelpCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useProjectsSummaryQuery } from '../../hooks/useProjectsSummaryQuery';
import { useProjectsPageQuery } from '../../hooks/useProjectsListQuery';
import { ApiError } from '../../services/apiClient';
import { ListProjectsParams, WatcherHealthStatus } from '../../types';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { ProjectDashboardCard } from './ProjectDashboardCard';
import {
  formatOpenSpecCountsTooltip,
  formatOpenSpecVersion,
  getOpenSpecStatusMeta,
  resolveSummaryOpenSpecStatus,
} from './openspecVersionFormatters';

const PAGE_SIZE = 50;
const SEARCH_DEBOUNCE_MS = 250;

type FilterTab = 'ALL' | 'OUTDATED' | 'ARCHIVED';

function formatVersionLabel(version?: string | null): string {
  if (!version || version.trim() === '') return '—';
  const trimmed = version.trim();
  return trimmed.startsWith('v') ? trimmed : `v${trimmed}`;
}

function formatRelativeTime(isoDate?: string | null): string {
  if (!isoDate) return 'Sin sincronización';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Sin sincronización';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'hace unos segundos';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  return `hace ${diffDays} d`;
}

function getWatcherMeta(status?: WatcherHealthStatus | string | null): {
  label: string;
  dotClass: string;
  iconBgClass: string;
  iconTextClass: string;
  textClass: string;
} {
  if (status === 'ONLINE') {
    return {
      label: 'En línea',
      dotClass: 'bg-emerald-500',
      iconBgClass: 'bg-emerald-50',
      iconTextClass: 'text-emerald-600',
      textClass: 'text-emerald-700',
    };
  }
  if (status === 'STALE') {
    return {
      label: 'Sin pulso reciente',
      dotClass: 'bg-amber-500',
      iconBgClass: 'bg-amber-50',
      iconTextClass: 'text-amber-600',
      textClass: 'text-amber-700',
    };
  }
  return {
    label: 'Desconectado',
    dotClass: 'bg-red-500',
    iconBgClass: 'bg-red-50',
    iconTextClass: 'text-red-600',
    textClass: 'text-red-700',
  };
}

function sanitizeQueryError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return 'Tu sesión no es válida. Inicia sesión nuevamente.';
    }
    if (error.status === 403) {
      return 'No tienes permisos para consultar esta información.';
    }
    if (error.status >= 500) {
      return 'El servidor no pudo completar la solicitud. Intenta nuevamente.';
    }
    return fallback;
  }
  return fallback;
}

export const ProjectDashboardView: React.FC = () => {
  const { user } = useAuth();
  const canCreateProject = Boolean(user?.is_system_admin);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('ALL');
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setOffset(0);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const queryParams = useMemo<ListProjectsParams>(() => {
    const params: ListProjectsParams = {
      limit: PAGE_SIZE,
      offset,
    };
    if (debouncedSearch) {
      params.q = debouncedSearch;
    }
    if (filterTab === 'OUTDATED') {
      params.openspec_outdated = true;
    } else if (filterTab === 'ARCHIVED') {
      params.status = 'ARCHIVED';
    }
    return params;
  }, [debouncedSearch, filterTab, offset]);

  const summaryQuery = useProjectsSummaryQuery();
  const projectsQuery = useProjectsPageQuery(queryParams);

  const summary = summaryQuery.data;
  const pageData = projectsQuery.data;
  const projects = pageData?.items ?? [];
  const total = pageData?.total ?? 0;
  const effectiveLimit = pageData?.limit ?? PAGE_SIZE;

  const hasActiveFilters = Boolean(debouncedSearch) || filterTab !== 'ALL';
  const openQuestionsCount = summary?.open_questions_count ?? 0;
  const blockingQuestionsCount = summary?.blocking_questions_count ?? 0;
  const storiesTotalCount = summary?.stories_total_count ?? 0;
  const storiesCompletedCount = summary?.stories_completed_count ?? 0;
  const storiesRemainingCount = Math.max(0, storiesTotalCount - storiesCompletedCount);
  const watcherMeta = getWatcherMeta(summary?.watcher_status);
  const summaryOpenSpecStatus = summary ? resolveSummaryOpenSpecStatus(summary) : 'UNKNOWN';
  const summaryOpenSpecMeta = getOpenSpecStatusMeta(summaryOpenSpecStatus);
  const SummaryOpenSpecIcon = summaryOpenSpecMeta.icon;
  const summaryOpenSpecTooltip = summary
    ? formatOpenSpecCountsTooltip({
        upToDate: summary.openspec_up_to_date_repositories_count,
        outdated: summary.openspec_outdated_repositories_count,
        unknown: summary.openspec_unknown_repositories_count,
        targetVersion: summary.target_openspec_version,
      })
    : undefined;
  const partialProjectsCount = summary?.partial_projects_count ?? 0;
  const unknownProjectsCount = summary?.unknown_projects_count ?? 0;

  const rangeStart = total === 0 ? 0 : offset + 1;
  const rangeEnd = Math.min(offset + projects.length, total);
  const hasPrev = offset > 0;
  const hasNext = offset + effectiveLimit < total;

  const handleFilterChange = (tab: FilterTab) => {
    setFilterTab(tab);
    setOffset(0);
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setFilterTab('ALL');
    setOffset(0);
  };

  return (
    <div data-container="dashboard-view" className="space-y-8">
      {/* Hero / Page Header */}
      <div
        data-container="dashboard-header"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200/80 text-indigo-700 font-mono text-xs font-medium mb-2">
            <GitFork className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              WORKSPACE CENTRAL ·{' '}
              {summary
                ? `${summary.connected_repositories_count} ${
                    summary.connected_repositories_count === 1 ? 'REPOSITORIO' : 'REPOSITORIOS'
                  }`
                : 'REPOSITORIOS'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Dashboard de Proyectos
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Monitoreo y orquestación de repositorios, historias transversales y especificaciones OpenSpec.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {openQuestionsCount > 0 && (
            <Link to="/questions">
              <Button
                type="button"
                variant="outline"
                className="flex items-center gap-2 bg-white border-amber-200 text-amber-800 hover:bg-amber-50"
              >
                <HelpCircle className="w-4 h-4 text-amber-600" aria-hidden="true" />
                <span>
                  Ver {openQuestionsCount} {openQuestionsCount === 1 ? 'Pregunta' : 'Preguntas'}
                </span>
              </Button>
            </Link>
          )}
          {canCreateProject && (
            <Link to="/projects/new">
              <Button
                type="button"
                variant="primary"
                className="flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Nuevo Proyecto</span>
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Global Operational KPIs Strip */}
      {summaryQuery.isLoading ? (
        <section
          data-container="dashboard-kpis"
          aria-busy="true"
          aria-label="Cargando métricas globales"
          className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="animate-pulse px-2 py-2 space-y-2">
              <div className="h-3 w-24 bg-slate-200 rounded" />
              <div className="h-7 w-20 bg-slate-200 rounded" />
              <div className="h-3 w-32 bg-slate-100 rounded" />
            </div>
          ))}
        </section>
      ) : summaryQuery.isError ? (
        <section
          data-container="dashboard-kpis"
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-sm text-red-800">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
            <span>
              {sanitizeQueryError(
                summaryQuery.error,
                'No se pudieron cargar las métricas globales del dashboard.',
              )}
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void summaryQuery.refetch()}
            className="bg-white border-red-200 text-red-800 hover:bg-red-100"
          >
            Reintentar
          </Button>
        </section>
      ) : (
        summary && (
          <section
            data-container="dashboard-kpis"
            className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 divide-y sm:divide-y-0 lg:divide-x divide-slate-200"
          >
            {/* KPI 1: Open Questions */}
            <div
              data-container="dashboard-kpi-questions"
              className="flex items-center justify-between gap-3 px-2 py-1"
            >
              <div className="min-w-0">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Preguntas
                </span>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-2xl font-bold text-slate-900 tabular-nums">
                    {openQuestionsCount}
                  </span>
                  {openQuestionsCount === 0 ? (
                    <span className="text-xs font-medium text-emerald-700">al día</span>
                  ) : blockingQuestionsCount > 0 ? (
                    <span className="text-xs font-medium text-amber-700">
                      {blockingQuestionsCount}{' '}
                      {blockingQuestionsCount === 1 ? 'bloqueante' : 'bloqueantes'}
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-amber-700">pendientes</span>
                  )}
                </div>
              </div>
              {openQuestionsCount > 0 ? (
                <Link to="/questions" className="shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1 text-xs border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                  >
                    <span>Responder</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Button>
                </Link>
              ) : (
                <span
                  aria-label="Sin preguntas pendientes"
                  className="h-9 w-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"
                >
                  <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                </span>
              )}
            </div>

            {/* KPI 2: Active Projects & Stories */}
            <div
              data-container="dashboard-kpi-projects"
              className="flex items-center gap-3 px-2 lg:pl-6 py-1"
            >
              <span className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                <FolderKanban className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Proyectos Activos
                </span>
                <div className="text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                  {summary.active_projects_count}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    de {summary.total_projects_count} · {summary.connected_repositories_count} repos
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {storiesCompletedCount} / {storiesTotalCount} historias
                  {storiesTotalCount > 0 ? ` · ${storiesRemainingCount} en curso/pendientes` : ''}
                </p>
              </div>
            </div>

            {/* KPI 3: OpenSpec Global Coverage */}
            <div
              data-container="dashboard-kpi-openspec"
              className="flex items-center gap-3 px-2 lg:pl-6 py-1"
            >
              <span className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  OpenSpec Global
                </span>
                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                  <span className="text-sm font-semibold text-slate-900 tabular-nums">
                    {summary.synced_repositories_count} / {summary.connected_repositories_count}
                  </span>
                  <span
                    data-container="openspec-version-status-badge"
                    title={summaryOpenSpecTooltip}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${summaryOpenSpecMeta.badgeClass}`}
                  >
                    <SummaryOpenSpecIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{summaryOpenSpecMeta.label}</span>
                  </span>
                </div>
                {(summary.outdated_projects_count > 0 ||
                  partialProjectsCount > 0 ||
                  unknownProjectsCount > 0) && (
                  <div className="flex flex-wrap items-center gap-1 mt-1">
                    {summary.outdated_projects_count > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-mono text-[10px] font-medium">
                        {summary.outdated_projects_count} desact.
                      </span>
                    )}
                    {partialProjectsCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-700 font-mono text-[10px] font-medium">
                        {partialProjectsCount} parcial
                      </span>
                    )}
                    {unknownProjectsCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 font-mono text-[10px] font-medium">
                        {unknownProjectsCount} sin verif.
                      </span>
                    )}
                  </div>
                )}
                <p
                  className="text-xs font-mono text-slate-500 mt-0.5"
                  title={summaryOpenSpecTooltip}
                >
                  Objetivo: {formatOpenSpecVersion(summary.target_openspec_version) ?? '—'}
                </p>
              </div>
            </div>

            {/* KPI 4: npf-watcher Telemetry */}
            <div
              data-container="dashboard-kpi-sync"
              className="flex items-center gap-3 px-2 lg:pl-6 py-1"
            >
              <span
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${watcherMeta.iconBgClass} ${watcherMeta.iconTextClass}`}
              >
                <RefreshCw className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  npf-watcher
                </span>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${watcherMeta.dotClass}`}
                    aria-hidden="true"
                  />
                  <span className={`text-sm font-semibold ${watcherMeta.textClass}`}>
                    {watcherMeta.label}
                  </span>
                  <span className="text-xs font-mono text-slate-500 truncate">
                    · {formatRelativeTime(summary.last_sync_at ?? summary.watcher_last_heartbeat_at)}
                  </span>
                </div>
                <p
                  className="text-xs font-mono text-slate-500 mt-0.5 truncate"
                  title="Versión OpenSpec objetivo / CLI reportada por npf-watcher"
                >
                  watcher {formatVersionLabel(summary.watcher_version)} · CLI{' '}
                  {formatVersionLabel(summary.target_openspec_version)}
                </p>
              </div>
            </div>
          </section>
        )
      )}

      {/* Projects Section Header & Filter Toolbar */}
      <section data-container="dashboard-projects-section" className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Tus Proyectos</h2>
            <p className="text-sm text-slate-500">
              Accede al Cockpit operativo, tablero Kanban o catálogo de Changes de cada proyecto.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Buscar por clave, nombre o ruta..."
                aria-label="Buscar proyectos"
                className="pl-9 bg-white"
              />
            </div>

            <div
              role="group"
              aria-label="Filtros de proyectos"
              className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-slate-200"
            >
              <button
                type="button"
                aria-pressed={filterTab === 'ALL'}
                onClick={() => handleFilterChange('ALL')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-all ${
                  filterTab === 'ALL'
                    ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todos ({summary?.total_projects_count ?? total})
              </button>
              <button
                type="button"
                aria-pressed={filterTab === 'OUTDATED'}
                onClick={() => handleFilterChange('OUTDATED')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-all ${
                  filterTab === 'OUTDATED'
                    ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                OpenSpec desactualizado ({summary?.outdated_projects_count ?? 0})
              </button>
              <button
                type="button"
                aria-pressed={filterTab === 'ARCHIVED'}
                onClick={() => handleFilterChange('ARCHIVED')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-all ${
                  filterTab === 'ARCHIVED'
                    ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Archivados
              </button>
            </div>
          </div>
        </div>

        {/* Projects Body */}
        {projectsQuery.isLoading ? (
          <div
            data-container="dashboard-projects-grid"
            aria-busy="true"
            aria-label="Cargando proyectos"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="animate-pulse rounded-xl border border-slate-200 bg-white p-6 space-y-4 min-h-[260px]"
              >
                <div className="flex justify-between">
                  <div className="h-5 w-24 bg-slate-200 rounded" />
                  <div className="h-5 w-16 bg-slate-100 rounded" />
                </div>
                <div className="h-6 w-40 bg-slate-200 rounded" />
                <div className="h-3 w-56 bg-slate-100 rounded" />
                <div className="pt-4 border-t border-slate-100 space-y-2">
                  <div className="h-3 w-32 bg-slate-200 rounded" />
                  <div className="h-2 w-full bg-slate-100 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        ) : projectsQuery.isError ? (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-6 flex flex-wrap items-center justify-between gap-4"
          >
            <div className="flex items-center gap-2.5 text-sm text-red-800">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" aria-hidden="true" />
              <span>
                {sanitizeQueryError(
                  projectsQuery.error,
                  'No se pudo cargar el listado de proyectos.',
                )}
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void projectsQuery.refetch()}
              className="bg-white border-red-200 text-red-800 hover:bg-red-100"
            >
              Reintentar
            </Button>
          </div>
        ) : projects.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-xl border border-slate-200 space-y-3">
            {hasActiveFilters ? (
              <>
                <p className="text-sm font-medium text-slate-800">
                  Ningún proyecto coincide con los filtros actuales
                </p>
                <p className="text-xs text-slate-500">
                  Prueba ajustando la búsqueda o limpiando los filtros aplicados.
                </p>
                <div className="pt-1">
                  <Button type="button" variant="outline" size="sm" onClick={handleClearFilters}>
                    Limpiar filtros
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm font-medium text-slate-800">
                  No tienes proyectos registrados aún.
                </p>
                <p className="text-xs text-slate-500">
                  {canCreateProject
                    ? 'Registra tu primer proyecto para comenzar a monitorear repositorios y OpenSpec.'
                    : 'Solicita a un Administrador del Sistema que registre un proyecto o te asigne acceso.'}
                </p>
                {canCreateProject && (
                  <div className="pt-1">
                    <Link to="/projects/new">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        className="gap-1.5"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span>Nuevo Proyecto</span>
                      </Button>
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <div
            data-container="dashboard-projects-grid"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {projects.map((proj) => (
              <ProjectDashboardCard
                key={proj.id}
                project={proj}
                targetOpenspecVersion={summary?.target_openspec_version}
              />
            ))}

            {canCreateProject && (
              <Link
                to="/projects/new"
                className="border border-dashed border-slate-300 rounded-xl p-6 flex flex-col items-center justify-center text-center bg-slate-50/50 hover:border-indigo-400 hover:bg-indigo-50/40 transition-all duration-150 min-h-[260px] group"
              >
                <div className="w-12 h-12 rounded-full bg-slate-100 group-hover:bg-indigo-100 text-slate-500 group-hover:text-indigo-700 flex items-center justify-center mb-3 transition-colors">
                  <Plus className="w-6 h-6" aria-hidden="true" />
                </div>
                <span className="text-base font-semibold text-slate-900">
                  Registrar Nuevo Proyecto
                </span>
                <span className="text-xs text-slate-500 mt-1 max-w-[240px]">
                  Conecta un workspace local con repositorios Git y especificaciones OpenSpec.
                </span>
              </Link>
            )}
          </div>
        )}

        {/* Pagination */}
        {!projectsQuery.isLoading && !projectsQuery.isError && total > effectiveLimit && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200 text-xs text-slate-600">
            <span>
              Mostrando {rangeStart}–{rangeEnd} de {total} proyectos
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
    </div>
  );
};
