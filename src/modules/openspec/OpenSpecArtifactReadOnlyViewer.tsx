import React, { useState, useEffect } from 'react';
import { ChangeArtifact } from '../../types';
import { Button } from '../../components/ui/button';
import {
  Check,
  AlertTriangle,
  ShieldCheck,
  Copy,
  Code,
  Eye,
  FileText,
  Lock,
  MessageSquareWarning,
  AlertCircle,
} from 'lucide-react';
import {
  formatRelativePulse,
  getArtifactActionId,
  getArtifactReviewMeta,
  mapArtifactReviewError,
} from '../changes/changeFormatters';
import { RequestArtifactChangesDialog } from '../changes/RequestArtifactChangesDialog';
import { SafeMarkdownContent } from './SafeMarkdownContent';

interface OpenSpecArtifactReadOnlyViewerProps {
  artifacts: ChangeArtifact[];
  onApproveArtifact: (artifactId: string) => Promise<void>;
  onRequestChanges?: (artifactId: string, reason: string) => Promise<void>;
  canReviewArtifacts?: boolean;
  isArchived?: boolean;
  readOnlyReason?: string;
  selectedPath?: string;
  onSelectPathChange?: (relPath: string) => void;
}

export const OpenSpecArtifactReadOnlyViewer: React.FC<OpenSpecArtifactReadOnlyViewerProps> = ({
  artifacts,
  onApproveArtifact,
  onRequestChanges,
  canReviewArtifacts = false,
  isArchived = false,
  readOnlyReason,
  selectedPath,
  onSelectPathChange,
}) => {
  const [selectedRelPath, setSelectedRelPath] = useState<string>(
    selectedPath || artifacts[0]?.rel_path || '',
  );
  const [viewMode, setViewMode] = useState<'rendered' | 'raw'>('rendered');
  const [copied, setCopied] = useState(false);
  const [approving, setApproving] = useState(false);
  const [isRequestDialogOpen, setIsRequestDialogOpen] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedPath && artifacts.some((a) => a.rel_path === selectedPath)) {
      setSelectedRelPath(selectedPath);
    } else if (artifacts.length > 0 && !artifacts.some((a) => a.rel_path === selectedRelPath)) {
      setSelectedRelPath(artifacts[0].rel_path);
    }
  }, [selectedPath, artifacts, selectedRelPath]);

  const handleSelectPath = (relPath: string) => {
    setSelectedRelPath(relPath);
    setReviewError(null);
    if (onSelectPathChange) {
      onSelectPathChange(relPath);
    }
  };

  const currentArt = artifacts.find((a) => a.rel_path === selectedRelPath) || artifacts[0];

  if (!artifacts || artifacts.length === 0) {
    return (
      <div className="py-12 text-center text-slate-400 bg-white rounded-lg border border-slate-200">
        No se han indexado archivos markdown para este Change.
      </div>
    );
  }

  const canReview = Boolean(canReviewArtifacts) && !isArchived;
  const effectiveReadOnlyReason =
    readOnlyReason ||
    (isArchived
      ? 'Proyecto archivado en modo solo lectura: no se admiten revisiones de artefactos.'
      : 'Solo lectura: se requiere rol ARCHITECT, OWNER o administrador del sistema para aprobar o solicitar cambios.');

  const handleApprove = async () => {
    if (!currentArt || !canReview) return;
    setReviewError(null);
    setApproving(true);
    try {
      await onApproveArtifact(getArtifactActionId(currentArt));
    } catch (err) {
      setReviewError(mapArtifactReviewError(err));
    } finally {
      setApproving(false);
    }
  };

  const handleRequestChangesSubmit = async (reason: string) => {
    if (!currentArt || !onRequestChanges || !canReview) return;
    setReviewError(null);
    await onRequestChanges(getArtifactActionId(currentArt), reason);
  };

  const handleCopy = async () => {
    if (!currentArt?.content) return;
    await navigator.clipboard.writeText(currentArt.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const reviewMeta = getArtifactReviewMeta(currentArt);
  const isApprovedFresh = currentArt?.review_status === 'APPROVED' && !reviewMeta.isStale;
  const lineCount = currentArt?.content ? currentArt.content.split('\n').length : 0;

  return (
    <div
      data-container="openspec-artifact-viewer"
      className="flex flex-col border border-slate-200 rounded-lg bg-white overflow-hidden shadow-sm"
    >
      {/* File Selector Tabs Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-50 border-b border-slate-200">
        <div className="flex flex-wrap gap-1.5">
          {artifacts.map((a) => {
            const isSelected = currentArt?.rel_path === a.rel_path;
            return (
              <button
                key={a.rel_path}
                type="button"
                onClick={() => handleSelectPath(a.rel_path)}
                className={`px-3 py-1.5 text-xs font-mono rounded-md transition flex items-center space-x-1.5 ${
                  isSelected
                    ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                    : 'bg-white text-slate-700 border border-slate-200 hover:border-indigo-300 hover:text-indigo-700'
                }`}
              >
                <FileText className="w-3.5 h-3.5 opacity-80" />
                <span>{a.rel_path}</span>
              </button>
            );
          })}
        </div>

        {currentArt && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono text-slate-400">
              {lineCount} líneas · SHA: {currentArt.source_sha256.slice(0, 8)}
            </span>

            <div className="flex rounded-md bg-slate-200/70 p-0.5 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setViewMode('rendered')}
                className={`px-2 py-0.5 rounded flex items-center space-x-1 transition ${
                  viewMode === 'rendered' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>Vista</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('raw')}
                className={`px-2 py-0.5 rounded flex items-center space-x-1 transition ${
                  viewMode === 'raw' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <Code className="w-3 h-3" />
                <span>Markdown</span>
              </button>
            </div>

            <Button
              type="button"
              onClick={handleCopy}
              variant="outline"
              size="sm"
              className="text-xs h-7 px-2"
              title="Copiar contenido de OpenSpec"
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
              onClick={handleApprove}
              disabled={!canReview || approving || isApprovedFresh}
              title={!canReview ? effectiveReadOnlyReason : undefined}
              variant="outline"
              size="sm"
              className="text-xs h-7"
            >
              <Check className="w-3.5 h-3.5 mr-1" />
              <span>
                {approving ? 'Aprobando...' : isApprovedFresh ? 'Aprobado' : 'Validar y aprobar'}
              </span>
            </Button>

            {onRequestChanges && (
              <Button
                type="button"
                onClick={() => setIsRequestDialogOpen(true)}
                disabled={!canReview || approving}
                title={!canReview ? effectiveReadOnlyReason : undefined}
                variant="outline"
                size="sm"
                className="text-xs h-7 border-amber-300 text-amber-800 hover:bg-amber-50 disabled:text-slate-400 disabled:border-slate-200"
              >
                <MessageSquareWarning className="w-3.5 h-3.5 mr-1" />
                <span>Solicitar cambios</span>
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Read-only RBAC / Archived banner */}
      {!canReview && (
        <div
          data-container="change-inspect-readonly-banner"
          className="flex items-center gap-2 px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-600"
        >
          <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>{effectiveReadOnlyReason}</span>
        </div>
      )}

      {/* Stale Approval Warning Banner */}
      {reviewMeta.isStale && (
        <div
          data-container="artifact-stale-banner"
          className="flex items-center gap-2 px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-900"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Modificado tras aprobación:</strong> el archivo en disco cambió desde la última
            revisión aprobada. Vuelve a validar y aprobar si el contenido es correcto.
          </span>
        </div>
      )}

      {/* Authorship, Source & Needs Changes Details */}
      {(reviewMeta.actorText || reviewMeta.sourceMeta || reviewMeta.reason) && (
        <div className="px-4 py-2 bg-slate-50/60 border-b border-slate-200 text-xs space-y-1">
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
                <span className="text-[11px] font-mono text-slate-500">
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

      {reviewError && (
        <div
          data-container="change-inspect-review-feedback"
          role="alert"
          className="flex items-center gap-2 px-4 py-2 bg-red-50 border-b border-red-200 text-xs text-red-700"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{reviewError}</span>
        </div>
      )}

      {/* Content Viewer */}
      <div className="p-6 overflow-y-auto max-h-[600px]">
        {currentArt?.content ? (
          viewMode === 'raw' || currentArt.rel_path.endsWith('.yaml') ? (
            <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto leading-relaxed whitespace-pre-wrap">
              {currentArt.content}
            </pre>
          ) : (
            <SafeMarkdownContent content={currentArt.content} />
          )
        ) : (
          <div className="text-slate-400 italic text-sm">
            Archivo vacío o sin contenido registrado.
          </div>
        )}
      </div>

      {onRequestChanges && currentArt && (
        <RequestArtifactChangesDialog
          open={isRequestDialogOpen}
          onClose={() => setIsRequestDialogOpen(false)}
          artifactLabel={currentArt.rel_path}
          onSubmit={handleRequestChangesSubmit}
        />
      )}
    </div>
  );
};
