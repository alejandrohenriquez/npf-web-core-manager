import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Layers,
  Link2,
  Loader2,
  Lock,
  Package,
  Palette,
  RefreshCw,
  X,
} from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import {
  useRepositoryDetailQuery,
  useSyncRepositoryGitHubMutation,
  useUpdateRepositoryMutation,
} from '../../hooks/useRepositoriesQuery';
import { useUserProfileQuery } from '../../hooks/useUserProfileQuery';
import { projectsService } from '../../services/projectsService';
import { Change, RepositoryPublishedArtifact } from '../../types';
import {
  formatOpenSpecVersion,
  getOpenSpecStatusMeta,
  resolveRepositoryOpenSpecStatus,
} from './openspecVersionFormatters';
import {
  isSafeExternalHttpUrl,
  normalizeStitchProjectId,
  STITCH_PROJECT_URL_MAX_LENGTH,
} from './projectValidation';
import {
  canEditRepositoryStitchForProject,
  canSyncGitHubForProject,
  formatArtifactLabel,
  formatDurationSeconds,
  formatRelativeDateTime,
  formatShortSha,
  getArtifactTypeMeta,
  getCiCheckMeta,
  getGitHubStatusMeta,
  mapGitHubSyncError,
  mapRepositoryLoadError,
  mapRepositoryStitchError,
  resolveSafeExternalUrl,
} from './repositoryFormatters';

type ChangesFilterMode = 'ALL' | 'APPLIED';

interface SyncFeedback {
  kind: 'success' | 'warning' | 'error';
  message: string;
  showSettingsLink?: boolean;
}

export interface RepositoryDetailViewProps {
  projectKey: string;
  repoRef: string;
}

