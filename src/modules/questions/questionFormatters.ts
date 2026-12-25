import { ApiError } from '../../services/apiClient';
import {
  OpenQuestion,
  QuestionAnswerSource,
  QuestionPhase,
  QuestionStatus,
  QuestionStatusFilter,
  QuestionSummaryResponse,
  UserProfileResponse,
} from '../../types';

export interface QuestionSourceBadgeMeta {
  source: QuestionAnswerSource;
  label: string;
  badgeClass: string;
}

const QUESTION_SOURCE_LABELS: Record<QuestionAnswerSource, string> = {
  HUMAN_WEB: 'Web',
  AUTO_RECOMMENDED: 'Recomendación auto',
  SERVICE_TOKEN: 'Servicio',
};

const QUESTION_SOURCE_CLASSES: Record<QuestionAnswerSource, string> = {
  HUMAN_WEB: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  AUTO_RECOMMENDED: 'bg-amber-50 text-amber-900 border-amber-300',
  SERVICE_TOKEN: 'bg-slate-100 text-slate-700 border-slate-300',
};

export function getQuestionAnswerSourceMeta(
  source?: QuestionAnswerSource | string | null,
  status?: QuestionStatus | string | null,
): QuestionSourceBadgeMeta | null {
  if (!source || !status || status === 'OPEN') {
    return null;
  }
  if (status !== 'ANSWERED' && status !== 'APPLIED' && status !== 'DISMISSED') {
    return null;
  }
  if (!(source in QUESTION_SOURCE_LABELS)) {
    return null;
  }
  const typedSource = source as QuestionAnswerSource;
  const badgeClass =
    status === 'DISMISSED'
      ? 'bg-slate-100 text-slate-600 border-slate-300'
      : QUESTION_SOURCE_CLASSES[typedSource];
  return {
    source: typedSource,
    label: `Origen: ${QUESTION_SOURCE_LABELS[typedSource]} (${typedSource})`,
    badgeClass,
  };
}

export interface QuestionStatusMeta {
  status: QuestionStatus;
  label: string;
  chipLabel: string;
  badgeClass: string;
  dotClass: string;
  activeChipClass: string;
  inactiveChipClass: string;
}

export interface QuestionStatusFilterOption {
  value: QuestionStatusFilter;
  label: string;
  dotClass?: string;
  activeClass: string;
  inactiveClass: string;
}

export const QUESTION_PHASES: ReadonlyArray<QuestionPhase> = [
  'DISCOVERY',
  'PROPOSAL',
  'SPECS',
  'DESIGN',
  'TASKS',
  'APPLY',
];

export const QUESTION_STATUS_META: Record<QuestionStatus, QuestionStatusMeta> = {
  OPEN: {
    status: 'OPEN',
    label: 'OPEN',
    chipLabel: 'Pendientes (OPEN)',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    dotClass: 'bg-amber-500',
    activeChipClass: 'bg-amber-600 text-white border-amber-600 shadow-sm',
    inactiveChipClass: 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100',
  },
  ANSWERED: {
    status: 'ANSWERED',
    label: 'ANSWERED · Pend. aplicar',
    chipLabel: 'Por aplicar (ANSWERED)',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    dotClass: 'bg-indigo-500',
    activeChipClass: 'bg-indigo-600 text-white border-indigo-600 shadow-sm',
    inactiveChipClass: 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100',
  },
  APPLIED: {
    status: 'APPLIED',
    label: 'APPLIED',
    chipLabel: 'Aplicadas (APPLIED)',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    dotClass: 'bg-emerald-500',
    activeChipClass: 'bg-emerald-600 text-white border-emerald-600 shadow-sm',
    inactiveChipClass: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100',
  },
  DISMISSED: {
    status: 'DISMISSED',
    label: 'DISMISSED',
    chipLabel: 'Descartadas (DISMISSED)',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-300',
    dotClass: 'bg-slate-400',
    activeChipClass: 'bg-slate-700 text-white border-slate-700 shadow-sm',
    inactiveChipClass: 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100',
  },
};

