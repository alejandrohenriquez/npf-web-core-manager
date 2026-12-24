import React from 'react';
import { Link } from 'react-router-dom';
import { Change, ProjectRepository } from '../../types';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Layers,
  Search,
  X,
} from 'lucide-react';
import {
  CHANGE_ORIGINS,
  CHANGE_PHASES,
  formatRelativePulse,
  getChangeInspectPath,
  getOriginBadgeMeta,
  getPhaseBadgeMeta,
  getReviewSummaryMeta,
} from './changeFormatters';

export interface UngroupedChangesTableProps {
  projectKey: string;
  changes: Change[];
  total: number;
  limit: number;
  offset: number;
  repositories: ProjectRepository[];
  selectedRepository: string;
  selectedPhase: Change['phase'] | '';
  selectedOrigin: Change['origin'] | '';
  onlyUngrouped: boolean;
  searchInput: string;
  hasActiveFilters: boolean;
  onRepositoryChange: (value: string) => void;
  onPhaseChange: (value: Change['phase'] | '') => void;
  onOriginChange: (value: Change['origin'] | '') => void;
  onToggleOnlyUngrouped: (onlyUngrouped: boolean) => void;
  onSearchInputChange: (value: string) => void;
  onClearFilters: () => void;
  onPageChange: (nextOffset: number) => void;
  selectedIds: string[];
  onSelectedIdsChange: (ids: string[]) => void;
  onGroupSelected: (selectedIds: string[]) => void;
  onQuickPreview?: (change: Change) => void;
  canGroup: boolean;
  isFetching?: boolean;
  emptyState?: React.ReactNode;
}

