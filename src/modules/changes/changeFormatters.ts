import { ApiError } from '../../services/apiClient';
import {
  ActorSummary,
  ArtifactApprovalSource,
  ArtifactsReviewStatus,
  ArtifactsReviewSummary,
  Change,
  ChangeArtifact,
  TaskItem,
  TaskStatus,
  UserProfileResponse,
} from '../../types';
import { formatRelativeNotificationTime } from '../notifications/notificationUtils';

export const CHANGE_PHASES: ReadonlyArray<Change['phase']> = [
  'PENDING',
  'PLANNING',
  'BLOCKED',
  'READY',
  'APPLYING',
  'VERIFYING',
  'ARCHIVED',
  'CANCELLED',
];

export const CHANGE_ORIGINS: ReadonlyArray<Change['origin']> = [
  'NATIVE',
  'IMPORTED_ACTIVE',
  'IMPORTED_ARCHIVE',
];

export interface BadgeMeta {
  label: string;
  badgeClass: string;
}

export interface ClassifiedArtifacts {
  proposal: ChangeArtifact | null;
  design: ChangeArtifact | null;
  specs: ChangeArtifact[];
  tasks: ChangeArtifact | null;
  extras: ChangeArtifact[];
}

export interface SourceBadgeMeta {
  source: ArtifactApprovalSource;
  label: string;
  badgeClass: string;
}

export interface ArtifactReviewMeta {
  status: 'APPROVED' | 'NEEDS_CHANGES' | 'UNREVIEWED' | 'STALE';
  label: string;
  badgeClass: string;
  isStale: boolean;
  actorText: string | null;
  actorTimestamp: string | null;
  reason: string | null;
  sourceMeta: SourceBadgeMeta | null;
}

const ARTIFACT_SOURCE_LABELS: Record<ArtifactApprovalSource, string> = {
  HUMAN_WEB: 'Web',
  REVIEWER_AGENT: 'Agente revisor',
  AUTO_POLICY: 'Política auto',
  SERVICE_TOKEN: 'Servicio',
};

const APPROVED_SOURCE_CLASSES: Record<ArtifactApprovalSource, string> = {
  HUMAN_WEB: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REVIEWER_AGENT: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  AUTO_POLICY: 'bg-sky-50 text-sky-700 border-sky-200',
  SERVICE_TOKEN: 'bg-slate-100 text-slate-700 border-slate-300',
};

const NEEDS_CHANGES_SOURCE_CLASSES: Record<ArtifactApprovalSource, string> = {
  HUMAN_WEB: 'bg-red-50 text-red-700 border-red-200',
  REVIEWER_AGENT: 'bg-amber-50 text-amber-900 border-amber-300',
  AUTO_POLICY: 'bg-sky-50 text-sky-800 border-sky-300',
  SERVICE_TOKEN: 'bg-slate-100 text-slate-700 border-slate-300',
};

export function getArtifactApprovalSourceMeta(
  source?: ArtifactApprovalSource | string | null,
  reviewStatus?: ChangeArtifact['review_status'] | string | null,
  _isStale?: boolean,
): SourceBadgeMeta | null {
  if (!source || !reviewStatus || reviewStatus === 'UNREVIEWED') {
    return null;
  }
  if (reviewStatus !== 'APPROVED' && reviewStatus !== 'NEEDS_CHANGES') {
    return null;
  }
  if (!(source in ARTIFACT_SOURCE_LABELS)) {
    return null;
  }
  const typedSource = source as ArtifactApprovalSource;
  const prefix = reviewStatus === 'APPROVED' ? 'Aprobado' : 'Ajustes';
  const badgeClass =
    reviewStatus === 'APPROVED'
      ? APPROVED_SOURCE_CLASSES[typedSource]
      : NEEDS_CHANGES_SOURCE_CLASSES[typedSource];
  return {
    source: typedSource,
    label: `${prefix} · ${ARTIFACT_SOURCE_LABELS[typedSource]} (${typedSource})`,
    badgeClass,
  };
}

export interface ReviewSummaryMeta {
  status: ArtifactsReviewStatus;
  label: string;
  shortLabel: string;
  badgeClass: string;
}

