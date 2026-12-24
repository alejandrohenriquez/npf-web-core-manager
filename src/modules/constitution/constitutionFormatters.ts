import { ApiError } from '../../services/apiClient';
import {
  ConstitutionCategoryFilter,
  ConstitutionPrincipleCategory,
} from '../../types';
import { canReviewArtifactsForProject } from '../changes/changeFormatters';
import { formatShortSha } from '../notifications/notificationUtils';

export { canReviewArtifactsForProject, formatShortSha };

export const CONSTITUTION_AMENDMENT_SLUG_RE = /^[a-z0-9][a-z0-9-]{1,118}[a-z0-9]$/;
export const CONSTITUTION_PRINCIPLE_CODE_RE = /^[A-Z][A-Z0-9_-]{0,19}$/;

export interface ConstitutionCategoryMeta {
  key: ConstitutionCategoryFilter;
  label: string;
  shortLabel: string;
  badgeClass: string;
  activePillClass: string;
}

export const CONSTITUTION_CATEGORY_ORDER: ReadonlyArray<ConstitutionCategoryFilter> = [
  'ALL',
  'D',
  'A',
  'S',
  'Q',
  'PROHIBITIONS',
];

export const CONSTITUTION_CATEGORY_META: Record<
  ConstitutionCategoryFilter,
  ConstitutionCategoryMeta
> = {
  ALL: {
    key: 'ALL',
    label: 'Todos',
    shortLabel: 'Todos',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    activePillClass: 'bg-white text-indigo-700 shadow-sm border border-indigo-200/80',
  },
  D: {
    key: 'D',
    label: 'Dominio [D]',
    shortLabel: 'D',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    activePillClass: 'bg-white text-indigo-700 shadow-sm border border-indigo-200/80',
  },
  A: {
    key: 'A',
    label: 'Arquitectura [A]',
    shortLabel: 'A',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    activePillClass: 'bg-white text-sky-700 shadow-sm border border-sky-200/80',
  },
  S: {
    key: 'S',
    label: 'Seguridad [S]',
    shortLabel: 'S',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    activePillClass: 'bg-white text-amber-800 shadow-sm border border-amber-200/80',
  },
  Q: {
    key: 'Q',
    label: 'Calidad [Q]',
    shortLabel: 'Q',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    activePillClass: 'bg-white text-emerald-700 shadow-sm border border-emerald-200/80',
  },
  PROHIBITIONS: {
    key: 'PROHIBITIONS',
    label: 'Prohibiciones',
    shortLabel: 'P',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    activePillClass: 'bg-white text-red-700 shadow-sm border border-red-200/80',
  },
};

export function getPrincipleCategoryMeta(category: ConstitutionPrincipleCategory) {
  return CONSTITUTION_CATEGORY_META[category];
}

export interface ConstitutionStatusMeta {
  label: string;
  dotClass: string;
  textClass: string;
  badgeClass: string;
}

