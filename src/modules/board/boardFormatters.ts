import { ApiError } from '../../services/apiClient';
import {
  Change,
  Story,
  StoryPipelineStage,
  StoryPriority,
  UserProfileResponse,
} from '../../types';

export type ActiveStoryPipelineStage = Exclude<StoryPipelineStage, 'CANCELLED'>;

export interface KanbanColumnMeta {
  id: ActiveStoryPipelineStage;
  label: string;
  containerName: string;
  borderClass: string;
  columnBgClass: string;
  countBadgeClass: string;
  dotClass?: string;
}

export const STORY_ALL_PIPELINE_STAGES: readonly StoryPipelineStage[] = [
  'PENDING',
  'PLANNING',
  'BLOCKED',
  'READY',
  'APPLYING',
  'VERIFYING',
  'DONE',
  'CANCELLED',
];

const STORY_STAGE_SET = new Set<string>(STORY_ALL_PIPELINE_STAGES);

export const LEGACY_STATUS_TO_PIPELINE_STAGE: Record<Story['status'], StoryPipelineStage> = {
  BACKLOG: 'PENDING',
  TODO: 'READY',
  IN_PROGRESS: 'APPLYING',
  IN_REVIEW: 'VERIFYING',
  DONE: 'DONE',
  CANCELLED: 'CANCELLED',
};

export const KANBAN_PIPELINE_COLUMNS: readonly KanbanColumnMeta[] = [
  {
    id: 'PENDING',
    label: 'Pending',
    containerName: 'board-column-pending',
    borderClass: 'border-slate-300',
    columnBgClass: 'bg-slate-100/70 border-slate-200',
    countBadgeClass: 'bg-slate-200 text-slate-700',
  },
  {
    id: 'PLANNING',
    label: 'Planning',
    containerName: 'board-column-planning',
    borderClass: 'border-sky-400',
    columnBgClass: 'bg-slate-100/70 border-slate-200',
    countBadgeClass: 'bg-sky-100 text-sky-800',
  },
  {
    id: 'BLOCKED',
    label: 'Blocked',
    containerName: 'board-column-blocked',
    borderClass: 'border-red-400',
    columnBgClass: 'bg-red-50/40 border-red-200',
    countBadgeClass: 'bg-red-100 text-red-800',
    dotClass: 'bg-red-500',
  },
  {
    id: 'READY',
    label: 'Ready',
    containerName: 'board-column-ready',
    borderClass: 'border-blue-400',
    columnBgClass: 'bg-slate-100/70 border-slate-200',
    countBadgeClass: 'bg-blue-100 text-blue-800',
  },
  {
    id: 'APPLYING',
    label: 'Applying',
    containerName: 'board-column-applying',
    borderClass: 'border-indigo-500',
    columnBgClass: 'bg-indigo-50/40 border-indigo-200',
    countBadgeClass: 'bg-indigo-100 text-indigo-800',
    dotClass: 'bg-indigo-500 animate-pulse',
  },
  {
    id: 'VERIFYING',
    label: 'Verifying',
    containerName: 'board-column-verifying',
    borderClass: 'border-purple-400',
    columnBgClass: 'bg-slate-100/70 border-slate-200',
    countBadgeClass: 'bg-purple-100 text-purple-800',
  },
  {
    id: 'DONE',
    label: 'Done',
    containerName: 'board-column-done',
    borderClass: 'border-emerald-400',
    columnBgClass: 'bg-emerald-50/40 border-emerald-200',
    countBadgeClass: 'bg-emerald-100 text-emerald-800',
  },
];

export function resolveStoryPipelineStage(
  story: Pick<Story, 'pipeline_stage' | 'status'>,
): StoryPipelineStage {
  if (story.pipeline_stage) {
    const normalized = String(story.pipeline_stage).trim().toUpperCase();
    if (STORY_STAGE_SET.has(normalized)) {
      return normalized as StoryPipelineStage;
    }
  }
  const legacyKey = String(story.status ?? '').trim().toUpperCase() as Story['status'];
  return LEGACY_STATUS_TO_PIPELINE_STAGE[legacyKey] ?? 'PENDING';
}

/**
 * Respaldo local explícito y exclusivo para `external_ref` (decisión
 * `send_all_plus_client_external_ref_guard`, b150376c-df7a-4f1f-9ac0-ec4bea500eb8).
 * `npf-svc-core-manager` declara `external_ref` en `app/api.py:2054` sin aplicarlo en SQL.
 */
export function filterStoriesByExternalRef(stories: Story[], externalRef: string): Story[] {
  const needle = externalRef.trim().toLowerCase();
  if (!needle) {
    return stories;
  }
  return stories.filter((story) =>
    (story.external_refs ?? []).some(
      (ref) => typeof ref === 'string' && ref.toLowerCase().includes(needle),
    ),
  );
}

export interface StoryPriorityMeta {
  priority: StoryPriority;
  label: string;
  badgeClass: string;
  dotClass: string;
}