function getMembershipRoleForProject(
  profile: UserProfileResponse | undefined,
  isProfileError: boolean,
  projectKey?: string,
) {
  if (!profile || isProfileError || !projectKey) {
    return null;
  }
  if (profile.is_system_admin) {
    return 'ADMIN' as const;
  }
  const target = projectKey.trim().toUpperCase();
  const membership = profile.project_memberships?.find(
    (item) => item.project_key.trim().toUpperCase() === target,
  );
  return membership?.role ?? null;
}

export function canGroupChangesForProject(
  profile: UserProfileResponse | undefined,
  isProfileError: boolean,
  projectKey?: string,
): boolean {
  const role = getMembershipRoleForProject(profile, isProfileError, projectKey);
  return role === 'ADMIN' || role === 'OWNER' || role === 'ARCHITECT' || role === 'DEVELOPER';
}

export function canReviewArtifactsForProject(
  profile: UserProfileResponse | undefined,
  isProfileError: boolean,
  projectKey?: string,
): boolean {
  const role = getMembershipRoleForProject(profile, isProfileError, projectKey);
  return role === 'ADMIN' || role === 'OWNER' || role === 'ARCHITECT';
}

export function resolveTaskStatus(task: Pick<TaskItem, 'is_completed' | 'status'>): TaskStatus {
  if (task.is_completed || task.status === 'DONE') {
    return 'DONE';
  }
  if (task.status === 'APPLYING') {
    return 'APPLYING';
  }
  return 'READY';
}

export interface ChangeInspectPathOptions {
  panel?: 'proposal' | 'specs' | 'design' | 'tasks';
  artifact?: string;
}

export function resolveArtifactPanelStage(
  relPath?: string | null,
): 'proposal' | 'specs' | 'design' | 'tasks' | undefined {
  if (!relPath) return undefined;
  const normalized = relPath.replace(/\\/g, '/').trim().toLowerCase();
  if (!normalized) return undefined;
  if (normalized === 'proposal.md' || normalized.endsWith('/proposal.md')) {
    return 'proposal';
  }
  if (normalized === 'design.md' || normalized.endsWith('/design.md')) {
    return 'design';
  }
  if (normalized === 'tasks.md' || normalized.endsWith('/tasks.md')) {
    return 'tasks';
  }
  if (
    normalized.startsWith('specs/') ||
    normalized.includes('/specs/') ||
    normalized.endsWith('/spec.md') ||
    normalized === 'spec.md'
  ) {
    return 'specs';
  }
  return undefined;
}

export function getArtifactActionId(
  artifact: Pick<ChangeArtifact, 'artifact_id' | 'rel_path'>,
): string {
  const relPath = artifact.rel_path?.trim();
  if (relPath) return relPath;
  return artifact.artifact_id?.trim() || '';
}

