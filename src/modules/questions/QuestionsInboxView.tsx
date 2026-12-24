import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  FolderOpen,
  Inbox,
  Lock,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { useProjectsPageQuery } from '../../hooks/useProjectsListQuery';
import {
  useQuestionsInboxQuery,
  useQuestionsSummaryQuery,
} from '../../hooks/useQuestionsInboxQuery';
import { useUserProfileQuery } from '../../hooks/useUserProfileQuery';
import { projectsService } from '../../services/projectsService';
import {
  Project,
  QuestionPhase,
  QuestionStatusFilter,
  QuestionSummaryResponse,
} from '../../types';
import { Button } from '../../components/ui/button';
import { QuestionInboxList } from './QuestionInboxList';
import {
  canAnswerQuestionForProject,
  filterQuestionsLocally,
  getQuestionProjectPath,
  mapQuestionsLoadError,
  parseQuestionStatusFilter,
} from './questionFormatters';

const SEARCH_DEBOUNCE_MS = 250;

const EMPTY_SUMMARY: QuestionSummaryResponse = {
  ALL: 0,
  OPEN: 0,
  ANSWERED: 0,
  APPLIED: 0,
  DISMISSED: 0,
};

export const QuestionsInboxView: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedProjectKey = (searchParams.get('project') ?? '').trim();
  const statusFilter = parseQuestionStatusFilter(searchParams.get('status'));

  const [selectedRepositoryName, setSelectedRepositoryName] = useState('');
  const [phaseFilter, setPhaseFilter] = useState<'ALL' | QuestionPhase>('ALL');
  const [onlyBlocking, setOnlyBlocking] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const previousProjectRef = useRef(selectedProjectKey);
  useEffect(() => {
    if (previousProjectRef.current !== selectedProjectKey) {
      previousProjectRef.current = selectedProjectKey;
      setSelectedRepositoryName('');
    }
  }, [selectedProjectKey]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const updateUrlParams = (nextProjectKey: string, nextStatus: QuestionStatusFilter) => {
    const nextParams = new URLSearchParams(searchParams);
    if (nextProjectKey.trim()) {
      nextParams.set('project', nextProjectKey.trim());
    } else {
      nextParams.delete('project');
    }
    nextParams.set('status', nextStatus);
    setSearchParams(nextParams, { replace: true });
  };

  const profileQuery = useUserProfileQuery();
  const projectsQuery = useProjectsPageQuery({ limit: 200 });

  const repositoriesQuery = useQuery({
    queryKey: ['repositories', selectedProjectKey, 'options'],
    queryFn: () => projectsService.getRepositories(selectedProjectKey),
    enabled: Boolean(selectedProjectKey),
  });

  const scopeParams = useMemo(
    () => ({
      project_key: selectedProjectKey || undefined,
      repository_name: selectedRepositoryName || undefined,
      is_blocking: onlyBlocking ? true : undefined,
    }),
    [selectedProjectKey, selectedRepositoryName, onlyBlocking],
  );

  const listParams = useMemo(
    () => ({
      status: statusFilter,
      ...scopeParams,
    }),
    [statusFilter, scopeParams],
  );

  const questionsQuery = useQuestionsInboxQuery(listParams);
  const summaryQuery = useQuestionsSummaryQuery(scopeParams);

  const projects = projectsQuery.data?.items ?? [];
  const projectStatusByKey = useMemo(() => {
    const map = new Map<string, Project>();
    for (const project of projects) {
      map.set(project.key.trim().toUpperCase(), project);
    }
    return map;
  }, [projects]);

  const projectOptions = useMemo(
    () => projects.map((project) => ({ key: project.key, name: project.name })),
    [projects],
  );

  const selectedProject = selectedProjectKey
    ? projectStatusByKey.get(selectedProjectKey.toUpperCase())
    : undefined;
  const isSelectedProjectArchived = selectedProject?.status === 'ARCHIVED';

  const rawQuestions = questionsQuery.data ?? [];
  const summary = summaryQuery.data ?? EMPTY_SUMMARY;

  const repositoryOptions = useMemo(() => {
    const names = new Set<string>();
    if (selectedProjectKey) {
      for (const repo of repositoriesQuery.data ?? []) {
        if (repo.name?.trim()) names.add(repo.name.trim());
      }
    } else {
      for (const question of rawQuestions) {
        if (question.repository_name?.trim()) names.add(question.repository_name.trim());
      }
    }
    if (selectedRepositoryName.trim()) {
      names.add(selectedRepositoryName.trim());
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [selectedProjectKey, repositoriesQuery.data, rawQuestions, selectedRepositoryName]);

  const filteredQuestions = useMemo(
    () =>
      filterQuestionsLocally(rawQuestions, {
        phase: phaseFilter,
        q: debouncedSearch,
      }),
    [rawQuestions, phaseFilter, debouncedSearch],
  );

  const hasLocalFilters = phaseFilter !== 'ALL' || debouncedSearch.length > 0;
  const hasExplicitFilters = Boolean(
    selectedProjectKey ||
      selectedRepositoryName ||
      phaseFilter !== 'ALL' ||
      onlyBlocking ||
      debouncedSearch,
  );
  const isFilteredEmpty =
    hasExplicitFilters || (statusFilter !== 'ALL' && summary.ALL > 0);

  const canAnswerSelectedProject =
    !profileQuery.isLoading &&
    canAnswerQuestionForProject(
      profileQuery.data,
      profileQuery.isError,
      selectedProjectKey || null,
    );

  const showReadonlyBanner =
    profileQuery.isError ||
    (Boolean(selectedProjectKey) &&
      (isSelectedProjectArchived || (!profileQuery.isLoading && !canAnswerSelectedProject)));

  const readonlyMessage = profileQuery.isError
    ? 'No se pudo verificar tu perfil de permisos. La bandeja está en modo solo lectura por seguridad.'
    : isSelectedProjectArchived
      ? `El proyecto ${selectedProjectKey} está archivado en modo solo lectura. No se permiten respuestas ni descartes.`
      : `Tu usuario no tiene rol ARCHITECT u OWNER en ${selectedProjectKey}. La bandeja se muestra en modo solo lectura.`;

  const handleProjectChange = (nextProjectKey: string) => {
    setSelectedRepositoryName('');
    updateUrlParams(nextProjectKey, statusFilter);
  };

  const handleStatusChange = (nextStatus: QuestionStatusFilter) => {
    updateUrlParams(selectedProjectKey, nextStatus);
  };

  const handleClearFilters = () => {
    setSelectedRepositoryName('');
    setPhaseFilter('ALL');
    setOnlyBlocking(false);
    setSearchInput('');
    setDebouncedSearch('');
    updateUrlParams('', 'ALL');
  };

  const handleRetry = () => {
    void questionsQuery.refetch();
    void summaryQuery.refetch();
    if (selectedProjectKey) {
      void repositoriesQuery.refetch();
    }
  };

  const emptyStateNode = (
    <div
      data-container="questions-empty-state"
      className="bg-white border border-slate-200 rounded-xl py-14 px-6 flex flex-col items-center text-center gap-3 shadow-sm"
    >
      <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center">
        {isFilteredEmpty ? <FolderOpen className="w-5 h-5" /> : <Inbox className="w-5 h-5" />}
      </div>
      <div className="space-y-1 max-w-md">
        <h2 className="text-sm font-semibold text-slate-900">
          {isFilteredEmpty
            ? 'No hay preguntas que coincidan con los filtros activos.'
            : 'No hay preguntas registradas en la bandeja.'}
        </h2>
        <p className="text-xs text-slate-500">
          {isFilteredEmpty
            ? 'Ajusta los criterios de búsqueda, proyecto, repositorio, fase o estado para ver más resultados.'
            : 'Cuando Antigravity registre ambigüedades funcionales o arquitectónicas aparecerán aquí.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        {isFilteredEmpty ? (
          <Button type="button" variant="primary" size="sm" onClick={handleClearFilters}>
            Limpiar filtros
          </Button>
        ) : (
          <>
            <Button type="button" variant="outline" size="sm" onClick={handleRetry}>
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
              Comprobar de nuevo
            </Button>
            <Link
              to={selectedProjectKey ? getQuestionProjectPath(selectedProjectKey) : '/'}
              className="inline-flex items-center justify-center rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 transition-colors"
            >
              {selectedProjectKey ? 'Ir al Cockpit' : 'Ir al Dashboard'}
            </Link>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div data-container="questions-view" className="space-y-6">
      <div
        data-container="questions-header"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {selectedProjectKey && (
              <Link
                to={getQuestionProjectPath(selectedProjectKey)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Volver al Cockpit</span>
              </Link>
            )}
            <span className="inline-flex items-center rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
              {selectedProjectKey
                ? selectedProject
                  ? `${selectedProject.key} · ${selectedProject.name}`
                  : selectedProjectKey
                : 'Todos los proyectos'}
            </span>
            {selectedProject?.workspace_path && (
              <code className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                {selectedProject.workspace_path}
              </code>
            )}
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Bandeja Global de Preguntas Abiertas
          </h1>
          <p className="text-sm text-slate-500">
            Respuestas a ambigüedades arquitectónicas y funcionales formuladas por Antigravity.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleRetry}
          disabled={questionsQuery.isFetching || summaryQuery.isFetching}
          className="self-start sm:self-center gap-1.5"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${
              questionsQuery.isFetching || summaryQuery.isFetching ? 'animate-spin' : ''
            }`}
          />
          <span>Refrescar</span>
        </Button>
      </div>

      {showReadonlyBanner && (
        <div
          data-container="questions-readonly-banner"
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950"
        >
          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <span>{readonlyMessage}</span>
        </div>
      )}

      {questionsQuery.isError && (
        <section
          data-container="questions-error-state"
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0 mt-0.5">
              <AlertCircle className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-red-900">
                No se pudieron cargar las preguntas abiertas
              </h2>
              <p className="text-xs text-red-800 mt-0.5">
                {mapQuestionsLoadError(questionsQuery.error)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
            {selectedProjectKey && (
              <Link
                to={`/projects/${encodeURIComponent(selectedProjectKey)}/settings`}
                className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-50 transition-colors"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Configuración</span>
              </Link>
            )}
            <Button type="button" variant="danger" size="sm" onClick={handleRetry} className="gap-1.5">
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reintentar</span>
            </Button>
          </div>
        </section>
      )}

      {questionsQuery.isLoading ? (
        <div
          data-container="questions-loading-state"
          className="space-y-4"
          aria-busy="true"
          aria-label="Cargando preguntas abiertas"
        >
          <div className="h-24 rounded-xl border border-slate-200 bg-white animate-pulse" />
          <div className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />
          <div className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />
        </div>
      ) : (
        <QuestionInboxList
          questions={filteredQuestions}
          embedded={false}
          totalServerCount={rawQuestions.length}
          summary={summary}
          statusFilter={statusFilter}
          onStatusFilterChange={handleStatusChange}
          selectedProjectKey={selectedProjectKey}
          onProjectChange={handleProjectChange}
          projectOptions={projectOptions}
          selectedRepositoryName={selectedRepositoryName}
          onRepositoryChange={setSelectedRepositoryName}
          repositoryOptions={repositoryOptions}
          phaseFilter={phaseFilter}
          onPhaseChange={setPhaseFilter}
          onlyBlocking={onlyBlocking}
          onOnlyBlockingChange={setOnlyBlocking}
          searchValue={searchInput}
          onSearchChange={setSearchInput}
          onClearFilters={handleClearFilters}
          hasActiveFilters={isFilteredEmpty}
          hasLocalFilters={hasLocalFilters}
          projectStatusByKey={projectStatusByKey}
          profile={profileQuery.data}
          isProfileLoading={profileQuery.isLoading}
          isProfileError={profileQuery.isError}
          emptyState={questionsQuery.isError ? null : emptyStateNode}
        />
      )}
    </div>
  );
};