export function getConstitutionStatusMeta(status?: string | null): ConstitutionStatusMeta {
  const normalized = (status ?? '').trim().toUpperCase();
  if (normalized === 'ACTIVE' || normalized === 'VIGENTE') {
    return {
      label: 'Vigente',
      dotClass: 'bg-emerald-500',
      textClass: 'text-emerald-700',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (normalized === 'DRAFT' || normalized === 'BORRADOR') {
    return {
      label: 'Borrador',
      dotClass: 'bg-amber-500',
      textClass: 'text-amber-800',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  if (normalized === 'DEPRECATED' || normalized === 'OBSOLETO' || normalized === 'ARCHIVED') {
    return {
      label: 'Obsoleta',
      dotClass: 'bg-slate-400',
      textClass: 'text-slate-600',
      badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    };
  }
  return {
    label: normalized || 'Sin estado',
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-600',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  };
}

export function slugifySectionAnchor(section: string): string {
  const normalized = section
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `section-${normalized || 'general'}`;
}

export function extractGovernanceSectionMarkdown(content?: string | null): string | null {
  if (!content) return null;
  const lines = content.split(/\r?\n/);
  let capturing = false;
  const collected: string[] = [];

  for (const line of lines) {
    const h2Match = /^##\s+(.+?)\s*$/.exec(line);
    if (h2Match) {
      if (capturing) {
        break;
      }
      if (/gobernanza/i.test(h2Match[1])) {
        capturing = true;
      }
      continue;
    }
    if (capturing) {
      collected.push(line);
    }
  }

  if (!capturing) return null;
  const result = collected.join('\n').trim();
  return result.length > 0 ? result : null;
}

export function parseTargetPrinciplesInput(raw: string): {
  codes: string[];
  invalid: string[];
} {
  const tokens = raw
    .split(/[\s,]+/)
    .map((token) => token.trim())
    .filter(Boolean);

  const codes: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();

  for (const token of tokens) {
    const normalized = token.replace(/^\[+|\]+$/g, '').trim().toUpperCase();
    if (!normalized) continue;
    if (!CONSTITUTION_PRINCIPLE_CODE_RE.test(normalized)) {
      if (!invalid.includes(token)) {
        invalid.push(token);
      }
      continue;
    }
    if (!seen.has(normalized)) {
      seen.add(normalized);
      codes.push(normalized);
    }
  }

  return { codes, invalid };
}

export function validateAmendmentSlug(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!CONSTITUTION_AMENDMENT_SLUG_RE.test(trimmed)) {
    return 'El slug debe estar en kebab-case minúsculas (3 a 120 caracteres: letras a-z, números 0-9 y guiones internos).';
  }
  return null;
}

export function formatSyncedTimestamp(iso?: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);
}

export function formatConstitutionShortSha(raw?: string | null): string {
  return formatShortSha(raw, 12) ?? '—';
}

export function getConstitutionChangeInspectPath(projectKey: string, changeRef: string): string {
  return `/projects/${encodeURIComponent(projectKey)}/changes/${encodeURIComponent(changeRef)}`;
}

export function mapConstitutionLoadError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403 || error.code === 'FORBIDDEN') {
      return 'No tienes permisos para consultar la Constitución de este proyecto.';
    }
    if (error.code === 'CONSTITUTION_SECTION_NOT_FOUND') {
      return 'No se encontró la sección solicitada en la Constitución del proyecto.';
    }
    if (error.status === 404) {
      return 'No se encontró el proyecto solicitado.';
    }
    if (error.status === 422 || error.code === 'VALIDATION_ERROR') {
      return 'Los filtros seleccionados no son válidos. Ajusta los criterios e intenta nuevamente.';
    }
    return 'No se pudo cargar la Constitución del proyecto. Intenta nuevamente.';
  }
  return 'No se pudo conectar con el servidor para cargar la Constitución. Verifica tu conexión e intenta nuevamente.';
}

export interface ConstitutionAmendmentErrorInfo {
  message: string;
  showRepositoriesLink: boolean;
}

export function mapConstitutionAmendmentError(error: unknown): ConstitutionAmendmentErrorInfo {
  if (error instanceof ApiError) {
    if (error.status === 403 || error.code === 'FORBIDDEN') {
      return {
        message:
          'No tienes permisos para proponer enmiendas en este proyecto (se requiere rol ARCHITECT, OWNER o administrador del sistema).',
        showRepositoriesLink: false,
      };
    }
    if (error.code === 'STORY_NOT_FOUND' || error.status === 404) {
      return {
        message:
          'La historia de referencia indicada no existe en este proyecto. Verifica el identificador e intenta nuevamente.',
        showRepositoriesLink: false,
      };
    }
    if (error.code === 'PROJECT_ARCHIVED_READ_ONLY') {
      return {
        message:
          'El proyecto está archivado en modo solo lectura y no admite propuestas de enmienda.',
        showRepositoriesLink: false,
      };
    }
    if (error.code === 'CONSTITUTION_REPOSITORY_NOT_CONFIGURED') {
      return {
        message:
          'El proyecto no tiene un repositorio de Constitución configurado. Vincula uno en el Mapa de Repositorios antes de proponer enmiendas.',
        showRepositoriesLink: true,
      };
    }
    if (error.code === 'CHANGE_ALREADY_EXISTS' || error.status === 409) {
      return {
        message:
          'Ya existe un Change con ese slug en el repositorio de Constitución. Usa un slug diferente.',
        showRepositoriesLink: false,
      };
    }
    if (error.status === 422 || error.code === 'VALIDATION_ERROR') {
      return {
        message:
          'Revisa los campos de la propuesta de enmienda: longitudes mínimas/máximas o formato del slug.',
        showRepositoriesLink: false,
      };
    }
    return {
      message: 'No se pudo crear el borrador de enmienda. Intenta nuevamente.',
      showRepositoriesLink: false,
    };
  }

  return {
    message:
      'No se pudo conectar con el servidor para crear la propuesta de enmienda. Verifica tu conexión e intenta nuevamente.',
    showRepositoriesLink: false,
  };
}
