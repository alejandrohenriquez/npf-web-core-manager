import React from 'react';
import { HelpCircle, Plus, RotateCcw, Search, Tag } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Epic, ProjectRepository, StoryPriority } from '../../types';

export interface BoardFilterToolbarProps {
  epics: Epic[];
  repositories: ProjectRepository[];
  selectedEpic: string;
  onSelectEpic: (epic: string) => void;
  selectedRepo: string;
  onSelectRepo: (repo: string) => void;
  selectedPriority: StoryPriority | '';
  onSelectPriority: (priority: StoryPriority | '') => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  externalRefQuery: string;
  onExternalRefChange: (ref: string) => void;
  hasOpenQuestionsOnly: boolean;
  onHasOpenQuestionsChange: (value: boolean) => void;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onNewStoryClick: () => void;
  canCreate: boolean;
  createDisabledReason?: string;
}

const EXTERNAL_REF_TOOLTIP =
  'Envía external_ref al backend (limit=500) y aplica respaldo local case-insensitive sobre story.external_refs mientras npf-svc-core-manager incorpora el filtro SQL JSONB.';

export const BoardFilterToolbar: React.FC<BoardFilterToolbarProps> = ({
  epics,
  repositories,
  selectedEpic,
  onSelectEpic,
  selectedRepo,
  onSelectRepo,
  selectedPriority,
  onSelectPriority,
  searchQuery,
  onSearchChange,
  externalRefQuery,
  onExternalRefChange,
  hasOpenQuestionsOnly,
  onHasOpenQuestionsChange,
  hasActiveFilters,
  onClearFilters,
  onNewStoryClick,
  canCreate,
  createDisabledReason,
}) => {
  return (
    <div
      data-container="board-filter-toolbar"
      className="flex flex-wrap items-center justify-between gap-3 p-4 bg-white rounded-lg border border-slate-200 shadow-sm mb-6"
    >
      <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
        {/* Search Input (q) */}
        <div className="relative w-56">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
          <Input
            aria-label="Buscar historias por clave o título"
            placeholder="Buscar clave o título..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-9 text-xs h-9"
          />
        </div>

        {/* External Reference Filter (external_ref) */}
        <div className="relative w-48" title={EXTERNAL_REF_TOOLTIP}>
          <Tag className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400 pointer-events-none" />
          <Input
            aria-label="Filtrar por referencia externa"
            placeholder="Ref. externa (HU-, RF-...)"
            value={externalRefQuery}
            onChange={(e) => onExternalRefChange(e.target.value)}
            title={EXTERNAL_REF_TOOLTIP}
            className="pl-8 text-xs h-9 font-mono"
          />
        </div>

        {/* Epic Filter */}
        <select
          aria-label="Filtrar por épica"
          value={selectedEpic}
          onChange={(e) => onSelectEpic(e.target.value)}
          className="h-9 max-w-[200px] rounded-md border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Todas las Épicas</option>
          {epics.map((epic) => (
            <option key={epic.id} value={epic.key}>
              {epic.key}: {epic.title}
            </option>
          ))}
        </select>

        {/* Repository Filter */}
        <select
          aria-label="Filtrar por repositorio"
          value={selectedRepo}
          onChange={(e) => onSelectRepo(e.target.value)}
          className="h-9 max-w-[220px] rounded-md border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Todos los Repositorios</option>
          {repositories.map((repo) => (
            <option key={repo.id} value={repo.name}>
              {repo.name} ({repo.repo_type})
            </option>
          ))}
        </select>

        {/* Priority Filter */}
        <select
          aria-label="Filtrar por prioridad"
          value={selectedPriority}
          onChange={(e) => onSelectPriority(e.target.value as StoryPriority | '')}
          className="h-9 rounded-md border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Todas las Prioridades</option>
          <option value="CRITICAL">P0 · CRITICAL</option>
          <option value="HIGH">P1 · HIGH</option>
          <option value="MEDIUM">P2 · MEDIUM</option>
          <option value="LOW">P3 · LOW</option>
        </select>

        {/* Open Questions Toggle */}
        <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-300 bg-slate-50/70 text-xs text-slate-700 cursor-pointer hover:bg-slate-100 transition select-none">
          <input
            type="checkbox"
            checked={hasOpenQuestionsOnly}
            onChange={(e) => onHasOpenQuestionsChange(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <HelpCircle className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
          <span className="whitespace-nowrap">Solo con preguntas abiertas</span>
        </label>

        {/* Clear Filters */}
        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClearFilters}
            className="h-9 text-xs text-slate-600 hover:text-slate-900 flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Limpiar filtros</span>
          </Button>
        )}
      </div>

      <span title={!canCreate ? createDisabledReason : undefined} className="flex-shrink-0">
        <Button
          type="button"
          onClick={onNewStoryClick}
          disabled={!canCreate}
          title={!canCreate ? createDisabledReason : undefined}
          variant="primary"
          size="sm"
          className="flex items-center space-x-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Nueva Historia</span>
        </Button>
      </span>
    </div>
  );
};
