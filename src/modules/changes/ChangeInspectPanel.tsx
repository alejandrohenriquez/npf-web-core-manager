import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Code,
  Copy,
  Eye,
  FileCode2,
  FileText,
  Layers,
  Link2,
  Lock,
  MessageSquareWarning,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { changesService } from '../../services/changesService';
import { Change, ChangeArtifact } from '../../types';
import { OpenSpecArtifactGraph, OpenSpecStageKey } from '../openspec/OpenSpecArtifactGraph';
import { SafeMarkdownContent } from '../openspec/SafeMarkdownContent';
import { InlineReferenceText } from '../openspec/InlineReferenceText';
import { ConstitutionRuleChip } from '../constitution/ConstitutionRuleTooltip';
import { StoryTaskReadOnlyList } from '../stories/StoryTaskReadOnlyList';
import { RequestArtifactChangesDialog } from './RequestArtifactChangesDialog';
import {
  classifyArtifactsByPanel,
  formatRelativePulse,
  getArtifactActionId,
  getArtifactReviewMeta,
  getChangeDependencyPath,
  getOriginBadgeMeta,
  getPhaseBadgeMeta,
  getReviewSummaryMeta,
  getStoryDetailPath,
  mapArtifactReviewError,
  normalizeChangeDependencies,
  resolveArtifactPanelStage,
} from './changeFormatters';

export interface ChangeInspectPanelProps {
  projectKey: string;
  change: Change;
  canReviewArtifacts: boolean;
  isArchived: boolean;
  readOnlyReason?: string;
  initialPanel?: OpenSpecStageKey;
  initialArtifactPath?: string;
}

interface ReviewFeedback {
  kind: 'success' | 'error';
  message: string;
}

interface ArtifactPanelCardProps {
  containerName: string;
  panelId: string;
  title: string;
  subtitle?: string;
  artifact: ChangeArtifact | null;
  canReview: boolean;
  readOnlyReason: string;
  busyArtifactId: string | null;
  onApprove: (artifact: ChangeArtifact) => Promise<void>;
  onOpenRequestChanges: (artifact: ChangeArtifact) => void;
  banner?: React.ReactNode;
  headerExtra?: React.ReactNode;
  emptyMessage: string;
}

