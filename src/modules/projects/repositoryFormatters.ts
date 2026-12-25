import { ApiError } from '../../services/apiClient';
import {
  RepositoryGitHubStatus,
  RepositoryPublishedArtifact,
  UserProfileResponse,
} from '../../types';
import {
  formatRelativeNotificationTime,
  formatShortSha,
  resolveSafeExternalUrl,
} from '../notifications/notificationUtils';

export { formatShortSha, resolveSafeExternalUrl };

export interface GitHubStatusMeta {
  status: RepositoryGitHubStatus;
  label: string;
  shortLabel: string;
  badgeClass: string;
  dotClass: string;
}

export interface CiCheckMeta {
  label: string;
  badgeClass: string;
  tone: 'success' | 'error' | 'warning' | 'running' | 'neutral';
}

export interface ArtifactTypeMeta {
  label: string;
  badgeClass: string;
}

export interface GitHubSyncErrorInfo {
  message: string;
  showSettingsLink: boolean;
}

const GITHUB_STATUS_META: Record<RepositoryGitHubStatus, GitHubStatusMeta> = {
  CONNECTED: {
    status: 'CONNECTED',
    label: 'Conectado',
    shortLabel: 'Conectado',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  SYNCING: {
    status: 'SYNCING',
    label: 'Sincronizando',
    shortLabel: 'Sync',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dotClass: 'bg-indigo-500 animate-pulse',
  },
  ERROR: {
    status: 'ERROR',
    label: 'Error',
    shortLabel: 'Error',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    dotClass: 'bg-red-500',
  },
  NOT_CONNECTED: {
    status: 'NOT_CONNECTED',
    label: 'No conectado',
    shortLabel: 'Sin conexión',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
  },
};

export function getGitHubStatusMeta(status?: RepositoryGitHubStatus | string | null): GitHubStatusMeta {
  const normalized = String(status ?? 'NOT_CONNECTED').toUpperCase() as RepositoryGitHubStatus;
  return GITHUB_STATUS_META[normalized] ?? GITHUB_STATUS_META.NOT_CONNECTED;
}

export function getCiCheckMeta(status: string, conclusion?: string | null): CiCheckMeta {
  const normalizedConclusion = conclusion ? conclusion.trim().toUpperCase() : '';
  const normalizedStatus = status ? status.trim().toUpperCase() : '';

  if (normalizedConclusion === 'SUCCESS') {
    return {
      label: 'Aprobado',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      tone: 'success',
    };
  }
  if (
    normalizedConclusion === 'FAILURE' ||
    normalizedConclusion === 'STARTUP_FAILURE' ||
    normalizedConclusion === 'TIMED_OUT'
  ) {
    return {
      label: normalizedConclusion === 'TIMED_OUT' ? 'Tiempo agotado' : 'Falló',
      badgeClass: 'bg-red-50 text-red-700 border-red-200',
      tone: 'error',
    };
  }
  if (normalizedConclusion === 'CANCELLED') {
    return {
      label: 'Cancelado',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      tone: 'neutral',
    };
  }
  if (normalizedConclusion === 'ACTION_REQUIRED' || normalizedConclusion === 'STALE') {
    return {
      label: normalizedConclusion === 'ACTION_REQUIRED' ? 'Acción requerida' : 'Obsoleto',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      tone: 'warning',
    };
  }
  if (normalizedConclusion === 'SKIPPED' || normalizedConclusion === 'NEUTRAL') {
    return {
      label: normalizedConclusion === 'SKIPPED' ? 'Omitido' : 'Neutral',
      badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
      tone: 'neutral',
    };
  }
  if (normalizedStatus === 'IN_PROGRESS') {
    return {
      label: 'En progreso',
      badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      tone: 'running',
    };
  }
  if (
    normalizedStatus === 'QUEUED' ||
    normalizedStatus === 'WAITING' ||
    normalizedStatus === 'REQUESTED' ||
    normalizedStatus === 'PENDING'
  ) {
    return {
      label: 'En cola',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      tone: 'warning',
    };
  }
  return {
    label: normalizedConclusion || normalizedStatus || 'Desconocido',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    tone: 'neutral',
  };
}

export function getArtifactTypeMeta(artifactType: string): ArtifactTypeMeta {
  const normalized = String(artifactType ?? '').trim().toUpperCase();
  switch (normalized) {
    case 'CONTAINER':
      return {
        label: 'GHCR',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      };
    case 'NPM':
      return {
        label: 'npm',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      };
    case 'HELM':
      return {
        label: 'Helm',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
      };
    case 'RELEASE':
      return {
        label: 'Release',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    default:
      return {
        label: normalized || 'Artefacto',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

export function formatArtifactLabel(artifact?: RepositoryPublishedArtifact | null): string {
  if (!artifact) return '—';
  return artifact.version || artifact.tag_name || artifact.name || '—';
}

export function formatDurationSeconds(seconds?: number | null): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '—';
  }
  const rounded = Math.round(seconds);
  if (rounded < 60) {
    return `${rounded}s`;
  }
  if (rounded < 3600) {
    const mins = Math.floor(rounded / 60);
    const secs = rounded % 60;
    return secs === 0 ? `${mins}m` : `${mins}m ${secs}s`;
  }
  const hours = Math.floor(rounded / 3600);
  const mins = Math.floor((rounded % 3600) / 60);
  return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`;
}

export function formatRelativeDateTime(
  isoDate?: string | null,
  now: Date = new Date(),
): string {
  return formatRelativeNotificationTime(isoDate, now);
}

export function mapGitHubSyncError(error: unknown): GitHubSyncErrorInfo {
  if (error instanceof ApiError) {
    if (error.code === 'GITHUB_NOT_CONFIGURED') {
      return {
        message:
          'GitHub PAT no está configurado para este proyecto. Configúralo en Configuración del proyecto para habilitar la sincronización.',
        showSettingsLink: true,
      };
    }
    if (error.status === 409 || error.code === 'PROJECT_ARCHIVED_READ_ONLY') {
      return {
        message: 'El proyecto está archivado en modo solo lectura y no admite sincronización con GitHub.',
        showSettingsLink: false,
      };
    }
    if (error.status === 403 || error.code === 'FORBIDDEN') {
      return {
        message:
          'No tienes permisos para sincronizar con GitHub en este proyecto (se requiere rol DEVELOPER o superior).',
        showSettingsLink: false,
      };
    }
    if (error.code === 'GITHUB_REPOSITORY_NOT_FOUND') {
      return {
        message:
          'El repositorio no fue encontrado en GitHub o el PAT configurado no tiene acceso a él.',
        showSettingsLink: true,
      };
    }
    if (error.status === 404) {
      return {
        message: 'No se encontró el proyecto o repositorio solicitado.',
        showSettingsLink: false,
      };
    }
    if (error.status === 503 || error.code === 'SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED') {
      return {
        message:
          'El servidor no tiene configurada la clave de cifrado para leer el token de GitHub.',
        showSettingsLink: false,
      };
    }
    if (error.code === 'GITHUB_AUTH_FAILED') {
      return {
        message:
          'GitHub rechazó la autenticación del PAT configurado o el token carece de los permisos necesarios.',
        showSettingsLink: true,
      };
    }
    if (error.code === 'GITHUB_RATE_LIMITED') {
      return {
        message:
          'Se alcanzó el límite de peticiones de la API de GitHub. Intenta nuevamente en unos minutos.',
        showSettingsLink: false,
      };
    }
    if (error.status === 502 || error.code === 'GITHUB_API_ERROR') {
      return {
        message: 'No se pudo completar la comunicación con la API de GitHub. Intenta nuevamente.',
        showSettingsLink: false,
      };
    }
    return {
      message: 'No se pudo completar la sincronización con GitHub. Intenta nuevamente.',
      showSettingsLink: false,
    };
  }

  return {
    message:
      'No se pudo conectar con el servidor para sincronizar GitHub. Verifica la conectividad e intenta nuevamente.',
    showSettingsLink: false,
  };
}

export function mapRepositoryLoadError(error: unknown, resourceLabel: string): string {
  if (error instanceof ApiError) {
    if (error.status === 403 || error.code === 'FORBIDDEN') {
      return `No tienes permisos para consultar ${resourceLabel} en este proyecto.`;
    }
    if (error.status === 404) {
      return `No se encontró ${resourceLabel} solicitado.`;
    }
    if (error.status === 422) {
      return `Los filtros aplicados para ${resourceLabel} no son válidos.`;
    }
    return `No se pudo cargar ${resourceLabel}. Intenta nuevamente.`;
  }
  return `No se pudo conectar con el servidor para cargar ${resourceLabel}. Verifica tu conexión e intenta nuevamente.`;
}

export function canSyncGitHubForProject(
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

export function canEditRepositoryStitchForProject(
  profile: UserProfileResponse | undefined,
  isProfileError: boolean,
  projectKey?: string,
  isArchived = false,
): boolean {
  if (isArchived || !profile || isProfileError || !projectKey) {
    return false;
  }
  if (profile.is_system_admin) {
    return true;
  }
  const targetKey = projectKey.trim().toUpperCase();
  return Boolean(
    profile.project_memberships?.some(
      (item) => item.project_key.trim().toUpperCase() === targetKey && item.role === 'OWNER',
    ),
  );
}

export function mapRepositoryStitchError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409 || error.code === 'PROJECT_ARCHIVED_READ_ONLY') {
      return 'El proyecto está archivado en modo solo lectura y no permite modificar el vínculo de Stitch.';
    }
    if (error.status === 403 || error.code === 'FORBIDDEN') {
      return 'No tienes permisos para editar el proyecto Stitch de este repositorio (se requiere rol OWNER o Administrador del Sistema).';
    }
    if (error.status === 422 || error.code === 'VALIDATION_ERROR') {
      return 'El formato de stitch_project_id no es válido. Usa un ID, projects/<id> o una URL canónica https://stitch.withgoogle.com/projects/<id>.';
    }
    if (error.status === 404 || error.code === 'REPOSITORY_NOT_FOUND') {
      return 'No se encontró el repositorio solicitado.';
    }
    return 'No se pudo actualizar el vínculo de Stitch del repositorio. Intenta nuevamente.';
  }
  return 'No se pudo conectar con el servidor para actualizar el vínculo de Stitch. Verifica la conectividad e intenta nuevamente.';
}

export function formatShortStitchId(id?: string | null): string {
  if (!id) return '';
  const trimmed = id.trim();
  if (trimmed.length <= 12) return trimmed;
  return `${trimmed.slice(0, 6)}…${trimmed.slice(-4)}`;
}