export const UngroupedChangesTable: React.FC<UngroupedChangesTableProps> = ({
  projectKey,
  changes,
  total,
  limit,
  offset,
  repositories,
  selectedRepository,
  selectedPhase,
  selectedOrigin,
  onlyUngrouped,
  searchInput,
  hasActiveFilters,
  onRepositoryChange,
  onPhaseChange,
  onOriginChange,
  onToggleOnlyUngrouped,
  onSearchInputChange,
  onClearFilters,
  onPageChange,
  selectedIds,
  onSelectedIdsChange,
  onGroupSelected,
  onQuickPreview,
  canGroup,
  isFetching = false,
  emptyState,
}) => {
  const allVisibleSelected =
    changes.length > 0 && changes.every((ch) => selectedIds.includes(ch.id));

  const toggleSelectAll = () => {
    if (!canGroup) return;
    if (allVisibleSelected) {
      const visibleSet = new Set(changes.map((c) => c.id));
      onSelectedIdsChange(selectedIds.filter((id) => !visibleSet.has(id)));
    } else {
      const next = new Set(selectedIds);
      for (const ch of changes) {
        next.add(ch.id);
      }
      onSelectedIdsChange(Array.from(next));
    }
  };

  const toggleSelectOne = (id: string) => {
    if (!canGroup) return;
    if (selectedIds.includes(id)) {
      onSelectedIdsChange(selectedIds.filter((item) => item !== id));
    } else {
      onSelectedIdsChange([...selectedIds, id]);
    }
  };

  const rangeStart = total === 0 || changes.length === 0 ? 0 : offset + 1;
  const rangeEnd = total === 0 || changes.length === 0 ? 0 : Math.min(total, offset + changes.length);
  const canGoPrev = offset > 0 && !isFetching;
  const canGoNext = offset + limit < total && !isFetching;

  return (
    <div data-container="changes-catalog-table" className="space-y-4">
      {/* Filter Toolbar */}
      <div
        data-container="changes-filter-toolbar"
        className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-md bg-slate-100 p-0.5 text-xs font-medium h-8">
              <button
                type="button"
                onClick={() => onToggleOnlyUngrouped(false)}
                className={`px-3 h-7 rounded transition whitespace-nowrap ${
                  !onlyUngrouped
                    ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                    : 'text-slate-600'
                }`}
              >
                Todos los Changes
              </button>
              <button
                type="button"
                onClick={() => onToggleOnlyUngrouped(true)}
                className={`px-3 h-7 rounded transition whitespace-nowrap ${
                  onlyUngrouped
                    ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                    : 'text-slate-600'
                }`}
              >
                Solo sin agrupar
              </button>
            </div>

            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <Input
                aria-label="Buscar changes"
                placeholder="Buscar por clave, slug o carpeta..."
                value={searchInput}
                onChange={(e) => onSearchInputChange(e.target.value)}
                className="pl-8 h-8 text-xs"
              />
            </div>

            <select
              aria-label="Filtrar por repositorio"
              value={selectedRepository}
              onChange={(e) => onRepositoryChange(e.target.value)}
              className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-700 shadow-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Todos los repositorios</option>
              {repositories.map((repo) => (
                <option key={repo.id} value={repo.name}>
                  {repo.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por fase"
              value={selectedPhase}
              onChange={(e) => onPhaseChange(e.target.value as Change['phase'] | '')}
              className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-700 shadow-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Todas las fases</option>
              {CHANGE_PHASES.map((phase) => (
                <option key={phase} value={phase}>
                  {phase}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por origen"
              value={selectedOrigin}
              onChange={(e) => onOriginChange(e.target.value as Change['origin'] | '')}
              className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-700 shadow-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Todos los orígenes</option>
              {CHANGE_ORIGINS.map((origin) => (
                <option key={origin} value={origin}>
                  {origin}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClearFilters}
                className="h-8 px-2.5 text-xs inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>Limpiar filtros</span>
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {canGroup && selectedIds.length > 0 && (
              <Button
                type="button"
                onClick={() => onGroupSelected(selectedIds)}
                variant="primary"
                size="sm"
                className="inline-flex items-center gap-1.5 whitespace-nowrap h-8"
              >
                <Layers className="w-4 h-4 shrink-0" />
                <span>Agrupar {selectedIds.length} en Historia</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      {changes.length === 0 && emptyState ? (
        emptyState
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="w-10 px-3 py-3 text-center align-middle">
                  <div className="flex items-center justify-center">
                    <input
                      type="checkbox"
                      aria-label="Seleccionar todos los changes visibles"
                      checked={allVisibleSelected}
                      disabled={!canGroup || changes.length === 0}
                      onChange={toggleSelectAll}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                    />
                  </div>
                </th>
                <th className="w-28 px-3 py-3 align-middle whitespace-nowrap">Clave</th>
                <th className="px-3 py-3 align-middle whitespace-nowrap">Repositorio / Slug</th>
                <th className="w-32 px-3 py-3 align-middle whitespace-nowrap">Origen</th>
                <th className="w-28 px-3 py-3 align-middle whitespace-nowrap">Fase</th>
                <th className="w-36 px-3 py-3 align-middle whitespace-nowrap">Revisión OpenSpec</th>
                <th className="w-20 px-3 py-3 text-center align-middle whitespace-nowrap">Tareas</th>
                <th className="w-36 px-3 py-3 align-middle whitespace-nowrap">Último pulso / sync</th>
                <th className="w-48 px-4 py-3 text-right align-middle whitespace-nowrap">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {changes.map((ch) => {
                const phaseMeta = getPhaseBadgeMeta(ch.phase);
                const originMeta = getOriginBadgeMeta(ch.origin);
                const reviewMeta = getReviewSummaryMeta(ch.artifacts_review_summary);
                const inspectPath = getChangeInspectPath(projectKey, ch);
                const pulseIso = ch.last_pulse_at || ch.synced_at;
                const isChecked = selectedIds.includes(ch.id);

                return (
                  <tr
                    key={ch.id}
                    className={`hover:bg-indigo-50/40 transition ${isChecked ? 'bg-indigo-50/30' : ''}`}
                  >
                    <td className="w-10 px-3 py-2.5 text-center align-middle">
                      <div className="flex items-center justify-center">
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar ${ch.key || ch.change_slug}`}
                          checked={isChecked}
                          disabled={!canGroup}
                          onChange={() => toggleSelectOne(ch.id)}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                        />
                      </div>
                    </td>
                    <td className="w-28 px-3 py-2.5 align-middle whitespace-nowrap font-mono text-xs">
                      {ch.key ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold border border-indigo-100 whitespace-nowrap">
                          {ch.key}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-500 whitespace-nowrap">
                          Sin asignar
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 align-middle max-w-[300px]">
                      <div
                        className="font-mono text-xs font-semibold text-slate-900 truncate"
                        title={ch.repository_name || ''}
                      >
                        {ch.repository_name || '—'}
                      </div>
                      <div
                        className="font-mono text-[11px] text-slate-600 truncate"
                        title={ch.change_slug || ch.name}
                      >
                        {ch.change_slug || ch.name}
                      </div>
                    </td>
                    <td className="w-32 px-3 py-2.5 align-middle whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border font-mono text-[10px] font-semibold whitespace-nowrap ${originMeta.badgeClass}`}
                      >
                        {originMeta.label}
                      </span>
                    </td>
                    <td className="w-28 px-3 py-2.5 align-middle whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border font-mono text-[11px] font-semibold whitespace-nowrap ${phaseMeta.badgeClass}`}
                      >
                        {phaseMeta.label}
                      </span>
                    </td>
                    <td className="w-36 px-3 py-2.5 align-middle whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap ${reviewMeta.badgeClass}`}
                        title={reviewMeta.shortLabel}
                      >
                        {reviewMeta.label}
                      </span>
                    </td>
                    <td className="w-20 px-3 py-2.5 text-center align-middle whitespace-nowrap font-mono text-xs tabular-nums">
                      <span className="inline-flex items-center justify-center px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold min-w-[44px]">
                        {ch.tasks_completed}/{ch.tasks_total}
                      </span>
                    </td>
                    <td className="w-36 px-3 py-2.5 align-middle whitespace-nowrap">
                      <div className="text-xs text-slate-700" title={pulseIso || undefined}>
                        {formatRelativePulse(pulseIso)}
                      </div>
                      {ch.last_agent_name && (
                        <div className="font-mono text-[10px] text-slate-500 truncate max-w-[140px]">
                          {ch.last_agent_name}
                        </div>
                      )}
                    </td>
                    <td className="w-48 px-4 py-2.5 text-right align-middle whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Link
                          to={inspectPath}
                          className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          <span>Inspeccionar</span>
                        </Link>
                        {onQuickPreview && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onQuickPreview(ch)}
                            title="Vista rápida"
                            aria-label={`Vista rápida ${ch.key || ch.change_slug}`}
                            className="h-7 px-2 text-xs"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Server-side Pagination */}
      <div
        data-container="changes-pagination"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 shadow-sm"
      >
        <div className="tabular-nums">
          {total === 0 ? (
            <span>0 de 0</span>
          ) : (
            <span>
              Mostrando <strong className="text-slate-900">{rangeStart}–{rangeEnd}</strong> de{' '}
              <strong className="text-slate-900">{total}</strong>
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onPageChange(Math.max(0, offset - limit))}
            disabled={!canGoPrev}
            className="h-7 px-2.5 text-xs inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Anterior</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onPageChange(offset + limit)}
            disabled={!canGoNext}
            className="h-7 px-2.5 text-xs inline-flex items-center gap-1"
          >
            <span>Siguiente</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
};