const ArtifactPanelCard: React.FC<ArtifactPanelCardProps> = ({
  containerName,
  panelId,
  title,
  subtitle,
  artifact,
  canReview,
  readOnlyReason,
  busyArtifactId,
  onApprove,
  onOpenRequestChanges,
  banner,
  headerExtra,
  emptyMessage,
}) => {
  const [viewMode, setViewMode] = useState<'rendered' | 'raw'>('rendered');
  const [copied, setCopied] = useState(false);

  const reviewMeta = getArtifactReviewMeta(artifact);
  const actionId = artifact ? getArtifactActionId(artifact) : null;
  const isBusy = Boolean(actionId && busyArtifactId === actionId);
  const isApprovedFresh = artifact?.review_status === 'APPROVED' && !reviewMeta.isStale;
  const lineCount = artifact?.content ? artifact.content.split('\n').length : 0;

  const handleCopy = async () => {
    if (!artifact?.content) return;
    await navigator.clipboard.writeText(artifact.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section
      id={panelId}
      data-container={containerName}
      className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm scroll-mt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-50 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">{title}</h3>
              {headerExtra}
            </div>
            {(subtitle || artifact?.rel_path) && (
              <p className="font-mono text-[11px] text-slate-500 truncate">
                {artifact?.rel_path || subtitle}
                {artifact ? ` · ${lineCount} líneas · SHA: ${artifact.source_sha256.slice(0, 8)}` : ''}
              </p>
            )}
          </div>
        </div>

        {artifact && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-md bg-slate-200/70 p-0.5 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setViewMode('rendered')}
                className={`px-2 py-0.5 rounded flex items-center gap-1 transition ${
                  viewMode === 'rendered' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>Vista</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('raw')}
                className={`px-2 py-0.5 rounded flex items-center gap-1 transition ${
                  viewMode === 'raw' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <Code className="w-3 h-3" />
                <span>Markdown</span>
              </button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopy}
              className="h-7 px-2 text-xs"
              title={`Copiar ${artifact.rel_path}`}
            >
              <Copy className="w-3.5 h-3.5 mr-1" />
              <span>{copied ? 'Copiado' : 'Copiar'}</span>
            </Button>

            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${reviewMeta.badgeClass}`}
            >
              {reviewMeta.status === 'APPROVED' && <ShieldCheck className="w-3 h-3" />}
              {(reviewMeta.status === 'STALE' || reviewMeta.status === 'NEEDS_CHANGES') && (
                <AlertTriangle className="w-3 h-3" />
              )}
              <span>{reviewMeta.label}</span>
            </span>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onApprove(artifact)}
              disabled={!canReview || isBusy || isApprovedFresh}
              title={!canReview ? readOnlyReason : undefined}
              className="h-7 text-xs"
            >
              <Check className="w-3.5 h-3.5 mr-1" />
              <span>
                {isBusy ? 'Aprobando...' : isApprovedFresh ? 'Aprobado' : 'Validar y aprobar'}
              </span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenRequestChanges(artifact)}
              disabled={!canReview || isBusy}
              title={!canReview ? readOnlyReason : undefined}
              className="h-7 text-xs border-amber-300 text-amber-800 hover:bg-amber-50 disabled:text-slate-400 disabled:border-slate-200"
            >
              <MessageSquareWarning className="w-3.5 h-3.5 mr-1" />
              <span>Solicitar cambios</span>
            </Button>
          </div>
        )}
      </div>

      {banner}

      {artifact && reviewMeta.isStale && (
        <div
          data-container="artifact-stale-banner"
          className="flex items-center gap-2 px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-900"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Modificado tras aprobación:</strong> el artefacto cambió desde la última
            aprobación. Vuelve a validar y aprobar para actualizar el sello auditable.
          </span>
        </div>
      )}

      {artifact && (reviewMeta.actorText || reviewMeta.sourceMeta || reviewMeta.reason) && (
        <div className="px-4 py-2 bg-slate-50/70 border-b border-slate-200 text-xs space-y-1">
          {(reviewMeta.actorText || reviewMeta.sourceMeta) && (
            <div className="flex flex-wrap items-center gap-2 text-slate-600">
              {reviewMeta.actorText && (
                <span className="font-medium text-slate-800">{reviewMeta.actorText}</span>
              )}
              {reviewMeta.sourceMeta && (
                <span
                  data-container="artifact-approval-source-badge"
                  className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold ${reviewMeta.sourceMeta.badgeClass}`}
                >
                  {reviewMeta.sourceMeta.label}
                </span>
              )}
              {reviewMeta.actorTimestamp && (
                <span className="font-mono text-[11px] text-slate-500">
                  · {formatRelativePulse(reviewMeta.actorTimestamp)}
                </span>
              )}
            </div>
          )}
          {reviewMeta.reason && (
            <div className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-red-800">
              <span className="font-semibold">Motivo:</span> {reviewMeta.reason}
            </div>
          )}
        </div>
      )}

      <div className="p-5">
        {!artifact ? (
          <div className="text-xs text-slate-500 italic">{emptyMessage}</div>
        ) : artifact.content ? (
          viewMode === 'raw' || artifact.rel_path.endsWith('.yaml') ? (
            <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto leading-relaxed whitespace-pre-wrap">
              {artifact.content}
            </pre>
          ) : (
            <SafeMarkdownContent content={artifact.content} />
          )
        ) : (
          <div className="text-xs text-slate-400 italic">
            Archivo vacío o sin contenido indexado.
          </div>
        )}
      </div>
    </section>
  );
};

