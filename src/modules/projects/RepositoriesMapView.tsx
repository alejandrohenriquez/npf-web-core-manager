import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  LayoutGrid,
  Lock,
  Network,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import {
  useRepositoriesMapQuery,
  useRepositoriesSummaryQuery,
  useSyncProjectGitHubMutation,
} from '../../hooks/useRepositoriesQuery';
import { useUserProfileQuery } from '../../hooks/useUserProfileQuery';
import { projectsService } from '../../services/projectsService';
import {
  GitHubProjectSyncResponse,
  ProjectRepository,
  RepositoryGitHubStatus,
} from '../../types';
import { ProjectRepositoryGraph } from './ProjectRepositoryGraph';
import {
  formatOpenSpecVersion,
  getOpenSpecStatusMeta,
  resolveRepositoryOpenSpecStatus,
} from './openspecVersionFormatters';
import {
  isSafeExternalHttpUrl,
  normalizeStitchProjectId,
} from './projectValidation';
import {
  canSyncGitHubForProject,
  formatArtifactLabel,
  formatRelativeDateTime,
  formatShortSha,
  getArtifactTypeMeta,
  getGitHubStatusMeta,
  mapGitHubSyncError,
  mapRepositoryLoadError,
  resolveSafeExternalUrl,
} from './repositoryFormatters';

const SEARCH_DEBOUNCE_MS = 250;

type GitHubStatusFilter = 'ALL' | RepositoryGitHubStatus;
type ViewMode = 'matrix' | 'graph';

interface SyncFeedback {
  kind: 'success' | 'warning' | 'error';
  message: string;
  showSettingsLink?: boolean;
}

export interface RepositoriesMapViewProps {
  projectKey: string;
}

function buildSyncFeedback(response: GitHubProjectSyncResponse): SyncFeedback {
  if (response.status === 'synced') {
    return {
      kind: 'success',
      message: `Sincronización completada: ${response.synced_count} repositorio(s) · ${response.pull_requests_synced} PR(s) · ${response.ci_checks_synced} check(s) · ${response.artifacts_synced} artefacto(s).`,
    };
  }
  const failedRepos = (response.results || [])
    .filter((item) => item.github_status === 'ERROR' || Boolean(item.error))
    .map((item) => item.repository_name);
  const failedSuffix = failedRepos.length > 0 ? ` (${failedRepos.slice(0, 3).join(', ')})` : '';
  if (response.status === 'partial') {
    return {
      kind: 'warning',
      message: `Sincronización parcial: ${response.synced_count} sincronizado(s) · ${response.failed_count} con error${failedSuffix}.`,
      showSettingsLink: true,
    };
  }
  return {
    kind: 'error',
    message: `No se pudo sincronizar los repositorios: ${response.failed_count} de ${response.repositories_count} fallaron${failedSuffix}.`,
    showSettingsLink: true,
  };
}