export const QUESTION_STATUS_FILTER_OPTIONS: ReadonlyArray<QuestionStatusFilterOption> = [
  {
    value: 'ALL',
    label: 'Todas',
    activeClass: 'bg-slate-900 text-white border-slate-900 shadow-sm',
    inactiveClass: 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
  },
  {
    value: 'OPEN',
    label: QUESTION_STATUS_META.OPEN.chipLabel,
    dotClass: QUESTION_STATUS_META.OPEN.dotClass,
    activeClass: QUESTION_STATUS_META.OPEN.activeChipClass,
    inactiveClass: QUESTION_STATUS_META.OPEN.inactiveChipClass,
  },
  {
    value: 'ANSWERED',
    label: QUESTION_STATUS_META.ANSWERED.chipLabel,
    dotClass: QUESTION_STATUS_META.ANSWERED.dotClass,
    activeClass: QUESTION_STATUS_META.ANSWERED.activeChipClass,
    inactiveClass: QUESTION_STATUS_META.ANSWERED.inactiveChipClass,
  },
  {
    value: 'APPLIED',
    label: QUESTION_STATUS_META.APPLIED.chipLabel,
    dotClass: QUESTION_STATUS_META.APPLIED.dotClass,
    activeClass: QUESTION_STATUS_META.APPLIED.activeChipClass,
    inactiveClass: QUESTION_STATUS_META.APPLIED.inactiveChipClass,
  },
  {
    value: 'DISMISSED',
    label: QUESTION_STATUS_META.DISMISSED.chipLabel,
    dotClass: QUESTION_STATUS_META.DISMISSED.dotClass,
    activeClass: QUESTION_STATUS_META.DISMISSED.activeChipClass,
    inactiveClass: QUESTION_STATUS_META.DISMISSED.inactiveChipClass,
  },
];

const VALID_STATUS_FILTERS = new Set<QuestionStatusFilter>([
  'ALL',
  'OPEN',
  'ANSWERED',
  'APPLIED',
  'DISMISSED',
]);

export function parseQuestionStatusFilter(raw?: string | null): QuestionStatusFilter {
  if (!raw) return 'OPEN';
  const normalized = raw.trim().toUpperCase() as QuestionStatusFilter;
  return VALID_STATUS_FILTERS.has(normalized) ? normalized : 'OPEN';
}

export function computeSummaryFromQuestions(questions: OpenQuestion[]): QuestionSummaryResponse {
  const summary: QuestionSummaryResponse = {
    ALL: questions.length,
    OPEN: 0,
    ANSWERED: 0,
    APPLIED: 0,
    DISMISSED: 0,
  };
  for (const question of questions) {
    if (question.status === 'OPEN') summary.OPEN += 1;
    else if (question.status === 'ANSWERED') summary.ANSWERED += 1;
    else if (question.status === 'APPLIED') summary.APPLIED += 1;
    else if (question.status === 'DISMISSED') summary.DISMISSED += 1;
  }
  return summary;
}

export function resolveSelectedOptionLabels(
  question: Pick<OpenQuestion, 'options' | 'selected_options'>,
): string[] {
  const selected = question.selected_options;
  if (!Array.isArray(selected) || selected.length === 0) {
    return [];
  }

  const labelById = new Map<string, string>();
  for (const option of question.options ?? []) {
    if (option && typeof option.id === 'string') {
      const label = option.label?.trim() || option.text?.trim() || option.id;
      labelById.set(option.id, label);
    }
  }

  const resolved: string[] = [];
  for (const item of selected) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (!trimmed) continue;
      resolved.push(labelById.get(trimmed) ?? trimmed);
      continue;
    }
    if (typeof item === 'number' || typeof item === 'boolean') {
      const text = String(item);
      resolved.push(labelById.get(text) ?? text);
      continue;
    }
    if (item && typeof item === 'object') {
      const record = item as { id?: unknown; label?: unknown; text?: unknown };
      const label = typeof record.label === 'string' ? record.label.trim() : '';
      const text = typeof record.text === 'string' ? record.text.trim() : '';
      const id = typeof record.id === 'string' ? record.id.trim() : '';
      if (label) {
        resolved.push(label);
      } else if (text) {
        resolved.push(text);
      } else if (id) {
        resolved.push(labelById.get(id) ?? id);
      }
    }
  }
  return resolved;
}

