import React from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ExternalLink,
  GitBranch,
  HelpCircle,
  Kanban,
  Layers,
  Lock,
  SlidersHorizontal,
} from 'lucide-react';
import { Card } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Project } from '../../types';
import {
  formatOpenSpecCountsTooltip,
  formatOpenSpecVersion,
  getOpenSpecStatusMeta,
  resolveProjectOpenSpecStatus,
} from './openspecVersionFormatters';
import { isSafeExternalHttpUrl, normalizeStitchProjectId } from './projectValidation';

interface ProjectDashboardCardProps {
  project: Project;
  targetOpenspecVersion?: string | null;
}

function formatStitchChipLabel(repositoryName: string): string {
  const stripped = repositoryName.trim().replace(/^[a-z0-9]+-web-/i, '').replace(/^web-/i, '');
  const base = stripped || repositoryName.trim();
  return base
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export const ProjectDashboardCard: React.FC<ProjectDashboardCardProps> = ({
  project,
  targetOpenspecVersion,
}) => {
  const isArchived = project.status === 'ARCHIVED';
  const encodedKey = encodeURIComponent(project.key);
  const reposCount = project.repositories_count ?? 0;
  const syncedReposCount = project.synced_repositories_count ?? 0;
  const storiesTotal = project.stories_total_count ?? 0;
  const storiesCompleted = project.stories_completed_count ?? 0;
  const ungroupedCount = project.ungrouped_changes_count ?? 0;

  const hasStories = storiesTotal > 0;
  const hasEstimatedProgress = hasStories && project.progress_pct !== null;
  const clampedPct = hasEstimatedProgress
    ? Math.max(0, Math.min(100, project.progress_pct as number))
    : 0;
  const roundedPct = Math.round(clampedPct);
  const remainingStories = Math.max(0, storiesTotal - storiesCompleted);

  const openspecLabel = formatOpenSpecVersion(project.openspec_version);
  const openspecStatus = resolveProjectOpenSpecStatus(project);
  const openspecMeta = getOpenSpecStatusMeta(openspecStatus);
  const OpenSpecIcon = openspecMeta.icon;
  const openspecTooltip = formatOpenSpecCountsTooltip({
    upToDate: project.openspec_up_to_date_repositories_count,
    outdated: project.openspec_outdated_repositories_count,
    unknown: project.openspec_unknown_repositories_count,
    targetVersion: targetOpenspecVersion,
  });
  const unknownReposCount = project.openspec_unknown_repositories_count ?? 0;
  const unknownSuffix =
    openspecStatus === 'PARTIAL' && unknownReposCount > 0
      ? ` · ${unknownReposCount} sin verif.`
      : '';

  const safeStitchLinks = (project.stitch_repositories ?? []).flatMap((item) => {
    const rawId = item.stitch_project_id?.trim();
    const rawUrl = item.stitch_project_url?.trim();
    if (!rawId || !rawUrl) return [];
    if (!isSafeExternalHttpUrl(rawUrl)) return [];
    const normalized = normalizeStitchProjectId(rawUrl);
    if (normalized.error !== null || !normalized.url) return [];
    return [
      {
        repository_id: item.repository_id,
        repository_name: item.repository_name,
        label: formatStitchChipLabel(item.repository_name),
        url: normalized.url,
      },
    ];
  });

  return (
    <Card
      data-container="project-card"
      className={`rounded-xl p-6 flex flex-col justify-between gap-5 transition-all duration-150 ${
        isArchived
          ? 'bg-slate-50/80 border-slate-300/90 text-slate-700 hover:border-slate-400'
          : 'bg-white border-slate-200 hover:shadow-md hover:border-indigo-300'
      }`}
    >
      <div>
        {/* Card Header */}
        <div className="flex items-start justify-between gap-2 mb-4">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span
              className={`font-mono text-xs font-semibold px-2 py-0.5 rounded-md border ${
                isArchived
                  ? 'bg-slate-200/70 text-slate-700 border-slate-300'
                  : 'bg-indigo-50 text-indigo-700 border-indigo-200'
              }`}
            >
              {project.key}
            </span>
            {project.status === 'ACTIVE' && (
              <Badge variant="success" className="gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
                <span>ACTIVE</span>
              </Badge>
            )}
            {project.status === 'PAUSED' && <Badge variant="secondary">PAUSED</Badge>}
            {isArchived && (
              <Badge
                variant="outline"
                className="gap-1 border-slate-300 bg-slate-100 text-slate-600"
              >
                <Lock className="w-3 h-3" aria-hidden="true" />
                <span>ARCHIVED · Solo lectura</span>
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {project.open_questions_count > 0 && (
              <Link
                to={`/questions?project=${encodedKey}`}
                aria-label={`${project.open_questions_count} ${
                  project.open_questions_count === 1 ? 'pregunta pendiente' : 'preguntas pendientes'
                } en ${project.name}`}
              >
                <Badge
                  variant="warning"
                  className="cursor-pointer hover:bg-amber-200 flex items-center gap-1 whitespace-nowrap"
                >
                  <HelpCircle className="w-3 h-3" aria-hidden="true" />
                  <span>
                    {project.open_questions_count}{' '}
                    {project.open_questions_count === 1 ? 'pregunta' : 'preguntas'}
                  </span>
                </Badge>
              </Link>
            )}
            <Link
              to={`/projects/${encodedKey}/settings`}
              aria-label={`Configurar ${project.name}`}
              title="Configurar proyecto"
              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-slate-100 transition-colors"
            >
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Identity */}
        <div className="min-w-0">
          <h3 className={`text-lg font-semibold leading-snug ${isArchived ? 'text-slate-700' : 'text-slate-900'}`}>
            {project.name}
          </h3>
          {project.workspace_path ? (
            <p
              className="font-mono text-xs text-slate-500 mt-0.5 truncate"
              title={project.workspace_path}
            >
              {project.workspace_path}
            </p>
          ) : isArchived ? (
            <p className="text-xs italic text-slate-500 mt-0.5">Workspace desvinculado</p>
          ) : null}
        </div>

        {/* Compact Metrics */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-4 pt-4 border-t border-slate-100 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <GitBranch
              className={`w-3.5 h-3.5 shrink-0 ${isArchived ? 'text-slate-500' : 'text-indigo-600'}`}
              aria-hidden="true"
            />
            <span>
              {reposCount} {reposCount === 1 ? 'repositorio' : 'repositorios'}
              {reposCount > 0 && syncedReposCount !== reposCount
                ? ` (${syncedReposCount} sinc.)`
                : ''}
            </span>
          </span>
          {ungroupedCount > 0 && (
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <Layers className="w-3.5 h-3.5 shrink-0 text-slate-500" aria-hidden="true" />
              <span>{ungroupedCount} sin agrupar</span>
            </span>
          )}
        </div>

        {/* Real Stitch Links from stitch_repositories */}
        {safeStitchLinks.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-3 border-t border-slate-100">
            <span className="text-[11px] font-medium text-slate-500 mr-0.5">Stitch:</span>
            {safeStitchLinks.map((item) => (
              <a
                key={item.repository_id}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                title={item.repository_name}
                aria-label={`Abrir ${item.repository_name} en Stitch`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/80 hover:bg-indigo-100 text-[11px] font-semibold transition-colors"
              >
                <span>{item.label}</span>
                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
              </a>
            ))}
          </div>
        )}

        {/* Stories Progress (3 explicit states) */}
        <div className="mt-4">
          {!hasStories ? (
            <div className="rounded-lg border border-slate-200/80 bg-slate-50 px-3.5 py-3 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-600 min-w-0">
                <span className="font-medium text-slate-700">Sin historias definidas</span>
                {ungroupedCount > 0 && (
                  <span className="text-slate-500"> · {ungroupedCount} changes en historial</span>
                )}
              </div>
              <Link to={`/projects/${encodedKey}/changes`} className="shrink-0">
                <Button variant="outline" size="sm" className="text-xs bg-white whitespace-nowrap">
                  Organizar Historias
                </Button>
              </Link>
            </div>
          ) : !hasEstimatedProgress ? (
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-600">Progreso de historias</span>
                <span className="font-mono text-slate-800">
                  {storiesCompleted} / {storiesTotal}
                </span>
              </div>
              <div
                className="w-full h-2 rounded-full bg-slate-100 overflow-hidden"
                role="progressbar"
                aria-label={`Progreso de historias de ${project.name}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={0}
              >
                <div className="h-full bg-slate-300 rounded-full" style={{ width: '0%' }} />
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">Sin tareas estimadas</p>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-600">Progreso de historias</span>
                <span className="font-mono text-slate-900">
                  {storiesCompleted} / {storiesTotal} ({roundedPct}%)
                </span>
              </div>
              <div
                className="w-full h-2 rounded-full bg-slate-100 overflow-hidden"
                role="progressbar"
                aria-label={`Progreso de historias de ${project.name}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={roundedPct}
              >
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isArchived ? 'bg-slate-400' : 'bg-indigo-600'
                  }`}
                  style={{ width: `${clampedPct}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">
                {storiesCompleted} completadas · {remainingStories} en curso/pendientes
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Footer Navigation + OpenSpec Version */}
      <div className="pt-4 border-t border-slate-100 flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2">
          <Link
            to={`/projects/${encodedKey}`}
            className="min-w-0 inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-slate-100/80 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-xs font-medium transition-colors"
          >
            <Activity className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Cockpit</span>
          </Link>
          <Link
            to={`/projects/${encodedKey}/kanban`}
            className="min-w-0 inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-slate-100/80 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-xs font-medium transition-colors"
          >
            <Kanban className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Kanban</span>
          </Link>
          <Link
            to={`/projects/${encodedKey}/changes`}
            className="min-w-0 inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-slate-100/80 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-xs font-medium transition-colors"
          >
            <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Changes</span>
          </Link>
        </div>

        <div className="flex items-center justify-between gap-2 font-mono text-xs text-slate-500">
          <span>OpenSpec</span>
          <span
            data-container="openspec-version-status-badge"
            title={openspecTooltip}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${openspecMeta.badgeClass}`}
          >
            <OpenSpecIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>
              {openspecLabel ? `${openspecLabel} · ${openspecMeta.label}` : openspecMeta.label}
              {unknownSuffix}
            </span>
          </span>
        </div>
      </div>
    </Card>
  );
};
