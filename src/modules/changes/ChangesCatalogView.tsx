import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  GitBranch,
  Inbox,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Sheet } from '../../components/ui/sheet';
import {
  useChangesCatalogKpisQuery,
  useChangesCatalogQuery,
} from '../../hooks/useChangesCatalogQuery';
import { useChangeDetailQuery } from '../../hooks/useChangeDetailQuery';
import { useStoriesBoardQuery } from '../../hooks/useStoriesBoardQuery';
import { useUserProfileQuery } from '../../hooks/useUserProfileQuery';
import { DEFAULT_CHANGES_LIMIT } from '../../services/changesService';
import { projectsService } from '../../services/projectsService';
import { Change } from '../../types';
import { ProjectConstitutionView } from '../projects/ProjectConstitutionView';
import { ProjectRepositoryGraph } from '../projects/ProjectRepositoryGraph';
import { ProjectRepositoryMatrix } from '../projects/ProjectRepositoryMatrix';
import { ChangeInspectPanel } from './ChangeInspectPanel';
import { GroupIntoStoryDialog } from './GroupIntoStoryDialog';
import { UngroupedChangesTable } from './UngroupedChangesTable';
import {
  canGroupChangesForProject,
  canReviewArtifactsForProject,
  mapChangesLoadError,
} from './changeFormatters';

export interface ChangesCatalogViewProps {
  projectKey: string;
}