export function canAnswerQuestionForProject(
  profile: UserProfileResponse | undefined,
  isProfileError: boolean,
  projectKey?: string | null,
): boolean {
  if (!profile || isProfileError) {
    return false;
  }
  if (profile.is_system_admin) {
    return true;
  }
  const normalizedProject = projectKey?.trim().toUpperCase();
  if (!normalizedProject) {
    return false;
  }
  const membership = profile.project_memberships?.find(
    (item) => item.project_key.trim().toUpperCase() === normalizedProject,
  );
  return membership?.role === 'OWNER' || membership?.role === 'ARCHITECT';
}

export function getQuestionProjectPath(projectKey: string): string {
  return `/projects/${encodeURIComponent(projectKey)}`;
}

export function getQuestionStoryPath(projectKey: string, storyKey: string): string {
  return `/projects/${encodeURIComponent(projectKey)}/stories/${encodeURIComponent(storyKey)}`;
}

export function getQuestionChangePath(projectKey: string, changeKey: string): string {
  return `/projects/${encodeURIComponent(projectKey)}/changes/${encodeURIComponent(changeKey)}`;
}

export function getQuestionRepositoryPath(projectKey: string, repositoryName: string): string {
  return `/projects/${encodeURIComponent(projectKey)}/repositories/${encodeURIComponent(repositoryName)}`;
}

export function formatQuestionTimestamp(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('es-ES');
}

export function mapQuestionsLoadError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return 'Tu sesión no es válida. Inicia sesión nuevamente.';
    }
    if (error.status === 403 || error.code === 'FORBIDDEN') {
      return 'No tienes permisos para consultar las preguntas de este alcance.';
    }
    if (error.status === 404) {
      return 'No se encontró el proyecto solicitado.';
    }
    if (error.status === 422) {
      return 'Los filtros seleccionados no son válidos. Ajusta los criterios e intenta nuevamente.';
    }
    if (error.status >= 500) {
      return 'El servidor no pudo cargar las preguntas abiertas. Intenta nuevamente.';
    }
    return 'No se pudieron cargar las preguntas abiertas. Intenta nuevamente.';
  }
  return 'No se pudo conectar con el servidor para cargar las preguntas abiertas. Verifica tu conexión e intenta nuevamente.';
}

export function mapQuestionActionError(
  error: unknown,
  action: 'answer' | 'dismiss',
): string {
  const actionVerb = action === 'answer' ? 'registrar la respuesta' : 'descartar la pregunta';
  if (error instanceof ApiError) {
    if (error.code === 'PROJECT_ARCHIVED_READ_ONLY') {
      return 'El proyecto está archivado en modo solo lectura y no permite responder ni descartar preguntas.';
    }
    if (error.status === 403 || error.code === 'FORBIDDEN') {
      return 'No tienes permisos para responder o descartar preguntas en este proyecto (se requiere rol ARCHITECT o superior).';
    }
    if (error.status === 404 || error.code === 'QUESTION_NOT_FOUND') {
      return 'La pregunta ya no existe o no está disponible en tu alcance.';
    }
    if (error.status === 409) {
      return 'El estado de la pregunta cambió antes de completar la acción. Refresca e intenta nuevamente.';
    }
    if (error.status === 422) {
      return action === 'answer'
        ? 'Revisa la selección o el texto de tu respuesta antes de enviarla.'
        : 'No se pudo procesar el descarte con los datos actuales.';
    }
    if (error.status >= 500) {
      return `El servidor no pudo ${actionVerb}. Tu borrador se conservó; intenta nuevamente.`;
    }
    return `No se pudo ${actionVerb}. Tu borrador se conservó; intenta nuevamente.`;
  }
  return `No se pudo conectar con el servidor para ${actionVerb}. Tu borrador se conservó; verifica tu conexión e intenta nuevamente.`;
}