export const RepositoriesMapView: React.FC<RepositoriesMapViewProps> = ({ projectKey }) => {
  const encodedProjectKey = encodeURIComponent(projectKey);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [githubStatusFilter, setGithubStatusFilter] = useState<GitHubStatusFilter>('ALL');
  const [viewMode, setViewMode] = useState<ViewMode>('matrix');
  const [syncFeedback, setSyncFeedback] = useState<SyncFeedback | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQ(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const projectQuery = useQuery({
    queryKey: ['project', projectKey],
    queryFn: () => projectsService.getProject(projectKey),
    enabled: Boolean(projectKey),
  });

  const profileQuery = useUserProfileQuery();

  const summaryQuery = useRepositoriesSummaryQuery(projectKey);
  const repositoriesQuery = useRepositoriesMapQuery(projectKey, {
    q: debouncedQ || undefined,
    github_status: githubStatusFilter,
  });
  const syncMutation = useSyncProjectGitHubMutation(projectKey);

  const project = projectQuery.data;
  const summary = summaryQuery.data;
  const repositories = repositoriesQuery.data ?? [];

  const isArchived = project?.status === 'ARCHIVED';
  const canSyncByRole = canSyncGitHubForProject(
    profileQuery.data,
    profileQuery.isError,
    projectKey,
  );
  const canSync = !isArchived && canSyncByRole && !profileQuery.isLoading;
  const showReadOnlyBanner = isArchived || !canSyncByRole || profileQuery.isLoading;

  const readOnlyMessage = useMemo(() => {
    if (isArchived) {
      return 'Proyecto archivado en modo solo lectura. La sincronización con GitHub está deshabilitada.';
    }
    if (profileQuery.isLoading) {
      return 'Verificando permisos de usuario para habilitar la sincronización con GitHub...';
    }
    if (profileQuery.isError) {
      return 'No se pudo verificar tu rol en este proyecto. Por seguridad, la sincronización con GitHub está deshabilitada.';
    }
    return 'Tu rol actual es de solo lectura (VIEWER) en este proyecto. Se requiere rol DEVELOPER o superior para sincronizar con GitHub.';
  }, [isArchived, profileQuery.isError, profileQuery.isLoading]);

  const hasActiveFilters = debouncedQ.length > 0 || githubStatusFilter !== 'ALL';

  const handleClearFilters = () => {
    setSearchInput('');
    setDebouncedQ('');
    setGithubStatusFilter('ALL');
  };

  const handleSyncGitHub = async () => {
    if (!canSync || syncMutation.isPending) return;
    setSyncFeedback(null);
    try {
      const result = await syncMutation.mutateAsync({ include_packages: true });
      setSyncFeedback(buildSyncFeedback(result));
    } catch (err) {
      const mapped = mapGitHubSyncError(err);
      setSyncFeedback({
        kind: 'error',
        message: mapped.message,
        showSettingsLink: mapped.showSettingsLink,
      });
    }
  };

  const statusCounts = summary?.github_status_counts;
  const connectedCount = statusCounts?.CONNECTED ?? 0;
  const syncingCount = statusCounts?.SYNCING ?? 0;
  const errorCount = statusCounts?.ERROR ?? 0;
  const notConnectedCount = statusCounts?.NOT_CONNECTED ?? 0;

  const renderStitchCell = (repo: ProjectRepository) => {
    const rawId = repo.stitch_project_id?.trim() || null;
    const rawUrl = repo.stitch_project_url?.trim() || null;

    if (rawUrl) {
      const normalized = normalizeStitchProjectId(rawUrl);
      const isSafe = isSafeExternalHttpUrl(rawUrl) && normalized.error === null && Boolean(normalized.url);
      if (!isSafe) {
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
            URL no segura omitida
          </span>
        );
      }
      if (!rawId) {
        return <span className="text-xs text-slate-400">—</span>;
      }
      return (
        <div className="flex flex-col gap-0.5 min-w-0">
          <span
            className="font-mono text-xs text-slate-800 truncate max-w-[180px]"
            title={rawId}
          >
            {rawId}
          </span>
          <a
            href={normalized.url!}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Abrir ${repo.name} en Stitch`}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 hover:underline whitespace-nowrap"
          >
            <span>Abrir en Stitch</span>
            <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
          </a>
        </div>
      );
    }

    if (rawId) {
      return (
        <span
          className="font-mono text-xs text-slate-700 truncate max-w-[180px] block"
          title={rawId}
        >
          {rawId}
        </span>
      );
    }

    return <span className="text-xs text-slate-400">—</span>;
  };

  const renderArtifactCell = (repo: ProjectRepository) => {
    const artifact = repo.latest_artifact;
    if (!artifact) {
      return <span className="text-xs text-slate-400">—</span>;
    }
    const typeMeta = getArtifactTypeMeta(artifact.artifact_type);
    const label = formatArtifactLabel(artifact);
    const safeUrl = resolveSafeExternalUrl(artifact.url);

    return (
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-1.5">
          <Badge
            variant="outline"
            className={`text-[10px] font-semibold px-1.5 py-0 border ${typeMeta.badgeClass}`}
          >
            {typeMeta.label}
          </Badge>
          {safeUrl ? (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono text-xs font-medium text-indigo-700 hover:underline truncate max-w-[140px]"
              title={label}
            >
              <span className="truncate">{label}</span>
              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            <span className="font-mono text-xs font-medium text-slate-800 truncate max-w-[140px]" title={label}>
              {label}
            </span>
          )}
        </div>
        {artifact.published_at && (
          <span className="text-[11px] text-slate-500">
            {formatRelativeDateTime(artifact.published_at)}
          </span>
        )}
      </div>
    );
  };

  return (
    <div data-container="repositories-view" className="space-y-5">
      {/* Header */}
      <div
        data-container="repositories-header"
        className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl px-5 py-4 shadow-sm"
      >
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to={`/projects/${encodedProjectKey}`}
            className="p-2 rounded-lg hover:bg-slate-100 transition text-slate-500 shrink-0"
            aria-label="Volver al Cockpit"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100">
                {projectKey}
              </span>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">Repositorios</h1>
              {isArchived && (
                <Badge variant="warning" className="text-[10px]">
                  ARCHIVED · Solo lectura
                </Badge>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {project?.name ? `${project.name} · ` : ''}Mapa de repositorios, Changes aplicados y estado en GitHub
            </p>
          </div>
        </div>

        <nav
          aria-label="Navegación del proyecto"
          className="flex flex-wrap items-center rounded-md bg-slate-100 p-0.5 text-xs font-medium"
        >
          <Link
            to={`/projects/${encodedProjectKey}/changes`}
            className="px-3 py-1.5 rounded text-slate-600 hover:text-slate-900 transition"
          >
            Catálogo de Changes
          </Link>
          <span
            aria-current="page"
            className="px-3 py-1.5 rounded bg-white text-indigo-700 shadow-sm font-semibold"
          >
            Mapa de Repositorios
          </span>
          <Link
            to={`/projects/${encodedProjectKey}/constitution`}
            className="px-3 py-1.5 rounded text-slate-600 hover:text-slate-900 transition"
          >
            Constitución
          </Link>
        </nav>
      </div>

      {/* Read-only RBAC / Archived Banner */}
      {showReadOnlyBanner && (
        <div
          data-container="repositories-readonly-banner"
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
          <p>{readOnlyMessage}</p>
        </div>
      )}

      {/* KPIs */}
      <div data-container="repositories-kpis" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {summaryQuery.isLoading ? (
          Array.from({ length: 4 }).map((_, idx) => (
            <Card key={idx} className="p-4 border border-slate-200 bg-white animate-pulse">
              <div className="h-3 w-24 rounded bg-slate-200 mb-3" />
              <div className="h-7 w-20 rounded bg-slate-200 mb-2" />
              <div className="h-3 w-36 rounded bg-slate-100" />
            </Card>
          ))
        ) : summaryQuery.isError ? (
          <Card className="sm:col-span-2 xl:col-span-4 p-4 border border-red-200 bg-red-50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{mapRepositoryLoadError(summaryQuery.error, 'el resumen de repositorios')}</span>
            </div>
            <Button variant="outline" size="sm" onClick={() => void summaryQuery.refetch()}>
              Reintentar
            </Button>
          </Card>
        ) : (
          <>
            <Card className="p-4 border border-slate-200 bg-white shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Repositorios
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                    {summary?.active_repositories_count ?? 0}
                    <span className="text-sm font-medium text-slate-400">
                      {' '}/ {summary?.total_repositories_count ?? 0}
                    </span>
                  </div>
                </div>
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <GitBranch className="w-4 h-4" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-2 text-[11px] text-slate-600">
                {summary?.synced_repositories_count ?? 0} sincronizados con OpenSpec
              </div>
            </Card>

            <Card className="p-4 border border-slate-200 bg-white shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Changes aplicados
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                    {summary?.applied_changes_total ?? 0}
                  </div>
                </div>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-2 text-[11px] text-slate-600">
                {summary?.applied_changes_in_main ?? 0} en main · {summary?.applied_changes_in_pr ?? 0} en PR · {summary?.applied_changes_today ?? 0} hoy
              </div>
            </Card>

            <Card className="p-4 border border-slate-200 bg-white shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Último artefacto
                  </div>
                  {summary?.latest_artifact ? (
                    <div className="mt-1 flex items-center gap-2 min-w-0">
                      <span
                        className="text-lg font-bold font-mono text-slate-900 truncate"
                        title={formatArtifactLabel(summary.latest_artifact)}
                      >
                        {formatArtifactLabel(summary.latest_artifact)}
                      </span>
                      <Badge
                        variant="outline"
                        className={`text-[10px] px-1.5 py-0 border shrink-0 ${getArtifactTypeMeta(summary.latest_artifact.artifact_type).badgeClass}`}
                      >
                        {getArtifactTypeMeta(summary.latest_artifact.artifact_type).label}
                      </Badge>
                    </div>
                  ) : (
                    <div className="text-sm font-semibold text-slate-500 mt-2">Sin artefactos</div>
                  )}
                </div>
                <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-2 text-[11px] text-slate-600 truncate">
                {summary?.latest_artifact
                  ? summary.latest_artifact.published_at
                    ? `Publicado ${formatRelativeDateTime(summary.latest_artifact.published_at)}`
                    : summary.latest_artifact.name
                  : 'Sin publicaciones sincronizadas'}
              </div>
            </Card>

            <Card className="p-4 border border-slate-200 bg-white shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Estado en GitHub
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                    {connectedCount}
                    <span className="text-xs font-medium text-slate-500 ml-1.5">conectados</span>
                  </div>
                </div>
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    errorCount > 0
                      ? 'bg-red-50 text-red-600'
                      : 'bg-emerald-50 text-emerald-600'
                  }`}
                >
                  {errorCount > 0 ? (
                    <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <GitCommitHorizontal className="w-4 h-4" aria-hidden="true" />
                  )}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600">
                <span>{syncingCount} sync</span>
                <span>·</span>
                <span className={errorCount > 0 ? 'font-semibold text-red-700' : ''}>
                  {errorCount} error
                </span>
                <span>·</span>
                <span>{notConnectedCount} sin conex.</span>
              </div>
            </Card>
          </>
        )}
      </div>

      {/* Filter Toolbar */}
      <div
        data-container="repositories-filter-toolbar"
        className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-sm"
      >
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <Input
              aria-label="Buscar repositorios"
              placeholder="Buscar por repositorio, change o spec..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9 pr-8 text-xs h-9"
            />
            {searchInput && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => setSearchInput('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Filtrar por estado GitHub"
            value={githubStatusFilter}
            onChange={(e) => setGithubStatusFilter(e.target.value as GitHubStatusFilter)}
            className="h-9 rounded-md border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">Todos los estados GitHub</option>
            <option value="CONNECTED">Conectado</option>
            <option value="SYNCING">Sincronizando</option>
            <option value="ERROR">Error</option>
            <option value="NOT_CONNECTED">No conectado</option>
          </select>

          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={handleClearFilters} className="text-xs h-9">
              Limpiar filtros
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            data-container="repositories-view-toggle"
            role="group"
            aria-label="Modo de visualización"
            className="inline-flex rounded-md bg-slate-100 p-0.5 border border-slate-200"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'matrix'}
              onClick={() => setViewMode('matrix')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition ${
                viewMode === 'matrix'
                  ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Matriz</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'graph'}
              onClick={() => setViewMode('graph')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition ${
                viewMode === 'graph'
                  ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Network className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Grafo</span>
            </button>
          </div>

          <Button
            variant="primary"
            size="sm"
            disabled={!canSync || syncMutation.isPending}
            onClick={() => void handleSyncGitHub()}
            className="h-9 text-xs gap-1.5"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${syncMutation.isPending ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{syncMutation.isPending ? 'Sincronizando...' : 'Sincronizar GitHub'}</span>
          </Button>
        </div>
      </div>

      {/* Sync Feedback Banner */}
      {syncFeedback && (
        <div
          data-container="repositories-sync-feedback"
          role={syncFeedback.kind === 'error' ? 'alert' : 'status'}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs ${
            syncFeedback.kind === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : syncFeedback.kind === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            {syncFeedback.kind === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" aria-hidden="true" />
            ) : syncFeedback.kind === 'warning' ? (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
            )}
            <span>{syncFeedback.message}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {syncFeedback.showSettingsLink && (
              <Link
                to={`/projects/${encodedProjectKey}/settings`}
                className="font-semibold underline hover:opacity-80"
              >
                Ir a Configuración
              </Link>
            )}
            <button
              type="button"
              aria-label="Cerrar notificación de sincronización"
              onClick={() => setSyncFeedback(null)}
              className="p-0.5 rounded hover:bg-black/5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content: Matrix or Graph */}
      {viewMode === 'graph' ? (
        <ProjectRepositoryGraph projectKey={projectKey} repositories={repositories} />
      ) : repositoriesQuery.isLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Cargando repositorios de {projectKey}...
        </div>
      ) : repositoriesQuery.isError ? (
        <div
          data-container="repositories-error-state"
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-8 text-center space-y-3"
        >
          <div className="flex items-center justify-center gap-2 text-sm font-semibold text-red-800">
            <AlertCircle className="w-5 h-5" aria-hidden="true" />
            <span>{mapRepositoryLoadError(repositoriesQuery.error, 'los repositorios')}</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => void repositoriesQuery.refetch()}>
            Reintentar
          </Button>
        </div>
      ) : repositories.length === 0 ? (
        <div
          data-container="repositories-empty-state"
          className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3"
        >
          <GitBranch className="w-8 h-8 text-slate-300 mx-auto" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-800">
              {hasActiveFilters
                ? 'Ningún repositorio coincide con los filtros actuales.'
                : 'Este proyecto aún no tiene repositorios registrados.'}
            </p>
            <p className="text-xs text-slate-500">
              {hasActiveFilters
                ? 'Ajusta la búsqueda o el estado de GitHub para ver resultados.'
                : 'Registra repositorios o ejecuta una sincronización con npf-watcher para poblar el inventario.'}
            </p>
          </div>
          {hasActiveFilters && (
            <Button variant="outline" size="sm" onClick={handleClearFilters}>
              Limpiar filtros
            </Button>
          )}
        </div>
      ) : (
        <div
          data-container="repo-matrix"
          className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm"
        >
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">Repositorio</th>
                <th className="px-4 py-3 whitespace-nowrap">Capa</th>
                <th className="px-4 py-3 whitespace-nowrap">OpenSpec</th>
                <th className="px-4 py-3 whitespace-nowrap">Proyecto Stitch</th>
                <th className="px-4 py-3 whitespace-nowrap">Changes aplicados</th>
                <th className="px-4 py-3 whitespace-nowrap">Último artefacto</th>
                <th className="px-4 py-3 whitespace-nowrap">Estado GitHub</th>
                <th className="px-4 py-3 whitespace-nowrap">Último commit</th>
                <th className="px-4 py-3 whitespace-nowrap text-right">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {repositories.map((repo) => {
                const detailPath = `/projects/${encodedProjectKey}/repositories/${encodeURIComponent(repo.name)}`;
                const isConstitution =
                  Boolean(project?.constitution_repository_id) &&
                  project?.constitution_repository_id === repo.id;
                const statusMeta = getGitHubStatusMeta(repo.github_status);
                const applied = repo.applied_changes ?? {
                  total: 0,
                  in_main: 0,
                  in_pr: 0,
                  applied_today: 0,
                };
                const recentChanges = repo.recent_applied_changes ?? [];
                const shortSha = formatShortSha(repo.last_commit_sha);

                return (
                  <tr key={repo.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-4 py-3 align-top">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={detailPath}
                          className="font-mono text-xs font-semibold text-indigo-700 hover:underline"
                        >
                          {repo.name}
                        </Link>
                        {isConstitution && (
                          <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-sans inline-flex items-center gap-1 px-1.5 py-0">
                            <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                            <span>Constitución</span>
                          </Badge>
                        )}
                      </div>
                      {repo.description && (
                        <p className="text-[11px] text-slate-500 mt-0.5 max-w-xs truncate" title={repo.description}>
                          {repo.description}
                        </p>
                      )}
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {repo.specs_count} spec{repo.specs_count === 1 ? '' : 's'}
                        {repo.default_branch ? ` · ${repo.default_branch}` : ''}
                      </div>
                    </td>

                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <Badge variant="secondary" className="font-mono text-[11px]">
                        {repo.repo_type}
                      </Badge>
                    </td>

                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      {(() => {
                        const osStatus = resolveRepositoryOpenSpecStatus(repo);
                        const osMeta = getOpenSpecStatusMeta(osStatus);
                        const OsIcon = osMeta.icon;
                        const osVersion = formatOpenSpecVersion(repo.openspec_version);
                        return (
                          <div className="flex flex-col gap-1 items-start">
                            <span className="font-mono text-xs text-slate-700">
                              {osVersion ?? '—'}
                            </span>
                            <span
                              data-container="openspec-version-status-badge"
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${osMeta.badgeClass}`}
                            >
                              <OsIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>{osMeta.label}</span>
                            </span>
                          </div>
                        );
                      })()}
                    </td>

                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      {renderStitchCell(repo)}
                    </td>

                    <td className="px-4 py-3 align-top">
                      <div className="text-xs font-semibold text-slate-900 tabular-nums">
                        {applied.total}{' '}
                        <span className="font-normal text-slate-500">
                          ({applied.in_main} main · {applied.in_pr} PR)
                        </span>
                      </div>
                      {recentChanges.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {recentChanges.slice(0, 3).map((ch) => (
                            <Link
                              key={ch.id}
                              to={`/projects/${encodedProjectKey}/changes`}
                              className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 hover:border-indigo-300 hover:text-indigo-700 transition"
                              title={ch.change_slug}
                            >
                              {ch.key || ch.change_slug}
                            </Link>
                          ))}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      {renderArtifactCell(repo)}
                    </td>

                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                        <span>{statusMeta.label}</span>
                      </span>
                    </td>

                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      {shortSha ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="font-mono text-xs text-slate-800">{shortSha}</span>
                          <span className="text-[11px] text-slate-500">
                            {formatRelativeDateTime(repo.last_commit_at)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>

                    <td className="px-4 py-3 align-top whitespace-nowrap text-right">
                      <Link
                        to={detailPath}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-900"
                      >
                        <span>Ver detalle</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
