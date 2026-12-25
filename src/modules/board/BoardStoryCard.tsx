import React from 'react';
import {
  AlertTriangle,
  Archive,
  Ban,
  CheckCircle2,
  Clock,
  FileSearch,
  HelpCircle,
  Layers,
  Link2,
  PlayCircle,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { Card } from '../../components/ui/card';
import { Change, Story } from '../../types';
import { InlineReferenceText } from '../openspec/InlineReferenceText';
import { getChangePhaseMeta, getStoryPriorityMeta } from './boardFormatters';

interface BoardStoryCardProps {
  story: Story;
  onClick: () => void;
}

const MAX_VISIBLE_EXTERNAL_REFS = 3;

function renderChangePhaseIcon(phase: Change['phase']) {
  const iconClass = 'w-3 h-3 flex-shrink-0';
  switch (phase) {
    case 'ARCHIVED':
      return <Archive className={iconClass} />;
    case 'VERIFYING':
      return <ShieldCheck className={iconClass} />;
    case 'APPLYING':
      return <Zap className={iconClass} />;
    case 'READY':
      return <PlayCircle className={iconClass} />;
    case 'BLOCKED':
      return <AlertTriangle className={iconClass} />;
    case 'PLANNING':
      return <FileSearch className={iconClass} />;
    case 'CANCELLED':
      return <Ban className={iconClass} />;
    case 'PENDING':
    default:
      return <Clock className={iconClass} />;
  }
}

export const BoardStoryCard: React.FC<BoardStoryCardProps> = ({ story, onClick }) => {
  const priorityMeta = getStoryPriorityMeta(story.priority);
  const pendingDepsCount = story.pending_dependencies_count ?? 0;
  const openQuestionsCount = story.open_questions_count ?? 0;

  const externalRefs = story.external_refs ?? [];
  const visibleExternalRefs = externalRefs.slice(0, MAX_VISIBLE_EXTERNAL_REFS);
  const overflowRefsCount = Math.max(0, externalRefs.length - MAX_VISIBLE_EXTERNAL_REFS);

  const sortedChanges = [...(story.changes ?? [])].sort((a, b) => {
    const aNum = a.change_number ?? Number.MAX_SAFE_INTEGER;
    const bNum = b.change_number ?? Number.MAX_SAFE_INTEGER;
    if (aNum !== bNum) return aNum - bNum;
    return (a.key ?? a.change_slug ?? '').localeCompare(b.key ?? b.change_slug ?? '');
  });

  const activeChangesCount = sortedChanges.filter(
    (ch) => String(ch.phase ?? '').toUpperCase() !== 'CANCELLED',
  ).length;

  const tasksTotal = story.tasks_total ?? 0;
  const tasksCompleted = story.tasks_completed ?? 0;
  const safeProgressPct =
    tasksTotal > 0
      ? Math.min(
          100,
          Math.max(
            0,
            typeof story.progress_pct === 'number' && Number.isFinite(story.progress_pct)
              ? story.progress_pct
              : Math.round((tasksCompleted / tasksTotal) * 100),
          ),
        )
      : 0;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onClick();
    }
  };

  return (
    <Card
      data-container="story-card"
      role="button"
      tabIndex={0}
      aria-label={`Abrir detalle de historia ${story.key}: ${story.title}`}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className="p-3 hover:shadow-md cursor-pointer transition border-slate-200 bg-white space-y-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
    >
      {/* Header: Key + Priority Badge */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100 truncate">
          {story.key}
        </span>

        <span
          className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap flex-shrink-0 ${priorityMeta.badgeClass}`}
          title={`Prioridad: ${priorityMeta.priority}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${priorityMeta.dotClass}`} />
          {priorityMeta.label}
        </span>
      </div>

      {/* Blockers / Open Questions Row */}
      {(pendingDepsCount > 0 || openQuestionsCount > 0) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {pendingDepsCount > 0 && (
            <span
              className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-mono font-semibold"
              title={`Dependencias pendientes: ${(story.pending_dependency_keys || []).join(', ')}`}
            >
              <Link2 className="w-3 h-3 flex-shrink-0" />
              <span>{pendingDepsCount}</span>
            </span>
          )}
          {openQuestionsCount > 0 && (
            <span
              className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 font-semibold"
              title={`${openQuestionsCount} ${openQuestionsCount === 1 ? 'pregunta abierta' : 'preguntas abiertas'}`}
            >
              <HelpCircle className="w-3 h-3 flex-shrink-0" />
              <span>
                {openQuestionsCount} {openQuestionsCount === 1 ? 'pregunta abierta' : 'preguntas abiertas'}
              </span>
            </span>
          )}
        </div>
      )}

      {/* External References Chips */}
      {visibleExternalRefs.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-1"
          title={`Referencias: ${externalRefs.join(', ')}`}
        >
          {visibleExternalRefs.map((ref) => (
            <span
              key={ref}
              className="max-w-[120px] truncate font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200"
              title={ref}
            >
              {ref}
            </span>
          ))}
          {overflowRefsCount > 0 && (
            <span
              className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700"
              title={externalRefs.join(', ')}
            >
              +{overflowRefsCount}
            </span>
          )}
        </div>
      )}

      {/* Title */}
      <h4 className="text-xs font-semibold text-slate-900 leading-snug line-clamp-2">
        <InlineReferenceText text={story.title} />
      </h4>

      {/* Epic compact row */}
      {story.epic && (
        <div className="flex items-center gap-1.5 min-w-0 text-[11px] text-slate-500">
          <span
            className="w-2 h-2 rounded-full flex-shrink-0"
            style={{ backgroundColor: story.epic.color || '#6366f1' }}
          />
          <span className="truncate" title={`${story.epic.key}: ${story.epic.title}`}>
            <InlineReferenceText text={story.epic.title} />
          </span>
        </div>
      )}

      {/* Change Mini-Lanes */}
      {sortedChanges.length > 0 && (
        <div className="space-y-1 pt-1">
          {sortedChanges.map((ch) => {
            const phaseMeta = getChangePhaseMeta(ch.phase);
            const repoLabel = ch.repository_name || ch.change_slug || ch.name || 'repo';
            return (
              <div
                key={ch.id}
                className={`flex items-center justify-between gap-1.5 px-1.5 py-1 rounded border text-[10px] ${phaseMeta.rowClass}`}
                title={`${repoLabel} · ${phaseMeta.label} (${ch.tasks_completed}/${ch.tasks_total})`}
              >
                <span className="font-mono text-slate-700 truncate min-w-0">{repoLabel}</span>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <span
                    className={`inline-flex items-center gap-0.5 px-1 py-0.5 rounded border font-semibold whitespace-nowrap ${phaseMeta.badgeClass}`}
                  >
                    {renderChangePhaseIcon(phaseMeta.phase)}
                    <span>{phaseMeta.label}</span>
                  </span>
                  <span className="font-mono text-slate-600 tabular-nums whitespace-nowrap">
                    {ch.tasks_completed}/{ch.tasks_total}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Footer: Active changes count + aggregate task progress */}
      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1 font-mono text-slate-600 flex-shrink-0">
          <Layers className="w-3 h-3 text-slate-400" />
          <span>
            {activeChangesCount} {activeChangesCount === 1 ? 'change' : 'changes'}
          </span>
        </span>

        {tasksTotal > 0 ? (
          <div className="flex items-center gap-1.5 flex-1 min-w-0 justify-end">
            <div className="w-16 bg-slate-100 rounded-full h-1.5 overflow-hidden flex-shrink-0">
              <div
                className={`h-1.5 rounded-full ${
                  safeProgressPct === 100 ? 'bg-emerald-500' : 'bg-indigo-600'
                }`}
                style={{ width: `${safeProgressPct}%` }}
              />
            </div>
            <span className="inline-flex items-center gap-0.5 font-mono tabular-nums text-slate-600 whitespace-nowrap flex-shrink-0">
              {safeProgressPct === 100 && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
              <span>
                {tasksCompleted}/{tasksTotal} · {safeProgressPct}%
              </span>
            </span>
          </div>
        ) : (
          <span className="font-mono tabular-nums text-slate-400 flex-shrink-0">0/0</span>
        )}
      </div>
    </Card>
  );
};