export function getChangeInspectPath(
  projectKey: string,
  change: Pick<Change, 'id' | 'key'>,
  options?: ChangeInspectPathOptions,
): string {
  const ref = (change.key && change.key.trim()) || change.id;
  const basePath = `/projects/${encodeURIComponent(projectKey)}/changes/${encodeURIComponent(ref)}`;
  const query = new URLSearchParams();
  if (options?.panel) {
    query.set('panel', options.panel);
  }
  const artifact = options?.artifact?.trim();
  if (artifact) {
    query.set('artifact', artifact);
  }
  const qs = query.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function getChangeDependencyPath(projectKey: string, ref: string): string {
  return `/projects/${encodeURIComponent(projectKey)}/changes/${encodeURIComponent(ref)}`;
}

export interface NormalizedChangeDependency {
  ref: string;
  key: string | null;
  change_slug: string | null;
  repository_name: string | null;
  phase: string | null;
  is_closed: boolean;
  is_pending: boolean;
  is_legacy: boolean;
}

export interface NormalizedChangeDependenciesSummary {
  items: NormalizedChangeDependency[];
  total: number;
  closedCount: number;
  pendingCount: number;
}

export function normalizeChangeDependencies(
  change: Partial<
    Pick<
      Change,
      | 'depends_on_changes'
      | 'pending_change_dependencies'
      | 'closed_change_dependencies'
      | 'change_dependencies_total'
      | 'change_dependencies_closed_count'
      | 'pending_change_dependencies_count'
    >
  >,
): NormalizedChangeDependenciesSummary {
  const structured = Array.isArray(change.depends_on_changes) ? change.depends_on_changes : [];
  let items: NormalizedChangeDependency[] = [];
  let usedLegacyFallback = false;

  if (structured.length > 0) {
    items = structured
      .map((item) => {
        const ref = (item.ref || item.key || item.change_slug || item.id || '').trim();
        if (!ref) return null;
        const isClosed = Boolean(item.is_closed);
        const isPending = typeof item.is_pending === 'boolean' ? item.is_pending : !isClosed;
        return {
          ref,
          key: item.key?.trim() || null,
          change_slug: item.change_slug?.trim() || null,
          repository_name: item.repository_name?.trim() || null,
          phase: item.phase?.trim() || null,
          is_closed: isClosed,
          is_pending: isPending,
          is_legacy: false,
        };
      })
      .filter((entry): entry is NormalizedChangeDependency => entry !== null);
  } else {
    const seen = new Set<string>();
    const pushLegacy = (rawRef: string, isClosed: boolean) => {
      const ref = rawRef.trim();
      if (!ref || seen.has(ref)) return;
      seen.add(ref);
      items.push({
        ref,
        key: null,
        change_slug: null,
        repository_name: null,
        phase: null,
        is_closed: isClosed,
        is_pending: !isClosed,
        is_legacy: true,
      });
    };

    const closedRefs = Array.isArray(change.closed_change_dependencies)
      ? change.closed_change_dependencies
      : [];
    const pendingRefs = Array.isArray(change.pending_change_dependencies)
      ? change.pending_change_dependencies
      : [];

    for (const ref of closedRefs) {
      if (typeof ref === 'string') pushLegacy(ref, true);
    }
    for (const ref of pendingRefs) {
      if (typeof ref === 'string') pushLegacy(ref, false);
    }
    usedLegacyFallback = items.length > 0;
  }

  const derivedTotal = items.length;
  const derivedClosed = items.filter((item) => item.is_closed).length;
  const derivedPending = items.filter((item) => item.is_pending).length;

  const resolveCount = (backendVal: number | undefined, derivedVal: number): number => {
    if (typeof backendVal === 'number' && Number.isFinite(backendVal)) {
      if (usedLegacyFallback && derivedVal > 0 && backendVal === 0) {
        return derivedVal;
      }
      return backendVal;
    }
    return derivedVal;
  };

  return {
    items,
    total: resolveCount(change.change_dependencies_total, derivedTotal),
    closedCount: resolveCount(change.change_dependencies_closed_count, derivedClosed),
    pendingCount: resolveCount(change.pending_change_dependencies_count, derivedPending),
  };
}

export function getStoryDetailPath(projectKey: string, storyKey: string): string {
  return `/projects/${encodeURIComponent(projectKey)}/stories/${encodeURIComponent(storyKey)}`;
}

export function getStoryDeepLinkPath(projectKey: string, storyKey: string): string {
  return getStoryDetailPath(projectKey, storyKey);
}

export function classifyArtifactsByPanel(artifacts: ChangeArtifact[] = []): ClassifiedArtifacts {
  let proposal: ChangeArtifact | null = null;
  let design: ChangeArtifact | null = null;
  let tasks: ChangeArtifact | null = null;
  const specs: ChangeArtifact[] = [];
  const extras: ChangeArtifact[] = [];

  for (const artifact of artifacts) {
    const normalizedPath = artifact.rel_path.replace(/\\/g, '/').toLowerCase();
    if (
      !proposal &&
      (normalizedPath === 'proposal.md' || normalizedPath.endsWith('/proposal.md'))
    ) {
      proposal = artifact;
    } else if (
      !design &&
      (normalizedPath === 'design.md' || normalizedPath.endsWith('/design.md'))
    ) {
      design = artifact;
    } else if (
      !tasks &&
      (normalizedPath === 'tasks.md' || normalizedPath.endsWith('/tasks.md'))
    ) {
      tasks = artifact;
    } else if (
      normalizedPath.startsWith('specs/') ||
      normalizedPath.includes('/specs/') ||
      normalizedPath.endsWith('/spec.md') ||
      normalizedPath === 'spec.md'
    ) {
      specs.push(artifact);
    } else {
      extras.push(artifact);
    }
  }

  specs.sort((a, b) => a.rel_path.localeCompare(b.rel_path));
  extras.sort((a, b) => a.rel_path.localeCompare(b.rel_path));

  return { proposal, design, specs, tasks, extras };
}

export function getPhaseBadgeMeta(phase: Change['phase'] | string): BadgeMeta {
  switch (phase) {
    case 'ARCHIVED':
      return {
        label: 'ARCHIVED',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      };
    case 'VERIFYING':
      return {
        label: 'VERIFYING',
        badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
      };
    case 'APPLYING':
      return {
        label: 'APPLYING',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      };
    case 'READY':
      return {
        label: 'READY',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'BLOCKED':
      return {
        label: 'BLOCKED',
        badgeClass: 'bg-red-50 text-red-700 border-red-200',
      };
    case 'PLANNING':
      return {
        label: 'PLANNING',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
      };
    case 'CANCELLED':
      return {
        label: 'CANCELLED',
        badgeClass: 'bg-slate-100 text-slate-500 border-slate-200',
      };
    default:
      return {
        label: phase || 'PENDING',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      };
  }
}

export function getOriginBadgeMeta(origin: Change['origin'] | string): BadgeMeta {
  switch (origin) {
    case 'NATIVE':
      return {
        label: 'NATIVE',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      };
    case 'IMPORTED_ACTIVE':
      return {
        label: 'IMPORTED_ACTIVE',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
      };
    case 'IMPORTED_ARCHIVE':
      return {
        label: 'IMPORTED_ARCHIVE',
        badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
      };
    default:
      return {
        label: origin || '—',
        badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
      };
  }
}

export function getActorDisplayName(actor?: ActorSummary | null): string {
  if (!actor) return '';
  return actor.name?.trim() || actor.full_name?.trim() || actor.username?.trim() || 'Usuario';
}

export function getArtifactReviewMeta(artifact?: ChangeArtifact | null): ArtifactReviewMeta {
  if (!artifact) {
    return {
      status: 'UNREVIEWED',
      label: 'Sin revisar',
      badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
      isStale: false,
      actorText: null,
      actorTimestamp: null,
      reason: null,
      sourceMeta: null,
    };
  }

  const isStale = Boolean(artifact.is_approval_stale);
  const sourceMeta = getArtifactApprovalSourceMeta(
    artifact.approval_source,
    artifact.review_status,
    isStale,
  );
  if (artifact.review_status === 'NEEDS_CHANGES') {
    const actorName = getActorDisplayName(artifact.requested_changes_by || artifact.reviewed_by);
    return {
      status: 'NEEDS_CHANGES',
      label: 'Requiere ajustes',
      badgeClass: 'bg-red-50 text-red-700 border-red-200',
      isStale: false,
      actorText: actorName ? `Cambios solicitados por ${actorName}` : null,
      actorTimestamp: artifact.requested_changes_at ?? null,
      reason: artifact.requested_changes_reason ?? null,
      sourceMeta,
    };
  }

  if (artifact.review_status === 'APPROVED') {
    const actorName = getActorDisplayName(artifact.approved_by || artifact.reviewed_by);
    if (isStale) {
      return {
        status: 'STALE',
        label: 'Modificado tras aprobación',
        badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
        isStale: true,
        actorText: actorName ? `Aprobado por ${actorName}` : null,
        actorTimestamp: artifact.approved_at ?? null,
        reason: null,
        sourceMeta,
      };
    }
    return {
      status: 'APPROVED',
      label: 'Aprobado',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      isStale: false,
      actorText: actorName ? `Aprobado por ${actorName}` : null,
      actorTimestamp: artifact.approved_at ?? null,
      reason: null,
      sourceMeta,
    };
  }

  return {
    status: 'UNREVIEWED',
    label: 'Pendiente de revisión',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    isStale,
    actorText: null,
    actorTimestamp: null,
    reason: null,
    sourceMeta: null,
  };
}

export function getReviewSummaryMeta(
  summary?: ArtifactsReviewSummary | null,
): ReviewSummaryMeta {
  if (!summary || summary.status === 'NONE' || summary.total_count === 0) {
    return {
      status: 'NONE',
      label: 'Sin artefactos',
      shortLabel: 'NONE',
      badgeClass: 'bg-slate-100 text-slate-500 border-slate-200',
    };
  }

  if (summary.needs_changes_count > 0 || summary.status === 'NEEDS_CHANGES') {
    return {
      status: 'NEEDS_CHANGES',
      label: `Ajustes (${summary.needs_changes_count})`,
      shortLabel: 'NEEDS_CHANGES',
      badgeClass: 'bg-red-50 text-red-700 border-red-200',
    };
  }

  if (summary.unreviewed_count > 0 || summary.status === 'UNREVIEWED') {
    return {
      status: 'UNREVIEWED',
      label: `Pendiente (${summary.unreviewed_count})`,
      shortLabel: 'UNREVIEWED',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }

  if (summary.stale_count > 0 || summary.status === 'STALE') {
    return {
      status: 'STALE',
      label: `Modificado (${summary.stale_count})`,
      shortLabel: 'STALE',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    };
  }

  return {
    status: 'APPROVED',
    label: `Aprobado (${summary.approved_count}/${summary.total_count})`,
    shortLabel: 'APPROVED',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };
}

export function formatRelativePulse(isoDate?: string | null, now?: Date): string {
  return formatRelativeNotificationTime(isoDate, now);
}

export function mapChangesLoadError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403 || error.code === 'FORBIDDEN') {
      return 'No tienes permisos para consultar los changes de este proyecto.';
    }
    if (error.status === 404) {
      return 'No se encontró el proyecto solicitado.';
    }
    if (error.status === 422) {
      return 'Los filtros seleccionados no son válidos. Ajusta los criterios e intenta nuevamente.';
    }
    return 'No se pudo cargar el catálogo de changes. Intenta nuevamente.';
  }
  return 'No se pudo conectar con el servidor para cargar el catálogo de changes. Verifica tu conexión e intenta nuevamente.';
}