function getPhaseBadgeClass(phase: Change['phase']): string {
  switch (phase) {
    case 'ARCHIVED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'VERIFYING':
      return 'bg-purple-50 text-purple-700 border-purple-200';
    case 'APPLYING':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'READY':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'BLOCKED':
      return 'bg-red-50 text-red-700 border-red-200';
    case 'CANCELLED':
      return 'bg-slate-100 text-slate-500 border-slate-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

function isSameArtifact(
  a: RepositoryPublishedArtifact,
  b?: RepositoryPublishedArtifact | null,
): boolean {
  if (!b) return false;
  if (a.id && b.id) return a.id === b.id;
  if (a.external_id && b.external_id) return a.external_id === b.external_id;
  return (
    a.artifact_type === b.artifact_type &&
    a.name === b.name &&
    (a.version ?? null) === (b.version ?? null) &&
    (a.tag_name ?? null) === (b.tag_name ?? null)
  );
}

export const RepositoryDetailView: React.FC<RepositoryDetailViewProps> = ({
  projectKey,
  repoRef,
}) => {
  const encodedProjectKey = encodeURIComponent(projectKey);
  const [changesFilter, setChangesFilter] = useState<ChangesFilterMode>('ALL');
  const [syncFeedback, setSyncFeedback] = useState<SyncFeedback | null>(null);
  const [stitchDraft, setStitchDraft] = useState('');
  const [stitchFeedback, setStitchFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const [stitchCopied, setStitchCopied] = useState(false);
  const [stitchCopyError, setStitchCopyError] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const projectQuery = useQuery({
    queryKey: ['project', projectKey],
    queryFn: () => projectsService.getProject(projectKey),
    enabled: Boolean(projectKey),
  });

  const profileQuery = useUserProfileQuery();
  const detailQuery = useRepositoryDetailQuery(projectKey, repoRef);
  const syncMutation = useSyncRepositoryGitHubMutation(projectKey, repoRef);
  const updateRepoMutation = useUpdateRepositoryMutation(projectKey);

  const project = projectQuery.data;
  const repo = detailQuery.data;

  useEffect(() => {
    setStitchDraft(repo?.stitch_project_id ?? '');
    setStitchFeedback(null);
    setStitchCopyError(null);
  }, [repo?.id, repo?.stitch_project_id]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const isArchived = project?.status === 'ARCHIVED';
  const canSyncByRole = canSyncGitHubForProject(
    profileQuery.data,
    profileQuery.isError,
    projectKey,
  );
  const canSync = !isArchived && canSyncByRole && !profileQuery.isLoading;
  const canEditStitch =
    !profileQuery.isLoading &&
    canEditRepositoryStitchForProject(
      profileQuery.data,
      profileQuery.isError,
      projectKey,
      isArchived,
    );
  const stitchDraftValidation = useMemo(
    () => normalizeStitchProjectId(stitchDraft),
    [stitchDraft],
  );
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

  const changes = repo?.changes ?? [];
  const publishedArtifacts = repo?.published_artifacts ?? [];
  const ciChecks = repo?.ci_checks ?? [];
  const activePr = repo?.active_pr ?? null;

  const appliedChangesList = useMemo(
    () => changes.filter((ch) => ch.phase === 'ARCHIVED' || ch.phase === 'VERIFYING'),
    [changes],
  );

  const visibleChanges = changesFilter === 'APPLIED' ? appliedChangesList : changes;

  const changesById = useMemo(() => {
    const map = new Map<string, Change>();
    for (const ch of changes) {
      map.set(ch.id, ch);
    }
    return map;
  }, [changes]);

  const artifactsByChangeId = useMemo(() => {
    const map = new Map<string, RepositoryPublishedArtifact>();
    for (const artifact of publishedArtifacts) {
      if (artifact.change_id && !map.has(artifact.change_id)) {
        map.set(artifact.change_id, artifact);
      }
    }
    return map;
  }, [publishedArtifacts]);

  const handleSyncRepository = async () => {
    if (!canSync || syncMutation.isPending) return;
    setSyncFeedback(null);
    try {
      const result = await syncMutation.mutateAsync({ include_packages: true });
      if (result.github_status === 'ERROR' || result.error) {
        setSyncFeedback({
          kind: 'error',
          message:
            'No se pudo completar la sincronización del repositorio con GitHub. Revisa el token y el acceso al repositorio en Configuración.',
          showSettingsLink: true,
        });
      } else {
        setSyncFeedback({
          kind: 'success',
          message: `Repositorio sincronizado: ${result.pull_requests_synced} PR(s) · ${result.ci_checks_synced} check(s) · ${result.artifacts_synced} artefacto(s).`,
        });
      }
    } catch (err) {
      const mapped = mapGitHubSyncError(err);
      setSyncFeedback({
        kind: 'error',
        message: mapped.message,
        showSettingsLink: mapped.showSettingsLink,
      });
    }
  };

  const handleCopyStitchId = async () => {
    const idToCopy = repo?.stitch_project_id?.trim();
    if (!idToCopy) return;
    setStitchCopyError(null);
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
      setStitchCopyError('El portapapeles no está disponible en este navegador.');
      return;
    }
    try {
      await navigator.clipboard.writeText(idToCopy);
      setStitchCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setStitchCopied(false), 1500);
    } catch {
      setStitchCopyError('No se pudo copiar el ID al portapapeles.');
    }
  };

  const handleSaveStitchId = async () => {
    if (!canEditStitch || updateRepoMutation.isPending) return;
    setStitchFeedback(null);
    if (stitchDraftValidation.error) {
      setStitchFeedback({ kind: 'error', message: stitchDraftValidation.error });
      return;
    }
    try {
      const updated = await updateRepoMutation.mutateAsync({
        repoRef,
        payload: { stitch_project_id: stitchDraftValidation.value },
      });
      setStitchDraft(updated.stitch_project_id ?? '');
      setStitchFeedback({
        kind: 'success',
        message: updated.stitch_project_id
          ? `Stitch Project ID actualizado (${updated.stitch_project_id}).`
          : 'Vínculo de Stitch eliminado correctamente.',
      });
    } catch (err) {
      setStitchFeedback({ kind: 'error', message: mapRepositoryStitchError(err) });
    }
  };

  const handleClearStitchId = async () => {
    if (!canEditStitch || updateRepoMutation.isPending || !repo?.stitch_project_id) return;
    setStitchFeedback(null);
    try {
      await updateRepoMutation.mutateAsync({
        repoRef,
        payload: { stitch_project_id: null },
      });
      setStitchDraft('');
      setStitchFeedback({
        kind: 'success',
        message: 'Vínculo de Stitch eliminado correctamente.',
      });
    } catch (err) {
      setStitchFeedback({ kind: 'error', message: mapRepositoryStitchError(err) });
    }
  };

  if (detailQuery.isLoading) {
    return (
      <div data-container="repository-detail" className="space-y-5">
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Cargando detalle del repositorio {repoRef}...
        </div>
      </div>
    );
  }

  if (detailQuery.isError || !repo) {
    return (
      <div data-container="repository-detail" className="space-y-5">
        <div
          data-container="repository-detail-error"
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h1 className="text-base font-bold text-red-900">
                No se pudo cargar el repositorio {repoRef}
              </h1>
              <p className="text-xs text-red-800">
                {mapRepositoryLoadError(detailQuery.error, 'el detalle del repositorio')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="primary" size="sm" onClick={() => void detailQuery.refetch()}>
              Reintentar
            </Button>
            <Link to={`/projects/${encodedProjectKey}/settings`}>
              <Button variant="outline" size="sm">
                Revisar conexión
              </Button>
            </Link>
            <Link to={`/projects/${encodedProjectKey}/repositories`}>
              <Button variant="ghost" size="sm">
                Volver a Repositorios
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const statusMeta = getGitHubStatusMeta(repo.github_status);
  const openSpecStatus = resolveRepositoryOpenSpecStatus(repo);
  const openSpecMeta = getOpenSpecStatusMeta(openSpecStatus);
  const OpenSpecIcon = openSpecMeta.icon;
  const openSpecVersion = formatOpenSpecVersion(repo.openspec_version);
  const safeRepoGithubUrl = resolveSafeExternalUrl(repo.github_url);
  const rawStitchId = repo.stitch_project_id?.trim() || null;
  const rawStitchUrl = repo.stitch_project_url?.trim() || null;
  const normalizedRepoStitchUrl = rawStitchUrl ? normalizeStitchProjectId(rawStitchUrl) : null;
  const hasUnsafeStitchUrl = Boolean(
    rawStitchUrl &&
      (!isSafeExternalHttpUrl(rawStitchUrl) ||
        !normalizedRepoStitchUrl ||
        normalizedRepoStitchUrl.error !== null),
  );
  const safeRepoStitchUrl =
    rawStitchId &&
    rawStitchUrl &&
    isSafeExternalHttpUrl(rawStitchUrl) &&
    normalizedRepoStitchUrl &&
    normalizedRepoStitchUrl.error === null
      ? normalizedRepoStitchUrl.url
      : null;
  const stitchEditRestrictionNote = isArchived
    ? 'Proyecto archivado en modo solo lectura: no se puede editar el vínculo de Stitch.'
    : profileQuery.isLoading
      ? 'Verificando permisos para editar el proyecto Stitch...'
      : profileQuery.isError
        ? 'No se pudieron verificar tus permisos. Edición de Stitch bloqueada por seguridad.'
        : !canEditStitch
          ? 'Solo lectura: se requiere rol OWNER o is_system_admin para editar el proyecto Stitch.'
          : null;
  const appliedSummary = repo.applied_changes ?? {
    total: appliedChangesList.length,
    in_main: changes.filter((ch) => ch.phase === 'ARCHIVED').length,
    in_pr: changes.filter((ch) => ch.phase === 'VERIFYING').length,
    applied_today: 0,
  };
  const shortCommitSha = formatShortSha(repo.last_commit_sha);
  const safePrUrl = activePr ? resolveSafeExternalUrl(activePr.url) : null;
  const passingChecksCount = ciChecks.filter(
    (check) => check.conclusion?.toUpperCase() === 'SUCCESS',
  ).length;
  const branchLabel =
    repo.default_branch && repo.active_branch && repo.active_branch !== repo.default_branch
      ? `${repo.default_branch} · ${repo.active_branch}`
      : repo.active_branch || repo.default_branch || null;

  return (
    <div data-container="repository-detail" className="space-y-5">
      {/* Header */}
      <div
        data-container="repository-detail-header"
        className="flex flex-wrap items-start justify-between gap-4 bg-white border border-slate-200 rounded-xl px-5 py-4 shadow-sm"
      >
        <div className="flex items-start gap-3 min-w-0">
          <Link
            to={`/projects/${encodedProjectKey}/repositories`}
            className="p-2 rounded-lg hover:bg-slate-100 transition text-slate-500 shrink-0 mt-0.5"
            aria-label="Volver al Mapa de Repositorios"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100">
                {projectKey}
              </span>
              <h1 className="text-xl font-bold font-mono text-slate-900 break-all">
                {repo.name}
              </h1>
              <Badge variant="secondary" className="font-mono text-[11px]">
                {repo.repo_type}
              </Badge>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                <span>{statusMeta.label}</span>
              </span>
              <span
                data-container="openspec-version-status-badge"
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${openSpecMeta.badgeClass}`}
              >
                <OpenSpecIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>
                  OpenSpec{openSpecVersion ? ` ${openSpecVersion}` : ''} · {openSpecMeta.label}
                </span>
              </span>
              {branchLabel && (
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[11px] text-slate-700">
                  <GitBranch className="w-3 h-3 text-slate-500" aria-hidden="true" />
                  <span>{branchLabel}</span>
                </span>
              )}
            </div>

            {repo.description && (
              <p className="text-xs text-slate-600">{repo.description}</p>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
              <span>
                {repo.specs_count} spec{repo.specs_count === 1 ? '' : 's'} vigentes
              </span>
              {safeRepoGithubUrl ? (
                <a
                  href={safeRepoGithubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-indigo-700 hover:underline"
                >
                  <span>Abrir en GitHub</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              ) : repo.github_url ? (
                <span className="font-mono text-slate-400">URL externa no segura omitida</span>
              ) : null}
              {safeRepoStitchUrl ? (
                <a
                  href={safeRepoStitchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-indigo-700 hover:underline"
                >
                  <span>Abrir en Stitch</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              ) : hasUnsafeStitchUrl ? (
                <span className="font-mono text-amber-700">URL Stitch no segura omitida</span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link to={`/projects/${encodedProjectKey}/changes`}>
            <Button variant="outline" size="sm" className="text-xs h-9 gap-1.5">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Catálogo de Changes</span>
            </Button>
          </Link>

          <Button
            variant="primary"
            size="sm"
            disabled={!canSync || syncMutation.isPending}
            onClick={() => void handleSyncRepository()}
            className="text-xs h-9 gap-1.5"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${syncMutation.isPending ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{syncMutation.isPending ? 'Sincronizando...' : 'Sincronizar GitHub'}</span>
          </Button>
        </div>
      </div>

      {/* Read-only RBAC / Archived Banner */}
      {showReadOnlyBanner && (
        <div
          data-container="repository-detail-readonly-banner"
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
          <p>{readOnlyMessage}</p>
        </div>
      )}

      {/* Sync Feedback */}
      {syncFeedback && (
        <div
          data-container="repository-detail-sync-feedback"
          role={syncFeedback.kind === 'error' ? 'alert' : 'status'}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs ${
            syncFeedback.kind === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : syncFeedback.kind === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-start gap-2">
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
                Revisar conexión
              </Link>
            )}
            <button
              type="button"
              aria-label="Cerrar aviso de sincronización"
              onClick={() => setSyncFeedback(null)}
              className="p-0.5 rounded hover:bg-black/5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* KPIs */}
      <div
        data-container="repository-detail-kpis"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3"
      >
        <Card className="p-4 border border-slate-200 bg-white shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Versión artefacto
              </div>
              {repo.latest_artifact ? (
                <div className="mt-1 flex items-center gap-2 min-w-0">
                  <span className="text-lg font-bold font-mono text-slate-900 truncate">
                    {formatArtifactLabel(repo.latest_artifact)}
                  </span>
                  <Badge
                    variant="outline"
                    className={`text-[10px] px-1.5 py-0 border shrink-0 ${getArtifactTypeMeta(repo.latest_artifact.artifact_type).badgeClass}`}
                  >
                    {getArtifactTypeMeta(repo.latest_artifact.artifact_type).label}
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
          <div className="mt-2 text-[11px] text-slate-600">
            {repo.latest_artifact?.published_at
              ? `Publicado ${formatRelativeDateTime(repo.latest_artifact.published_at)}`
              : `${publishedArtifacts.length} artefacto(s) registrado(s)`}
          </div>
        </Card>

        <Card className="p-4 border border-slate-200 bg-white shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Changes aplicados
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {appliedSummary.total}
              </div>
            </div>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-2 text-[11px] text-slate-600">
            {appliedSummary.in_main} en main · {appliedSummary.in_pr} en PR · {appliedSummary.applied_today} hoy
          </div>
        </Card>

        <Card className="p-4 border border-slate-200 bg-white shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Estado en GitHub
              </div>
              <div className="text-lg font-bold text-slate-900 mt-1 truncate">
                {activePr ? `PR #${activePr.number}` : statusMeta.label}
              </div>
            </div>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <GitPullRequest className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-2 text-[11px] text-slate-600">
            {ciChecks.length > 0
              ? `${passingChecksCount}/${ciChecks.length} checks aprobados`
              : activePr
                ? activePr.is_draft
                  ? 'Borrador'
                  : activePr.is_ready_to_merge
                    ? 'Listo para merge'
                    : activePr.state
                : 'Sin checks de CI'}
          </div>
        </Card>

        <Card className="p-4 border border-slate-200 bg-white shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Último commit
              </div>
              <div className="text-xl font-bold font-mono text-slate-900 mt-1">
                {shortCommitSha ?? '—'}
              </div>
            </div>
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
              <GitCommitHorizontal className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-2 text-[11px] text-slate-600">
            {repo.last_commit_at ? formatRelativeDateTime(repo.last_commit_at) : 'Sin fecha registrada'}
          </div>
        </Card>
      </div>

      {/* Main 2-column Asymmetric Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Changes Table */}
        <Card
          data-container="repository-detail-changes"
          className="lg:col-span-7 border border-slate-200 bg-white shadow-sm overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Changes del repositorio</h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Trazabilidad entre cambios OpenSpec, fases y artefactos publicados
              </p>
            </div>

            <div
              role="group"
              aria-label="Filtrar Changes"
              className="inline-flex rounded-md bg-slate-100 p-0.5 border border-slate-200 text-xs"
            >
              <button
                type="button"
                aria-pressed={changesFilter === 'ALL'}
                onClick={() => setChangesFilter('ALL')}
                className={`px-2.5 py-1 rounded font-medium transition ${
                  changesFilter === 'ALL'
                    ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todos ({changes.length})
              </button>
              <button
                type="button"
                aria-pressed={changesFilter === 'APPLIED'}
                onClick={() => setChangesFilter('APPLIED')}
                className={`px-2.5 py-1 rounded font-medium transition ${
                  changesFilter === 'APPLIED'
                    ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Aplicados ({appliedSummary.total})
              </button>
            </div>
          </div>

          {visibleChanges.length === 0 ? (
            <div
              data-container="repository-detail-empty"
              className="p-10 text-center space-y-1.5"
            >
              <Layers className="w-7 h-7 text-slate-300 mx-auto" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-700">
                {changesFilter === 'APPLIED'
                  ? 'Aún no hay Changes aplicados en este repositorio.'
                  : 'No hay Changes registrados para este repositorio.'}
              </p>
              <p className="text-xs text-slate-500">
                Los cambios indexados desde OpenSpec aparecerán aquí automáticamente.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 whitespace-nowrap">Change</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">Fase</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">Tareas</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">Artefacto</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">Actualizado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {visibleChanges.map((change) => {
                    const linkedArtifact = artifactsByChangeId.get(change.id);
                    const artifactTypeMeta = linkedArtifact
                      ? getArtifactTypeMeta(linkedArtifact.artifact_type)
                      : null;

                    return (
                      <tr key={change.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-4 py-3 align-top">
                          <Link
                            to={`/projects/${encodedProjectKey}/changes`}
                            className="font-mono font-semibold text-indigo-700 hover:underline block"
                          >
                            {change.key || change.change_slug}
                          </Link>
                          {change.key && (
                            <span className="font-mono text-[11px] text-slate-500 break-all">
                              {change.change_slug}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          <Badge
                            variant="outline"
                            className={`text-[10px] font-semibold border ${getPhaseBadgeClass(change.phase)}`}
                          >
                            {change.phase}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 align-top whitespace-nowrap font-mono text-slate-700 tabular-nums">
                          {change.tasks_completed}/{change.tasks_total}
                        </td>
                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          {linkedArtifact && artifactTypeMeta ? (
                            <div className="flex items-center gap-1.5">
                              <Badge
                                variant="outline"
                                className={`text-[10px] px-1.5 py-0 border ${artifactTypeMeta.badgeClass}`}
                              >
                                {artifactTypeMeta.label}
                              </Badge>
                              <span className="font-mono text-[11px] text-slate-800">
                                {formatArtifactLabel(linkedArtifact)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 align-top whitespace-nowrap text-slate-500">
                          {formatRelativeDateTime(change.completed_at || change.synced_at)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* Right: Stitch Card + GitHub Card + Published Artifacts Card */}
        <div className="lg:col-span-5 space-y-5">
          {/* Stitch Project Card */}
          <Card
            data-container="repository-detail-stitch-card"
            className="border border-slate-200 bg-white shadow-sm overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                <h2 className="text-sm font-bold text-slate-900">Google Stitch</h2>
              </div>
              {rawStitchId ? (
                <Badge variant="success" className="text-[10px]">
                  Vinculado
                </Badge>
              ) : (
                <Badge
                  variant={repo.repo_type === 'WEB' ? 'warning' : 'secondary'}
                  className="text-[10px]"
                >
                  Sin vincular
                </Badge>
              )}
            </div>

            <div className="p-5 space-y-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Stitch Project ID
                  </div>
                  <div className="font-mono text-xs font-semibold text-slate-900 break-all">
                    {rawStitchId ?? 'Sin vincular'}
                  </div>
                  {safeRepoStitchUrl ? (
                    <a
                      href={safeRepoStitchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-indigo-700 hover:underline break-all"
                    >
                      <span>{safeRepoStitchUrl}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                    </a>
                  ) : hasUnsafeStitchUrl ? (
                    <p className="text-[11px] font-medium text-amber-700">
                      URL Stitch no segura omitida
                    </p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!rawStitchId}
                  onClick={() => void handleCopyStitchId()}
                  className="shrink-0 h-8 text-xs gap-1 bg-white"
                >
                  {stitchCopied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{stitchCopied ? 'Copiado' : 'Copiar'}</span>
                </Button>
              </div>

              {stitchCopyError && (
                <p role="alert" className="text-[11px] font-medium text-red-700">
                  {stitchCopyError}
                </p>
              )}

              <div className="space-y-2">
                <label
                  htmlFor="repo-detail-stitch-id"
                  className="block text-[11px] font-semibold text-slate-700"
                >
                  Actualizar ID o URL canónica de Stitch
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id="repo-detail-stitch-id"
                    type="text"
                    maxLength={STITCH_PROJECT_URL_MAX_LENGTH}
                    value={stitchDraft}
                    disabled={!canEditStitch || updateRepoMutation.isPending}
                    placeholder="Ej. 3433082274676256234 o https://stitch.withgoogle.com/projects/..."
                    className="flex-1 min-w-[180px] h-9 font-mono text-xs"
                    onChange={(e) => {
                      setStitchFeedback(null);
                      setStitchDraft(e.target.value);
                    }}
                  />
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={
                      !canEditStitch ||
                      updateRepoMutation.isPending ||
                      Boolean(stitchDraft.trim() && stitchDraftValidation.error)
                    }
                    onClick={() => void handleSaveStitchId()}
                    className="h-9 text-xs gap-1.5"
                  >
                    {updateRepoMutation.isPending && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    )}
                    <span>Guardar</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!canEditStitch || updateRepoMutation.isPending || !rawStitchId}
                    onClick={() => void handleClearStitchId()}
                    className="h-9 text-xs border-red-200 text-red-700 hover:bg-red-50"
                  >
                    Limpiar
                  </Button>
                </div>

                {stitchDraft.trim() && stitchDraftValidation.error ? (
                  <p role="alert" className="text-[11px] font-medium text-red-700">
                    {stitchDraftValidation.error}
                  </p>
                ) : stitchDraft.trim() && stitchDraftValidation.url ? (
                  <p className="flex items-center gap-1 font-mono text-[11px] text-indigo-700 break-all">
                    <Link2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{stitchDraftValidation.url}</span>
                  </p>
                ) : null}
              </div>

              {stitchFeedback && (
                <div
                  role={stitchFeedback.kind === 'error' ? 'alert' : 'status'}
                  className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                    stitchFeedback.kind === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-red-200 bg-red-50 text-red-900'
                  }`}
                >
                  {stitchFeedback.kind === 'success' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
                  )}
                  <span>{stitchFeedback.message}</span>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px] text-slate-500">
                <p className="flex items-center gap-1.5">
                  <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>Editable solo por OWNER / is_system_admin · bloqueado en ARCHIVED.</span>
                </p>
                {stitchEditRestrictionNote && (
                  <p className="text-amber-800 font-medium">{stitchEditRestrictionNote}</p>
                )}
              </div>
            </div>
          </Card>

          {/* GitHub Card (PR + CI Checks) */}
          <Card
            data-container="repository-detail-github-card"
            className="border border-slate-200 bg-white shadow-sm overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GitPullRequest className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                <h2 className="text-sm font-bold text-slate-900">Estado en GitHub</h2>
              </div>
              <span className="text-[11px] text-slate-500">
                {ciChecks.length} check{ciChecks.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="p-5 space-y-5">
              {/* Active PR */}
              <div className="space-y-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Pull Request activo
                </h3>
                {activePr ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        {safePrUrl ? (
                          <a
                            href={safePrUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-start gap-1 text-xs font-semibold text-indigo-700 hover:underline"
                          >
                            <span>
                              #{activePr.number} · {activePr.title}
                            </span>
                            <ExternalLink className="w-3 h-3 shrink-0 mt-0.5" aria-hidden="true" />
                          </a>
                        ) : (
                          <p className="text-xs font-semibold text-slate-900">
                            #{activePr.number} · {activePr.title}
                          </p>
                        )}
                      </div>
                      <Badge variant="outline" className="text-[10px] uppercase shrink-0">
                        {activePr.state}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {activePr.is_draft && (
                        <Badge variant="secondary" className="text-[10px]">
                          Borrador
                        </Badge>
                      )}
                      {activePr.is_ready_to_merge && (
                        <Badge variant="success" className="text-[10px]">
                          Listo para merge
                        </Badge>
                      )}
                      {activePr.mergeable_state && (
                        <Badge variant="outline" className="text-[10px] font-mono">
                          {activePr.mergeable_state}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      {(activePr.source_branch || activePr.target_branch) && (
                        <span className="font-mono truncate">
                          {activePr.source_branch || '?'} → {activePr.target_branch || '?'}
                        </span>
                      )}
                      {activePr.author_login && (
                        <span className="text-slate-500">@{activePr.author_login}</span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-3">
                    Sin Pull Request activo.
                  </p>
                )}
              </div>

              {/* CI Checks */}
              <div className="space-y-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Checks de GitHub Actions
                </h3>
                {ciChecks.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-3">
                    Sin checks de CI registrados.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white overflow-hidden">
                    {ciChecks.map((check, idx) => {
                      const checkMeta = getCiCheckMeta(check.status, check.conclusion);
                      const safeCheckUrl = resolveSafeExternalUrl(check.url);
                      const key = check.id || check.external_check_id || `${check.name}-${idx}`;
                      return (
                        <li
                          key={key}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            {safeCheckUrl ? (
                              <a
                                href={safeCheckUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-medium text-indigo-700 hover:underline max-w-full"
                              >
                                <span className="truncate">{check.name}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                              </a>
                            ) : (
                              <span className="font-medium text-slate-800 block truncate">
                                {check.name}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 tabular-nums">
                              <Clock className="w-3 h-3" aria-hidden="true" />
                              {formatDurationSeconds(check.duration_seconds)}
                            </span>
                            <Badge
                              variant="outline"
                              className={`text-[10px] font-semibold border ${checkMeta.badgeClass}`}
                            >
                              {checkMeta.label}
                            </Badge>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </Card>

          {/* Published Artifacts Card */}
          <Card
            data-container="repository-detail-artifacts-card"
            className="border border-slate-200 bg-white shadow-sm overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-sky-600" aria-hidden="true" />
                <h2 className="text-sm font-bold text-slate-900">Artefactos publicados</h2>
              </div>
              <span className="text-[11px] text-slate-500">{publishedArtifacts.length}</span>
            </div>

            <div className="p-5">
              {publishedArtifacts.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-3">
                  Sin artefactos publicados.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {publishedArtifacts.map((artifact, idx) => {
                    const typeMeta = getArtifactTypeMeta(artifact.artifact_type);
                    const safeArtifactUrl = resolveSafeExternalUrl(artifact.url);
                    const isLatest = isSameArtifact(artifact, repo.latest_artifact);
                    const linkedChange = artifact.change_id
                      ? changesById.get(artifact.change_id)
                      : undefined;
                    const shortSha = formatShortSha(artifact.commit_sha);
                    const label = formatArtifactLabel(artifact);
                    const key =
                      artifact.id ||
                      artifact.external_id ||
                      `${artifact.artifact_type}-${artifact.name}-${artifact.version || artifact.tag_name || idx}`;

                    return (
                      <li
                        key={key}
                        className={`rounded-lg border p-3 space-y-2 ${
                          isLatest
                            ? 'border-indigo-200 bg-indigo-50/40'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge
                                variant="outline"
                                className={`text-[10px] font-semibold px-1.5 py-0 border ${typeMeta.badgeClass}`}
                              >
                                {typeMeta.label}
                              </Badge>
                              {isLatest && (
                                <Badge variant="success" className="text-[10px] px-1.5 py-0">
                                  Último
                                </Badge>
                              )}
                              {safeArtifactUrl ? (
                                <a
                                  href={safeArtifactUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-indigo-700 hover:underline"
                                >
                                  <span>{label}</span>
                                  <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                                </a>
                              ) : (
                                <span className="font-mono text-xs font-semibold text-slate-900">
                                  {label}
                                </span>
                              )}
                            </div>
                            {artifact.name && artifact.name !== label && (
                              <p className="font-mono text-[11px] text-slate-500 truncate">
                                {artifact.name}
                              </p>
                            )}
                          </div>

                          {linkedChange && (
                            <Link
                              to={`/projects/${encodedProjectKey}/changes`}
                              className="inline-flex items-center rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-700 shrink-0"
                              title={linkedChange.change_slug}
                            >
                              {linkedChange.key || linkedChange.change_slug}
                            </Link>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                          {shortSha && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <GitCommitHorizontal className="w-3 h-3" aria-hidden="true" />
                              {shortSha}
                            </span>
                          )}
                          <span>{formatRelativeDateTime(artifact.published_at)}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