const STORY_PRIORITY_META: Record<StoryPriority, StoryPriorityMeta> = {
  CRITICAL: {
    priority: 'CRITICAL',
    label: 'P0 · CRITICAL',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    dotClass: 'bg-red-600',
  },
  HIGH: {
    priority: 'HIGH',
    label: 'P1 · HIGH',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  MEDIUM: {
    priority: 'MEDIUM',
    label: 'P2 · MED',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    dotClass: 'bg-blue-500',
  },
  LOW: {
    priority: 'LOW',
    label: 'P3 · LOW',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
  },
};

export function getStoryPriorityMeta(priority?: StoryPriority | string | null): StoryPriorityMeta {
  const normalized = String(priority ?? 'MEDIUM').trim().toUpperCase() as StoryPriority;
  return STORY_PRIORITY_META[normalized] ?? STORY_PRIORITY_META.MEDIUM;
}

export interface ChangePhaseMeta {
  phase: Change['phase'];
  label: string;
  badgeClass: string;
  rowClass: string;
  isCancelled: boolean;
}

const CHANGE_PHASE_META: Record<Change['phase'], ChangePhaseMeta> = {
  PENDING: {
    phase: 'PENDING',
    label: 'Pending',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    rowClass: 'bg-slate-50 border-slate-200',
    isCancelled: false,
  },
  PLANNING: {
    phase: 'PLANNING',
    label: 'Planning',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    rowClass: 'bg-sky-50/40 border-sky-200/80',
    isCancelled: false,
  },
  BLOCKED: {
    phase: 'BLOCKED',
    label: 'Blocked',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    rowClass: 'bg-red-50/40 border-red-200/80',
    isCancelled: false,
  },
  READY: {
    phase: 'READY',
    label: 'Ready',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    rowClass: 'bg-blue-50/40 border-blue-200/80',
    isCancelled: false,
  },
  APPLYING: {
    phase: 'APPLYING',
    label: 'Applying',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    rowClass: 'bg-indigo-50/40 border-indigo-200/80',
    isCancelled: false,
  },
  VERIFYING: {
    phase: 'VERIFYING',
    label: 'Verifying',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    rowClass: 'bg-purple-50/40 border-purple-200/80',
    isCancelled: false,
  },
  ARCHIVED: {
    phase: 'ARCHIVED',
    label: 'Archived',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    rowClass: 'bg-emerald-50/40 border-emerald-200/80',
    isCancelled: false,
  },
  CANCELLED: {
    phase: 'CANCELLED',
    label: 'Cancelado',
    badgeClass: 'bg-slate-100 text-slate-500 border-slate-200 line-through',
    rowClass: 'bg-slate-50/60 border-slate-200/70 opacity-65',
    isCancelled: true,
  },
};

export function getChangePhaseMeta(phase?: Change['phase'] | string | null): ChangePhaseMeta {
  const normalized = String(phase ?? 'PENDING').trim().toUpperCase() as Change['phase'];
  return CHANGE_PHASE_META[normalized] ?? CHANGE_PHASE_META.PENDING;
}

export function parseExternalRefsInput(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(/[,\n]+/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(key);
    }
  }
  return result;
}

export function canCreateStoryForProject(
  profile: UserProfileResponse | undefined,
  isProfileError: boolean,
  projectKey?: string,
): boolean {
  if (!profile || isProfileError || !projectKey) {
    return false;
  }
  if (profile.is_system_admin) {
    return true;
  }
  const targetKey = projectKey.trim().toUpperCase();
  const membership = profile.project_memberships?.find(
    (item) => item.project_key.trim().toUpperCase() === targetKey,
  );
  if (!membership) {
    return false;
  }
  return (
    membership.role === 'OWNER' ||
    membership.role === 'ARCHITECT' ||
    membership.role === 'DEVELOPER'
  );
}

export function mapStoriesLoadError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403 || error.code === 'FORBIDDEN') {
      return 'No tienes permisos para consultar las historias de este proyecto.';
    }
    if (error.status === 404 || error.code === 'EPIC_NOT_FOUND') {
      return 'No se encontró el proyecto o la épica seleccionada.';
    }
    if (error.status === 422 || error.code === 'VALIDATION_ERROR') {
      return 'Los filtros aplicados no son válidos. Revisa los valores e intenta nuevamente.';
    }
    return 'No se pudieron cargar las historias del tablero. Intenta nuevamente.';
  }
  return 'No se pudo conectar con el servidor para cargar el tablero. Verifica tu conexión e intenta nuevamente.';
}

export function mapCreateStoryError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409 || error.code === 'PROJECT_ARCHIVED_READ_ONLY') {
      return 'El proyecto está archivado en modo solo lectura y no permite crear historias.';
    }
    if (error.status === 403 || error.code === 'FORBIDDEN') {
      return 'No tienes permisos para crear historias en este proyecto (se requiere rol DEVELOPER o superior).';
    }
    if (error.status === 422 || error.code === 'VALIDATION_ERROR') {
      return 'Los datos de la historia no son válidos. Verifica título, épica, prioridad y repositorios.';
    }
    if (error.status === 404) {
      return 'No se encontró el proyecto o alguna referencia indicada (épica o repositorio).';
    }
    return 'No se pudo crear la historia. Intenta nuevamente.';
  }
  return 'No se pudo conectar con el servidor para crear la historia. Verifica tu conexión e intenta nuevamente.';
}