export function mapChangeDetailError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403 || error.code === 'FORBIDDEN') {
      return 'No tienes permisos para inspeccionar este Change.';
    }
    if (error.status === 404 || error.code === 'CHANGE_NOT_FOUND') {
      return 'No se encontró el Change solicitado en este proyecto.';
    }
    return 'No se pudo cargar el detalle del Change. Intenta nuevamente.';
  }
  return 'No se pudo conectar con el servidor para cargar este Change. Verifica tu conexión e intenta nuevamente.';
}

export function mapGroupChangesError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'CHANGE_ALREADY_GROUPED') {
      return 'Uno o más changes seleccionados ya pertenecen a otra historia. Refresca la tabla e intenta nuevamente.';
    }
    if (error.code === 'PROJECT_ARCHIVED_READ_ONLY') {
      return 'El proyecto está archivado en modo solo lectura y no admite agrupación de changes.';
    }
    if (error.code === 'CROSS_PROJECT_CHANGE') {
      return 'No se pueden agrupar changes pertenecientes a proyectos distintos.';
    }
    if (error.code === 'CHANGE_NOT_FOUND' || error.status === 404) {
      return 'No se encontró uno de los changes o la historia seleccionada.';
    }
    if (error.status === 403 || error.code === 'FORBIDDEN') {
      return 'No tienes permisos para agrupar changes en este proyecto (se requiere rol DEVELOPER o superior).';
    }
    if (error.status === 409) {
      return 'La operación entró en conflicto con el estado actual de los changes. Refresca e intenta nuevamente.';
    }
    if (error.status === 422) {
      return 'Revisa los campos de la historia y asegúrate de seleccionar al menos un change válido.';
    }
    return 'No se pudieron agrupar los changes seleccionados. Intenta nuevamente.';
  }
  return 'No se pudo conectar con el servidor para agrupar los changes. Verifica tu conexión e intenta nuevamente.';
}

export function mapArtifactReviewError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'PROJECT_ARCHIVED_READ_ONLY') {
      return 'El proyecto está archivado en modo solo lectura y no admite revisiones de artefactos.';
    }
    if (error.status === 403 || error.code === 'FORBIDDEN') {
      return 'No tienes permisos para revisar artefactos en este proyecto (se requiere rol ARCHITECT o superior).';
    }
    if (error.status === 404) {
      return 'No se encontró el artefacto o Change solicitado.';
    }
    if (error.code === 'AMBIGUOUS_ARTIFACT_ID') {
      return 'Más de un artefacto coincidió con la referencia enviada. Refresca el Change e intenta nuevamente.';
    }
    if (error.status === 409) {
      return 'El estado del artefacto cambió antes de completar la revisión. Refresca e intenta nuevamente.';
    }
    if (error.status === 422) {
      return 'Debes indicar un motivo válido para solicitar cambios.';
    }
    return 'No se pudo registrar la revisión del artefacto. Intenta nuevamente.';
  }
  return 'No se pudo conectar con el servidor para registrar la revisión. Verifica tu conexión e intenta nuevamente.';
}