export const ChangesCatalogView: React.FC<ChangesCatalogViewProps> = ({ projectKey }) => {
  const queryClient = useQueryClient();
  const encodedProjectKey = encodeURIComponent(projectKey);

  const [activeSubTab, setActiveSubTab] = useState<'changes' | 'matrix' | 'graph' | 'constitution'>(
    'changes',
  );
  const [onlyUngrouped, setOnlyUngrouped] = useState(false);
  const [selectedRepository, setSelectedRepository] = useState('');
  const [selectedPhase, setSelectedPhase] = useState<Change['phase'] | ''>('');
  const [selectedOrigin, setSelectedOrigin] = useState<Change['origin'] | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [offset, setOffset] = useState(0);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isGroupDialogOpen, setIsGroupDialogOpen] = useState(false);
  const [previewChange, setPreviewChange] = useState<Change | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setOffset(0);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const catalogParams = useMemo(
    () => ({
      ungrouped: onlyUngrouped ? true : undefined,
      repository_name: selectedRepository || undefined,
      phase: selectedPhase || undefined,
      origin: selectedOrigin || undefined,
      q: debouncedSearch || undefined,
      limit: DEFAULT_CHANGES_LIMIT,
      offset,
    }),
    [onlyUngrouped, selectedRepository, selectedPhase, selectedOrigin, debouncedSearch, offset],
  );

  const catalogQuery = useChangesCatalogQuery(projectKey, catalogParams);
  const kpisQuery = useChangesCatalogKpisQuery(projectKey);
  const profileQuery = useUserProfileQuery();

  const previewRef = previewChange ? previewChange.key || previewChange.id : null;
  const previewDetailQuery = useChangeDetailQuery(previewRef);
  const activePreviewChange = previewDetailQuery.data || previewChange;

  const projectQuery = useQuery({
    queryKey: ['project', projectKey],
    queryFn: () => projectsService.getProject(projectKey),
    enabled: Boolean(projectKey),
  });

  const repositoriesQuery = useQuery({
    queryKey: ['repositories', projectKey],
    queryFn: () => projectsService.getRepositories(projectKey),
    enabled: Boolean(projectKey),
  });

  const epicsQuery = useQuery({
    queryKey: ['epics', projectKey],
    queryFn: () => projectsService.getEpics(projectKey),
    enabled: Boolean(projectKey),
  });

  const storiesQuery = useStoriesBoardQuery(projectKey);

  const project = projectQuery.data;
  const repositories = repositoriesQuery.data || [];
  const stories = storiesQuery.data || [];
  const epics = epicsQuery.data || [];

  const pageData = catalogQuery.data;
  const changes = pageData?.items || [];
  const total = pageData?.total ?? 0;
  const limit = pageData?.limit ?? DEFAULT_CHANGES_LIMIT;

  const isArchived = project?.status === 'ARCHIVED';
  const canGroupByRole = canGroupChangesForProject(
    profileQuery.data,
    profileQuery.isError,
    projectKey,
  );
  const canGroup = !isArchived && !profileQuery.isLoading && canGroupByRole;
  const canReviewArtifacts =
    !isArchived &&
    !profileQuery.isLoading &&
    canReviewArtifactsForProject(profileQuery.data, profileQuery.isError, projectKey);

  const showReadOnlyBanner =
    isArchived || profileQuery.isLoading || profileQuery.isError || !canGroupByRole;

  const readOnlyMessage = isArchived
    ? 'Proyecto archivado en modo solo lectura: la agrupación de changes y la revisión de artefactos están deshabilitadas.'
    : profileQuery.isLoading
      ? 'Verificando permisos de usuario...'
      : profileQuery.isError
        ? 'No se pudieron verificar tus permisos. El catálogo permanece en modo solo lectura.'
        : 'Modo solo lectura: se requiere rol DEVELOPER o superior para agrupar changes en historias.';

  const hasActiveFilters = Boolean(
    onlyUngrouped ||
      selectedRepository ||
      selectedPhase ||
      selectedOrigin ||
      searchInput.trim() ||
      debouncedSearch,
  );

  const selectedChanges = useMemo(() => {
    const idSet = new Set(selectedIds);
    return changes.filter((ch) => idSet.has(ch.id));
  }, [changes, selectedIds]);

  const handleClearFilters = () => {
    setOnlyUngrouped(false);
    setSelectedRepository('');
    setSelectedPhase('');
    setSelectedOrigin('');
    setSearchInput('');
    setDebouncedSearch('');
    setOffset(0);
  };

  const handleRefreshAll = async () => {
    await Promise.all([catalogQuery.refetch(), kpisQuery.refetchAll(), repositoriesQuery.refetch()]);
  };

  const handleSetConstitutionRepository = async (repositoryRef: string | null) => {
    await projectsService.setConstitutionRepository(projectKey, repositoryRef);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['project', projectKey] }),
      queryClient.invalidateQueries({ queryKey: ['projects'] }),
      queryClient.invalidateQueries({ queryKey: ['project_constitution', projectKey] }),
    ]);
  };

  const handleGroupSuccess = () => {
    setSelectedIds([]);
    setIsGroupDialogOpen(false);
    void queryClient.invalidateQueries({ queryKey: ['changes', projectKey] });
    void queryClient.invalidateQueries({ queryKey: ['stories', projectKey] });
    void queryClient.invalidateQueries({ queryKey: ['project', projectKey] });
    void queryClient.invalidateQueries({ queryKey: ['project_dashboard', projectKey] });
  };

  const kpiValue = (val: number | null) => (val === null ? '—' : String(val));

  const emptyStateNode = (
    <div
      data-container="changes-empty-state"
      className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-3 shadow-sm"
    >
      <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-slate-100 text-slate-500 mx-auto">
        <Inbox className="w-5 h-5" />
      </div>
      {hasActiveFilters ? (
        <>
          <p className="text-sm font-semibold text-slate-800">
            No se encontraron changes que coincidan con los filtros activos.
          </p>
          <p className="text-xs text-slate-500">
            Prueba ajustando los filtros de repositorio, fase, origen o búsqueda.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={handleClearFilters}>
            Limpiar filtros
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm font-semibold text-slate-800">
            Aún no hay changes indexados en este proyecto.
          </p>
          <p className="text-xs text-slate-500">
            Cuando <span className="font-mono">npf-watcher</span> sincronice los repositorios del
            workspace, aparecerán listados aquí.
          </p>
        </>
      )}
    </div>
  );

  return (
    <div data-container="changes-view" className="space-y-6">
      <div
        data-container="changes-header"
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center space-x-3">
          <Link
            to={`/projects/${encodedProjectKey}`}
            className="p-2 rounded-lg hover:bg-slate-200 transition text-slate-500"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Catálogo de Changes & Cobertura OpenSpec
            </h1>
            <p className="text-xs text-slate-500">
              Proyecto <span className="font-mono font-semibold text-slate-700">{projectKey}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleRefreshAll()}
            disabled={catalogQuery.isFetching || kpisQuery.isFetching}
            className="flex items-center space-x-1.5 text-xs"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                catalogQuery.isFetching || kpisQuery.isFetching ? 'animate-spin' : ''
              }`}
            />
            <span>Refrescar</span>
          </Button>
          <Link to={`/projects/${encodedProjectKey}/repositories`}>
            <Button variant="outline" size="sm" className="flex items-center space-x-1.5 text-xs">
              <GitBranch className="w-3.5 h-3.5" />
              <span>Mapa de Repositorios</span>
            </Button>
          </Link>
          <div
            data-container="changes-tabs"
            className="flex flex-wrap rounded-md bg-slate-100 p-0.5 text-xs font-medium"
          >
            <button
              type="button"
              onClick={() => setActiveSubTab('changes')}
              className={`px-3 py-1.5 rounded transition ${
                activeSubTab === 'changes'
                  ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                  : 'text-slate-600'
              }`}
            >
              Catálogo de Changes ({kpisQuery.total ?? total})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('matrix')}
              className={`px-3 py-1.5 rounded transition ${
                activeSubTab === 'matrix'
                  ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                  : 'text-slate-600'
              }`}
            >
              Mapa de Repositorios ({repositories.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('graph')}
              className={`px-3 py-1.5 rounded transition ${
                activeSubTab === 'graph'
                  ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                  : 'text-slate-600'
              }`}
            >
              Grafo de Datos
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('constitution')}
              className={`px-3 py-1.5 rounded transition ${
                activeSubTab === 'constitution'
                  ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                  : 'text-slate-600'
              }`}
            >
              Constitución
            </button>
          </div>
        </div>
      </div>

      {/* Real Catalog KPIs */}
      <div
        data-container="changes-kpis"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
      >
        <Card className="p-4 border border-slate-200 bg-white shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Changes Totales
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {kpisQuery.isLoading ? '…' : kpiValue(kpisQuery.total)}
          </div>
        </Card>

        <Card className="p-4 border border-indigo-200 bg-indigo-50/40 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
            En Ejecución (APPLYING)
          </div>
          <div className="mt-1 text-2xl font-bold text-indigo-800 tabular-nums">
            {kpisQuery.isLoading ? '…' : kpiValue(kpisQuery.applying)}
          </div>
        </Card>

        <Card className="p-4 border border-emerald-200 bg-emerald-50/40 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
            Listos (READY)
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-800 tabular-nums">
            {kpisQuery.isLoading ? '…' : kpiValue(kpisQuery.ready)}
          </div>
        </Card>

        <Card className="p-4 border border-amber-200 bg-amber-50/40 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
            Sin Agrupar
          </div>
          <div className="mt-1 text-2xl font-bold text-amber-900 tabular-nums">
            {kpisQuery.isLoading ? '…' : kpiValue(kpisQuery.ungrouped)}
          </div>
        </Card>

        <Card className="p-4 border border-slate-200 bg-white shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Cobertura OpenSpec
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {kpisQuery.isLoading
              ? '…'
              : kpisQuery.coveragePct !== null
                ? `${kpisQuery.coveragePct}%`
                : '—'}
          </div>
          {!kpisQuery.isLoading && (
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {kpisQuery.syncedRepositories}/{kpisQuery.totalRepositories} repos sincronizados
            </div>
          )}
        </Card>
      </div>

      {/* Read-only RBAC / Archived Banner */}
      {showReadOnlyBanner && activeSubTab === 'changes' && (
        <div
          data-container="changes-readonly-banner"
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700"
        >
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>{readOnlyMessage}</span>
        </div>
      )}

      {activeSubTab === 'changes' ? (
        catalogQuery.isLoading ? (
          <div data-container="changes-loading-state" className="space-y-3 animate-pulse">
            <div className="h-14 rounded-xl bg-slate-200/70" />
            <div className="h-72 rounded-xl bg-slate-200/60" />
            <div className="h-12 rounded-xl bg-slate-200/50" />
          </div>
        ) : catalogQuery.isError ? (
          <div
            data-container="changes-error-state"
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-8 text-center space-y-3"
          >
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-red-100 text-red-600 mx-auto">
              <AlertCircle className="w-5 h-5" />
            </div>
            <p className="text-sm font-medium text-red-800">
              {mapChangesLoadError(catalogQuery.error)}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleRefreshAll()}
            >
              Reintentar
            </Button>
          </div>
        ) : (
          <UngroupedChangesTable
            projectKey={projectKey}
            changes={changes}
            total={total}
            limit={limit}
            offset={offset}
            repositories={repositories}
            selectedRepository={selectedRepository}
            selectedPhase={selectedPhase}
            selectedOrigin={selectedOrigin}
            onlyUngrouped={onlyUngrouped}
            searchInput={searchInput}
            hasActiveFilters={hasActiveFilters}
            onRepositoryChange={(value) => {
              setSelectedRepository(value);
              setOffset(0);
            }}
            onPhaseChange={(value) => {
              setSelectedPhase(value);
              setOffset(0);
            }}
            onOriginChange={(value) => {
              setSelectedOrigin(value);
              setOffset(0);
            }}
            onToggleOnlyUngrouped={(value) => {
              setOnlyUngrouped(value);
              setOffset(0);
            }}
            onSearchInputChange={setSearchInput}
            onClearFilters={handleClearFilters}
            onPageChange={setOffset}
            selectedIds={selectedIds}
            onSelectedIdsChange={setSelectedIds}
            onGroupSelected={(ids) => {
              if (!canGroup) return;
              setSelectedIds(ids);
              setIsGroupDialogOpen(true);
            }}
            onQuickPreview={(ch) => setPreviewChange(ch)}
            canGroup={canGroup}
            isFetching={catalogQuery.isFetching}
            emptyState={emptyStateNode}
          />
        )
      ) : activeSubTab === 'matrix' ? (
        <ProjectRepositoryMatrix
          repositories={repositories}
          constitutionRepositoryId={project?.constitution_repository_id}
          onSetConstitutionRepository={handleSetConstitutionRepository}
        />
      ) : activeSubTab === 'graph' ? (
        <ProjectRepositoryGraph projectKey={projectKey} repositories={repositories} />
      ) : (
        <ProjectConstitutionView
          projectKey={projectKey}
          onGoToRepositories={() => setActiveSubTab('matrix')}
        />
      )}

      {/* Quick Preview Sheet sharing ChangeInspectPanel */}
      <Sheet
        open={Boolean(activePreviewChange)}
        onClose={() => setPreviewChange(null)}
        containerName="change-inspect-sheet"
        title={
          activePreviewChange
            ? `${activePreviewChange.key ? `${activePreviewChange.key} — ` : ''}${
                activePreviewChange.change_slug
              }`
            : 'Detalle del Change'
        }
      >
        {activePreviewChange && (
          <ChangeInspectPanel
            projectKey={projectKey}
            change={activePreviewChange}
            canReviewArtifacts={canReviewArtifacts}
            isArchived={isArchived}
            embeddedInSheet
          />
        )}
      </Sheet>

      <GroupIntoStoryDialog
        open={isGroupDialogOpen}
        onClose={() => setIsGroupDialogOpen(false)}
        projectKey={projectKey}
        selectedChangeIds={selectedIds}
        selectedChanges={selectedChanges}
        existingStories={stories}
        epics={epics}
        onSuccess={handleGroupSuccess}
      />
    </div>
  );
};