export const ChangeInspectPanel: React.FC<ChangeInspectPanelProps> = ({
  projectKey,
  change,
  canReviewArtifacts,
  isArchived,
  readOnlyReason,
  initialPanel,
  initialArtifactPath,
}) => {
  const queryClient = useQueryClient();
  const [selectedSpecPath, setSelectedSpecPath] = useState<string>(initialArtifactPath || '');
  const [activeStage, setActiveStage] = useState<OpenSpecStageKey | null>(
    initialPanel || resolveArtifactPanelStage(initialArtifactPath) || 'proposal',
  );
  const [busyArtifactId, setBusyArtifactId] = useState<string | null>(null);
  const [requestTarget, setRequestTarget] = useState<ChangeArtifact | null>(null);
  const [feedback, setFeedback] = useState<ReviewFeedback | null>(null);

  const classified = useMemo(
    () => classifyArtifactsByPanel(change.artifacts || []),
    [change.artifacts],
  );
  const changeDeps = useMemo(() => normalizeChangeDependencies(change), [change]);

  useEffect(() => {
    const normalizedInitial = initialArtifactPath?.replace(/\\/g, '/').trim();
    if (normalizedInitial) {
      const matchedSpec = classified.specs.find(
        (item) => item.rel_path.replace(/\\/g, '/') === normalizedInitial,
      );
      if (matchedSpec) {
        setSelectedSpecPath(matchedSpec.rel_path);
      }
    }
    const targetStage = initialPanel || resolveArtifactPanelStage(normalizedInitial);
    if (targetStage) {
      setActiveStage(targetStage);
      const el = document.getElementById(`panel-${targetStage}`);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [change.id, initialPanel, initialArtifactPath, classified.specs]);

  const activeSpec = useMemo(() => {
    if (classified.specs.length === 0) return null;
    return (
      classified.specs.find((item) => item.rel_path === selectedSpecPath) ||
      classified.specs[0]
    );
  }, [classified.specs, selectedSpecPath]);

  const effectiveSpecsCount =
    typeof change.specs_count === 'number' && change.specs_count > 0
      ? change.specs_count
      : classified.specs.length;

  const canReview = Boolean(canReviewArtifacts) && !isArchived;
  const effectiveReadOnlyReason =
    readOnlyReason ||
    (isArchived
      ? 'Proyecto archivado en modo solo lectura: no se admiten aprobaciones ni solicitudes de cambios.'
      : 'Modo solo lectura: se requiere rol ARCHITECT, OWNER o administrador del sistema para revisar artefactos.');

  const invalidateRelated = async () => {
    const keys: ReadonlyArray<readonly string[]> = [
      ['change_detail'],
      ['changes', projectKey],
      ['stories', projectKey],
      ['story'],
      ['project_dashboard', projectKey],
    ];
    await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  };

  const changeRef = change.key || change.id;

  const handleApproveArtifact = async (artifact: ChangeArtifact) => {
    if (!canReview) return;
    const actionId = getArtifactActionId(artifact);
    setBusyArtifactId(actionId);
    setFeedback(null);
    try {
      await changesService.approveArtifact(changeRef, actionId);
      await invalidateRelated();
      setFeedback({
        kind: 'success',
        message: `Artefacto ${artifact.rel_path} validado y aprobado.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: mapArtifactReviewError(err),
      });
    } finally {
      setBusyArtifactId(null);
    }
  };

  const handleRequestChangesSubmit = async (reason: string) => {
    if (!requestTarget || !canReview) return;
    const actionId = getArtifactActionId(requestTarget);
    setBusyArtifactId(actionId);
    setFeedback(null);
    try {
      await changesService.requestArtifactChanges(changeRef, actionId, { reason });
      await invalidateRelated();
      setFeedback({
        kind: 'success',
        message: `Cambios solicitados en ${requestTarget.rel_path}.`,
      });
    } finally {
      setBusyArtifactId(null);
    }
  };

  const handleSelectStage = (stage: OpenSpecStageKey) => {
    setActiveStage(stage);
    const el = document.getElementById(`panel-${stage}`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const phaseMeta = getPhaseBadgeMeta(change.phase);
  const originMeta = getOriginBadgeMeta(change.origin);
  const summaryMeta = getReviewSummaryMeta(change.artifacts_review_summary);
  const pulseIso = change.last_pulse_at || change.synced_at;

  const isDesignPending =
    !classified.design ||
    classified.design.review_status === 'UNREVIEWED' ||
    (change.artifact_status?.design || '').toLowerCase() === 'pending';

  const normalizedArtifactStatus: Record<string, string> = {
    ...(change.artifact_status || {}),
  };
  if (isDesignPending && !normalizedArtifactStatus.design) {
    normalizedArtifactStatus.design = 'pending';
  }

  const designBanner = !classified.design ? (
    <div className="flex items-center gap-2 px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900">
      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
      <span>
        <strong>Pendiente de sincronización:</strong> aún no existe un archivo{' '}
        <span className="font-mono">design.md</span> indexado para este Change.
      </span>
    </div>
  ) : isDesignPending ? (
    <div className="flex items-center gap-2 px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900">
      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
      <span>
        <strong>Diseño pendiente de aprobación:</strong> revisa el borrador técnico de{' '}
        <span className="font-mono">design.md</span> antes de habilitar la implementación.
      </span>
    </div>
  ) : undefined;

  const content = (
    <div className="space-y-5">
      {/* Context Summary Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {change.key && (
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-600 text-white">
                  {change.key}
                </span>
              )}
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded border font-mono text-[11px] font-semibold ${phaseMeta.badgeClass}`}
              >
                {phaseMeta.label}
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${originMeta.badgeClass}`}
              >
                {originMeta.label}
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold ${summaryMeta.badgeClass}`}
              >
                {summaryMeta.label}
              </span>
              {change.openspec_version && (
                <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] text-slate-700">
                  OpenSpec {change.openspec_version}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-900">
                <Layers className="w-3.5 h-3.5 text-indigo-600" />
                {change.repository_name || 'repositorio'}
              </span>
              <span className="text-slate-300">/</span>
              <span className="font-mono text-slate-700">{change.change_slug || change.name}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {change.epic_key && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-medium">
                  <span className="font-mono font-bold">{change.epic_key}</span>
                  {change.epic_title && (
                    <span>
                      · <InlineReferenceText text={change.epic_title} />
                    </span>
                  )}
                </span>
              )}
              {change.story_key ? (
                <Link
                  to={getStoryDetailPath(projectKey, change.story_key)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 font-medium transition"
                >
                  <span>Detalle Historia {change.story_key}</span>
                  {change.story_title && (
                    <span className="text-indigo-500 hidden sm:inline truncate max-w-[260px]">
                      — {change.story_title}
                    </span>
                  )}
                </Link>
              ) : (
                <span className="text-xs text-slate-500 italic">Sin historia asignada</span>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:items-end gap-1.5 text-xs text-slate-600">
            {change.last_agent_name && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-800">
                <Bot className="w-3.5 h-3.5 text-indigo-600" />
                <span>{change.last_agent_name}</span>
              </div>
            )}
            <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500" title={pulseIso || undefined}>
              <Clock className="w-3.5 h-3.5" />
              <span>Último pulso: {formatRelativePulse(pulseIso)}</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              Sync: <span className="font-semibold text-slate-700">{change.sync_state}</span>
            </div>
          </div>
        </div>

        {change.cited_principles && change.cited_principles.length > 0 && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 mr-1">
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              <span>Principios citados:</span>
            </span>
            {change.cited_principles.map((principle) => (
              <ConstitutionRuleChip
                key={principle}
                code={principle}
                label={principle}
                projectKey={projectKey}
              />
            ))}
          </div>
        )}
      </div>

      {/* RBAC / Archived Read-Only Banner */}
      {!canReview && (
        <div
          data-container="change-inspect-readonly-banner"
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700"
        >
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>{effectiveReadOnlyReason}</span>
        </div>
      )}

      {/* Review Feedback Banner */}
      {feedback && (
        <div
          data-container="change-inspect-review-feedback"
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs ${
            feedback.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.kind === 'success' ? (
              <ShieldCheck className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-semibold underline opacity-80 hover:opacity-100"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Read-Only Change Dependencies Panel (NPF-38 / NPF-43.2) */}
      <section
        data-container="change-dependencies-panel"
        aria-label="Dependencias de Change"
        className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-50 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Link2 className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900">Dependencias de Change</h3>
            {changeDeps.total > 0 && (
              <span className="font-mono text-[11px] font-semibold text-slate-600">
                {changeDeps.closedCount}/{changeDeps.total} cerradas
              </span>
            )}
          </div>
          {changeDeps.pendingCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
              <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>
                {changeDeps.pendingCount}{' '}
                {changeDeps.pendingCount === 1 ? 'pendiente' : 'pendientes'}
              </span>
            </span>
          ) : changeDeps.total > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Todas cerradas</span>
            </span>
          ) : null}
        </div>

        <div className="p-4">
          {changeDeps.items.length === 0 ? (
            <p className="text-xs text-slate-500 italic">
              Sin dependencias de Change registradas.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {changeDeps.items.map((dep) => {
                const displayLabel = dep.key || dep.ref;
                const depPhaseMeta = dep.phase ? getPhaseBadgeMeta(dep.phase) : null;
                return (
                  <li
                    key={dep.ref}
                    className="py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <Link
                        to={getChangeDependencyPath(projectKey, dep.ref)}
                        className="font-mono text-xs font-semibold text-indigo-700 hover:underline break-all"
                      >
                        {displayLabel}
                      </Link>
                      {dep.change_slug && dep.change_slug !== displayLabel && (
                        <span className="font-mono text-[11px] text-slate-500 break-all">
                          {dep.change_slug}
                        </span>
                      )}
                      {dep.repository_name && (
                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">
                          {dep.repository_name}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {depPhaseMeta && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${depPhaseMeta.badgeClass}`}
                        >
                          {depPhaseMeta.label}
                        </span>
                      )}
                      {dep.is_closed ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>Cerrada</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>Pendiente</span>
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Interactive Artifact Graph */}
      <OpenSpecArtifactGraph
        artifactStatus={normalizedArtifactStatus}
        skipSpecs={change.skip_specs}
        activeStage={activeStage}
        onSelectStage={handleSelectStage}
      />

      {/* Panel 1: Proposal */}
      <ArtifactPanelCard
        containerName="openspec-proposal-panel"
        panelId="panel-proposal"
        title="Propuesta (proposal.md)"
        artifact={classified.proposal}
        canReview={canReview}
        readOnlyReason={effectiveReadOnlyReason}
        busyArtifactId={busyArtifactId}
        onApprove={handleApproveArtifact}
        onOpenRequestChanges={setRequestTarget}
        emptyMessage="No se ha indexado proposal.md para este Change."
      />

      {/* Panel 2: Design */}
      <ArtifactPanelCard
        containerName="openspec-design-panel"
        panelId="panel-design"
        title="Diseño Técnico (design.md)"
        artifact={classified.design}
        canReview={canReview}
        readOnlyReason={effectiveReadOnlyReason}
        busyArtifactId={busyArtifactId}
        onApprove={handleApproveArtifact}
        onOpenRequestChanges={setRequestTarget}
        banner={designBanner}
        emptyMessage="El documento design.md aún no ha sido generado o sincronizado por npf-watcher."
      />

      {/* Panel 3: Specs */}
      <ArtifactPanelCard
        containerName="openspec-spec-panel"
        panelId="panel-specs"
        title="Especificaciones Delta (specs/)"
        subtitle={activeSpec?.rel_path}
        artifact={activeSpec}
        canReview={canReview}
        readOnlyReason={effectiveReadOnlyReason}
        busyArtifactId={busyArtifactId}
        onApprove={handleApproveArtifact}
        onOpenRequestChanges={setRequestTarget}
        headerExtra={
          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold">
            {effectiveSpecsCount} {effectiveSpecsCount === 1 ? 'Spec' : 'Specs'}
          </span>
        }
        banner={
          classified.specs.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 px-4 py-2 bg-slate-50/80 border-b border-slate-200">
              {classified.specs.map((spec) => {
                const isSelected = activeSpec?.rel_path === spec.rel_path;
                return (
                  <button
                    key={spec.rel_path}
                    type="button"
                    onClick={() => setSelectedSpecPath(spec.rel_path)}
                    className={`px-2.5 py-1 rounded-md text-xs font-mono border transition flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-600 font-semibold shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300 hover:text-indigo-700'
                    }`}
                  >
                    <FileCode2 className="w-3.5 h-3.5 opacity-80" />
                    <span>{spec.rel_path}</span>
                  </button>
                );
              })}
            </div>
          ) : undefined
        }
        emptyMessage={
          change.skip_specs
            ? 'Este Change declara skip_specs: true (sin delta specs requeridas).'
            : 'No se han indexado especificaciones bajo specs/ para este Change.'
        }
      />

      {/* Panel 4: Tasks Checklist */}
      <div id="panel-tasks" className="scroll-mt-4">
        <StoryTaskReadOnlyList
          tasks={change.tasks || []}
          artifacts={change.artifacts || []}
          change={change}
          syncedAt={change.synced_at}
          onOpenArtifactInTab={(relPath) => {
            if (relPath.includes('proposal')) {
              handleSelectStage('proposal');
            } else if (relPath.includes('design')) {
              handleSelectStage('design');
            } else if (relPath.includes('spec')) {
              setSelectedSpecPath(relPath);
              handleSelectStage('specs');
            }
          }}
        />
      </div>

      {/* Extra artifacts (e.g. .openspec.yaml) */}
      {classified.extras.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2 shadow-sm">
          <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Otros archivos indexados ({classified.extras.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {classified.extras.map((extra) => (
              <span
                key={extra.rel_path}
                className="font-mono text-xs px-2.5 py-1 rounded bg-slate-100 border border-slate-200 text-slate-700"
                title={`SHA-256: ${extra.source_sha256}`}
              >
                {extra.rel_path} ({extra.source_sha256.slice(0, 8)})
              </span>
            ))}
          </div>
        </div>
      )}

      <RequestArtifactChangesDialog
        open={Boolean(requestTarget)}
        onClose={() => setRequestTarget(null)}
        artifactLabel={requestTarget?.rel_path || ''}
        onSubmit={handleRequestChangesSubmit}
      />
    </div>
  );

  return <div data-container="change-inspect-sheet">{content}</div>;
};
