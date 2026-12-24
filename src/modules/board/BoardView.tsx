import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Ban,
  FolderOpen,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/dialog';
import { Input, Textarea } from '../../components/ui/input';
import { useStoriesBoardQuery } from '../../hooks/useStoriesBoardQuery';
import { useUserProfileQuery } from '../../hooks/useUserProfileQuery';
import { projectsService } from '../../services/projectsService';
import { DEFAULT_BOARD_STORIES_LIMIT, storiesService } from '../../services/storiesService';
import { StoriesListParams, Story, StoryPriority } from '../../types';
import { StoryDetailSheet } from '../stories/StoryDetailSheet';
import { BoardFilterToolbar } from './BoardFilterToolbar';
import { BoardKanbanView } from './BoardKanbanView';
import {
  KANBAN_PIPELINE_COLUMNS,
  canCreateStoryForProject,
  filterStoriesByExternalRef,
  mapCreateStoryError,
  mapStoriesLoadError,
  parseExternalRefsInput,
  resolveStoryPipelineStage,
} from './boardFormatters';

const TEXT_FILTER_DEBOUNCE_MS = 250;

export interface BoardViewProps {
  projectKey: string;
}

export const BoardView: React.FC<BoardViewProps> = ({ projectKey }) => {
  const encodedProjectKey = encodeURIComponent(projectKey);
  const queryClient = useQueryClient();

  // Filter states
  const [selectedEpic, setSelectedEpic] = useState('');
  const [selectedRepo, setSelectedRepo] = useState('');
  const [selectedPriority, setSelectedPriority] = useState<StoryPriority | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [externalRefInput, setExternalRefInput] = useState('');
  const [debouncedExternalRef, setDebouncedExternalRef] = useState('');
  const [hasOpenQuestionsOnly, setHasOpenQuestionsOnly] = useState(false);

  // Sheet & Dialog states
  const [selectedStory, setSelectedStory] = useState<Story | null>(null);
  const [isNewStoryOpen, setIsNewStoryOpen] = useState(false);

  // Form states for new story
  const [storyTitle, setStoryTitle] = useState('');
  const [storyDesc, setStoryDesc] = useState('');
  const [storyCriteria, setStoryCriteria] = useState('');
  const [storyPriority, setStoryPriority] = useState<StoryPriority>('MEDIUM');
  const [storyEpic, setStoryEpic] = useState('');
  const [storyExternalRefs, setStoryExternalRefs] = useState('');
  const [storyTargets, setStoryTargets] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQ(searchInput.trim());
    }, TEXT_FILTER_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedExternalRef(externalRefInput.trim());
    }, TEXT_FILTER_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [externalRefInput]);

  const projectQuery = useQuery({
    queryKey: ['project', projectKey],
    queryFn: () => projectsService.getProject(projectKey),
    enabled: Boolean(projectKey),
  });

  const epicsQuery = useQuery({
    queryKey: ['epics', projectKey],
    queryFn: () => projectsService.getEpics(projectKey),
    enabled: Boolean(projectKey),
  });

  const repositoriesQuery = useQuery({
    queryKey: ['repositories', projectKey],
    queryFn: () => projectsService.getRepositories(projectKey),
    enabled: Boolean(projectKey),
  });

  const profileQuery = useUserProfileQuery();

  /**
   * Decisión ratificada `send_all_plus_client_external_ref_guard`
   * (b150376c-df7a-4f1f-9ac0-ec4bea500eb8):
   * Enviamos los 6 filtros (`q`, `epic_ref`, `repository_name`, `priority`,
   * `external_ref`, `has_open_questions`) junto con `limit=500`.
   * Deuda pendiente en `npf-svc-core-manager`: implementar `external_ref` en SQL JSONB
   * (`app/api.py:2054`) y mover `has_open_questions` antes de `COUNT`/`LIMIT`/`OFFSET`.
   */
  const queryParams = useMemo<StoriesListParams>(() => {
    const params: StoriesListParams = {
      limit: DEFAULT_BOARD_STORIES_LIMIT,
    };
    if (debouncedQ) params.q = debouncedQ;
    if (selectedEpic) params.epic_ref = selectedEpic;
    if (selectedRepo) params.repository_name = selectedRepo;
    if (selectedPriority) params.priority = selectedPriority;
    if (debouncedExternalRef) params.external_ref = debouncedExternalRef;
    if (hasOpenQuestionsOnly) params.has_open_questions = true;
    return params;
  }, [
    debouncedQ,
    selectedEpic,
    selectedRepo,
    selectedPriority,
    debouncedExternalRef,
    hasOpenQuestionsOnly,
  ]);

  const storiesQuery = useStoriesBoardQuery(projectKey, queryParams);

  const project = projectQuery.data;
  const epics = epicsQuery.data ?? [];
  const repositories = repositoriesQuery.data ?? [];
  const rawStories = storiesQuery.data ?? [];

  // Respaldo local explícito exclusivo para `external_ref` (match case-insensitive sobre story.external_refs)
  const visibleStories = useMemo(
    () => filterStoriesByExternalRef(rawStories, debouncedExternalRef),
    [rawStories, debouncedExternalRef],
  );

  const { boardStories, cancelledCount } = useMemo(() => {
    const active: Story[] = [];
    let cancelled = 0;
    for (const story of visibleStories) {
      if (resolveStoryPipelineStage(story) === 'CANCELLED') {
        cancelled += 1;
      } else {
        active.push(story);
      }
    }
    return { boardStories: active, cancelledCount: cancelled };
  }, [visibleStories]);

  // RBAC fail-closed & ARCHIVED project guard ([S2])
  const isArchived = project?.status === 'ARCHIVED';
  const hasCreateRole = canCreateStoryForProject(
    profileQuery.data,
    profileQuery.isError,
    projectKey,
  );
  const canCreate = !isArchived && !profileQuery.isLoading && hasCreateRole;

  const readOnlyReason = useMemo<string | null>(() => {
    if (isArchived) {
      return 'Este proyecto está archivado en modo solo lectura. No es posible crear nuevas historias.';
    }
    if (profileQuery.isLoading) {
      return 'Verificando permisos de usuario. Mientras tanto el tablero permanece en modo solo lectura.';
    }
    if (profileQuery.isError || !profileQuery.data) {
      return 'No se pudo verificar tu perfil de permisos. Por seguridad, la creación de historias está deshabilitada.';
    }
    if (!hasCreateRole) {
      return 'Tu rol actual es de solo lectura en este proyecto (se requiere DEVELOPER o superior para crear historias).';
    }
    return null;
  }, [isArchived, profileQuery.isLoading, profileQuery.isError, profileQuery.data, hasCreateRole]);

  const hasActiveFilters = Boolean(
    searchInput.trim() ||
      externalRefInput.trim() ||
      selectedEpic ||
      selectedRepo ||
      selectedPriority ||
      hasOpenQuestionsOnly,
  );

  const hasActiveQueryFilters = Boolean(
    debouncedQ ||
      debouncedExternalRef ||
      selectedEpic ||
      selectedRepo ||
      selectedPriority ||
      hasOpenQuestionsOnly,
  );

  const resetNewStoryForm = () => {
    setStoryTitle('');
    setStoryDesc('');
    setStoryCriteria('');
    setStoryPriority('MEDIUM');
    setStoryEpic('');
    setStoryExternalRefs('');
    setStoryTargets([]);
    setCreateError(null);
    setIsSubmitting(false);
  };

  const handleOpenNewStory = () => {
    if (!canCreate) return;
    resetNewStoryForm();
    setIsNewStoryOpen(true);
  };

  const handleCloseNewStory = () => {
    if (isSubmitting) return;
    resetNewStoryForm();
    setIsNewStoryOpen(false);
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setDebouncedQ('');
    setExternalRefInput('');
    setDebouncedExternalRef('');
    setSelectedEpic('');
    setSelectedRepo('');
    setSelectedPriority('');
    setHasOpenQuestionsOnly(false);
  };

  const handleCreateStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate || isSubmitting) return;

    const trimmedTitle = storyTitle.trim();
    if (!trimmedTitle) {
      setCreateError('El título de la historia es obligatorio.');
      return;
    }

    setIsSubmitting(true);
    setCreateError(null);

    try {
      const parsedRefs = parseExternalRefsInput(storyExternalRefs);
      await storiesService.createStory(projectKey, {
        title: trimmedTitle,
        description: storyDesc.trim() || undefined,
        acceptance_criteria: storyCriteria.trim() || undefined,
        priority: storyPriority,
        epic_ref: storyEpic || undefined,
        external_refs: parsedRefs.length > 0 ? parsedRefs : [],
        target_repositories: storyTargets,
      });
      await queryClient.invalidateQueries({ queryKey: ['stories', projectKey] });
      resetNewStoryForm();
      setIsNewStoryOpen(false);
    } catch (err) {
      setCreateError(mapCreateStoryError(err));
      setIsSubmitting(false);
    }
  };

  return (
    <div data-container="board-view" className="space-y-6">
      <div data-container="board-header" className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <Link
            to={`/projects/${encodedProjectKey}`}
            className="p-2 rounded-lg hover:bg-slate-200 transition text-slate-500"
            aria-label="Volver al cockpit del proyecto"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100">
                {projectKey}
              </span>
              <h1 className="text-xl font-bold text-slate-900">{project?.name || projectKey}</h1>
              {cancelledCount > 0 && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200"
                  title="Las historias canceladas se excluyen de las 7 columnas activas del pipeline."
                >
                  <Ban className="w-3 h-3 text-slate-400" />
                  <span>
                    {cancelledCount}{' '}
                    {cancelledCount === 1
                      ? 'cancelada fuera del tablero'
                      : 'canceladas fuera del tablero'}
                  </span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Tablero Kanban de Historias Transversales
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <Link to={`/projects/${encodedProjectKey}`}>
            <Button variant="outline" size="sm" className="flex items-center space-x-1.5 text-xs">
              <Activity className="w-4 h-4" />
              <span>Dashboard Operativo</span>
            </Button>
          </Link>
          <Link to={`/projects/${encodedProjectKey}/changes`}>
            <Button variant="outline" size="sm" className="flex items-center space-x-1.5 text-xs">
              <Layers className="w-4 h-4" />
              <span>Ver Changes Sin Agrupar & Repos</span>
            </Button>
          </Link>
        </div>
      </div>

      {readOnlyReason && (
        <div
          data-container="board-readonly-banner"
          role="status"
          className="flex items-center gap-2.5 px-4 py-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900"
        >
          <Lock className="w-4 h-4 text-amber-700 flex-shrink-0" />
          <span>{readOnlyReason}</span>
        </div>
      )}

      <BoardFilterToolbar
        epics={epics}
        repositories={repositories}
        selectedEpic={selectedEpic}
        onSelectEpic={setSelectedEpic}
        selectedRepo={selectedRepo}
        onSelectRepo={setSelectedRepo}
        selectedPriority={selectedPriority}
        onSelectPriority={setSelectedPriority}
        searchQuery={searchInput}
        onSearchChange={setSearchInput}
        externalRefQuery={externalRefInput}
        onExternalRefChange={setExternalRefInput}
        hasOpenQuestionsOnly={hasOpenQuestionsOnly}
        onHasOpenQuestionsChange={setHasOpenQuestionsOnly}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={handleClearFilters}
        onNewStoryClick={handleOpenNewStory}
        canCreate={canCreate}
        createDisabledReason={readOnlyReason ?? undefined}
      />

      {storiesQuery.isLoading ? (
        <div data-container="board-loading-state" className="overflow-x-auto pb-4" aria-busy="true">
          <div className="grid grid-cols-7 min-w-[1680px] gap-3 items-start">
            {KANBAN_PIPELINE_COLUMNS.map((col) => (
              <div
                key={col.id}
                className="flex flex-col rounded-xl bg-slate-100/70 p-3 min-h-[420px] border border-slate-200 animate-pulse"
              >
                <div className={`flex items-center justify-between pb-2.5 mb-3 border-b-2 ${col.borderClass}`}>
                  <div className="h-3.5 w-20 bg-slate-200 rounded" />
                  <div className="h-5 w-6 bg-slate-200 rounded-full" />
                </div>
                <div className="space-y-3">
                  <div className="h-28 bg-white rounded-lg border border-slate-200" />
                  <div className="h-24 bg-white rounded-lg border border-slate-200" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : storiesQuery.isError ? (
        <div
          data-container="board-error-state"
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50/70 p-8 text-center space-y-3"
        >
          <AlertCircle className="w-8 h-8 text-red-600 mx-auto" />
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-red-900">Error al cargar el tablero Kanban</h2>
            <p className="text-xs text-red-700">{mapStoriesLoadError(storiesQuery.error)}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => storiesQuery.refetch()}
            className="inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reintentar</span>
          </Button>
        </div>
      ) : visibleStories.length === 0 ? (
        <div
          data-container="board-empty-state"
          className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3"
        >
          <FolderOpen className="w-8 h-8 text-slate-400 mx-auto" />
          {hasActiveQueryFilters ? (
            <>
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-slate-800">
                  Sin historias que coincidan con los filtros
                </h2>
                <p className="text-xs text-slate-500">
                  Ajusta o limpia los filtros activos para ver las historias del proyecto.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Limpiar filtros</span>
              </Button>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-slate-800">
                  Aún no hay historias en este tablero
                </h2>
                <p className="text-xs text-slate-500">
                  Crea la primera historia transversal para planificar y coordinar cambios en los repositorios.
                </p>
              </div>
              {canCreate && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleOpenNewStory}
                  className="inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Nueva Historia</span>
                </Button>
              )}
            </>
          )}
        </div>
      ) : (
        <BoardKanbanView
          stories={boardStories}
          onStoryClick={(story) => setSelectedStory(story)}
        />
      )}

      {/* Story Detail Drawer */}
      <StoryDetailSheet
        open={Boolean(selectedStory)}
        onClose={() => setSelectedStory(null)}
        story={selectedStory}
      />

      {/* New Story Dialog */}
      <Dialog
        open={isNewStoryOpen}
        onClose={handleCloseNewStory}
        title="Crear Historia de Usuario"
        containerName="new-story-dialog"
      >
        <form onSubmit={handleCreateStory} className="space-y-4">
          {createError && (
            <div
              data-container="board-new-story-error"
              role="alert"
              className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              <span>{createError}</span>
            </div>
          )}

          <div>
            <label htmlFor="new-story-title" className="block text-xs font-semibold text-slate-700 mb-1">
              Título
            </label>
            <Input
              id="new-story-title"
              placeholder="Como [rol] quiero [acción] para [beneficio]..."
              value={storyTitle}
              onChange={(e) => setStoryTitle(e.target.value)}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-story-epic" className="block text-xs font-semibold text-slate-700 mb-1">
                Épica (Opcional)
              </label>
              <select
                id="new-story-epic"
                value={storyEpic}
                onChange={(e) => setStoryEpic(e.target.value)}
                disabled={isSubmitting}
                className="w-full h-9 rounded-md border border-slate-300 bg-white px-3 py-1 text-xs shadow-sm disabled:opacity-60"
              >
                <option value="">Sin Épica</option>
                {epics.map((epic) => (
                  <option key={epic.id} value={epic.key}>
                    {epic.key}: {epic.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="new-story-priority" className="block text-xs font-semibold text-slate-700 mb-1">
                Prioridad
              </label>
              <select
                id="new-story-priority"
                value={storyPriority}
                onChange={(e) => setStoryPriority(e.target.value as StoryPriority)}
                disabled={isSubmitting}
                className="w-full h-9 rounded-md border border-slate-300 bg-white px-3 py-1 text-xs shadow-sm disabled:opacity-60"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="new-story-external-refs" className="block text-xs font-semibold text-slate-700 mb-1">
              Referencias externas (Opcional, separadas por coma)
            </label>
            <Input
              id="new-story-external-refs"
              placeholder="HU-030, RF-014"
              value={storyExternalRefs}
              onChange={(e) => setStoryExternalRefs(e.target.value)}
              disabled={isSubmitting}
              className="font-mono text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Repositorios Afectados</label>
            <div className="max-h-32 overflow-y-auto space-y-1.5 p-2 rounded-md border border-slate-200 bg-slate-50">
              {repositories.length === 0 ? (
                <p className="text-[11px] text-slate-400 px-1 py-1">
                  No hay repositorios registrados en este proyecto.
                </p>
              ) : (
                repositories.map((repo) => {
                  const checked = storyTargets.includes(repo.name);
                  return (
                    <label
                      key={repo.id}
                      className="flex items-center space-x-2 text-xs text-slate-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isSubmitting}
                        onChange={() => {
                          if (checked) {
                            setStoryTargets(storyTargets.filter((n) => n !== repo.name));
                          } else {
                            setStoryTargets([...storyTargets, repo.name]);
                          }
                        }}
                        className="rounded text-indigo-600"
                      />
                      <span className="font-mono">{repo.name}</span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div>
            <label htmlFor="new-story-desc" className="block text-xs font-semibold text-slate-700 mb-1">
              Descripción (Opcional)
            </label>
            <Textarea
              id="new-story-desc"
              placeholder="Contexto funcional breve de la historia..."
              value={storyDesc}
              onChange={(e) => setStoryDesc(e.target.value)}
              disabled={isSubmitting}
              rows={2}
            />
          </div>

          <div>
            <label htmlFor="new-story-criteria" className="block text-xs font-semibold text-slate-700 mb-1">
              Criterios de Aceptación (Gherkin/Markdown)
            </label>
            <Textarea
              id="new-story-criteria"
              placeholder="Given ... When ... Then ..."
              value={storyCriteria}
              onChange={(e) => setStoryCriteria(e.target.value)}
              disabled={isSubmitting}
              rows={3}
            />
          </div>

          <div className="flex justify-end space-x-2 pt-4 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCloseNewStory}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={isSubmitting}>
              {isSubmitting ? 'Creando...' : 'Crear Historia'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
};
