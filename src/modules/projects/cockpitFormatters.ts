import { ApiError } from '../../services/apiClient';
import {
  DashboardExecutionQueueItem,
  DashboardExecutionState,
  DashboardPhaseBreakdown,
  DashboardProgressSummary,
  DashboardThroughput,
  RealtimeConnectionState,
} from '../../types';

export const OPENSPEC_SIX_PHASES = [
  'PENDING',
  'PLANNING',
  'READY',
  'APPLYING',
  'VERIFYING',
  'ARCHIVED',
] as const;

export type OpenSpecSixPhase = (typeof OPENSPEC_SIX_PHASES)[number];
export type CockpitThroughputWindow = '24H' | '7D';
export type CockpitThroughputMetric = 'TASKS' | 'CHANGES' | 'STORIES';
export type CockpitPendingGroupingMode = 'STATUS' | 'MODULE';
export type TrendDirection = 'UP' | 'DOWN' | 'FLAT';

export interface PhaseMeta {
  phase: OpenSpecSixPhase;
  label: string;
  shortLabel: string;
  barClass: string;
  dotClass: string;
  textClass: string;
  description: string;
}

const PHASE_META_MAP: Record<OpenSpecSixPhase, PhaseMeta> = {
  PENDING: {
    phase: 'PENDING',
    label: 'Pending',
    shortLabel: 'Pending',
    barClass: 'bg-slate-300',
    dotClass: 'bg-slate-300',
    textClass: 'text-slate-600',
    description: 'En cola inicial sin planificación iniciada',
  },
  PLANNING: {
    phase: 'PLANNING',
    label: 'Planning',
    shortLabel: 'Planning',
    barClass: 'bg-sky-400',
    dotClass: 'bg-sky-400',
    textClass: 'text-sky-700',
    description: 'Artefactos de diseño y tareas en elaboración',
  },
  READY: {
    phase: 'READY',
    label: 'Ready',
    shortLabel: 'Ready',
    barClass: 'bg-amber-400',
    dotClass: 'bg-amber-400',
    textClass: 'text-amber-700',
    description: 'Plan listo para implementación',
  },
  APPLYING: {
    phase: 'APPLYING',
    label: 'Applying',
    shortLabel: 'Applying',
    barClass: 'bg-indigo-500',
    dotClass: 'bg-indigo-500',
    textClass: 'text-indigo-700',
    description: 'Implementación activa de tareas',
  },
  VERIFYING: {
    phase: 'VERIFYING',
    label: 'Verifying',
    shortLabel: 'Verifying',
    barClass: 'bg-purple-500',
    dotClass: 'bg-purple-500',
    textClass: 'text-purple-700',
    description: 'Verificación y auditoría antes de archivar',
  },
  ARCHIVED: {
    phase: 'ARCHIVED',
    label: 'Archived',
    shortLabel: 'Archived',
    barClass: 'bg-emerald-500',
    dotClass: 'bg-emerald-500',
    textClass: 'text-emerald-700',
    description: 'Cerrado y consolidado en especificaciones principales',
  },
};

export function getPhaseMeta(phase: string): PhaseMeta {
  const normalized = phase.trim().toUpperCase() as OpenSpecSixPhase;
  return (
    PHASE_META_MAP[normalized] ?? {
      phase: 'PENDING',
      label: phase,
      shortLabel: phase,
      barClass: 'bg-slate-300',
      dotClass: 'bg-slate-300',
      textClass: 'text-slate-600',
      description: 'Estado de fase OpenSpec',
    }
  );
}

export function buildPhaseDistribution(
  progressSummary?: Partial<DashboardProgressSummary> | null,
): DashboardPhaseBreakdown[] | null {
  const raw = progressSummary?.phase_distribution;
  if (!Array.isArray(raw) || raw.length === 0) {
    return null;
  }

  const byPhase = new Map<string, DashboardPhaseBreakdown>();
  for (const item of raw) {
    if (!item || typeof item.phase !== 'string') continue;
    const key = item.phase.trim().toUpperCase();
    byPhase.set(key, {
      phase: key,
      stories_count: Math.max(0, Number(item.stories_count) || 0),
      changes_count: Math.max(0, Number(item.changes_count) || 0),
      tasks_total: Math.max(0, Number(item.tasks_total) || 0),
      tasks_completed: Math.max(0, Number(item.tasks_completed) || 0),
    });
  }

  return OPENSPEC_SIX_PHASES.map(
    (phase) =>
      byPhase.get(phase) ?? {
        phase,
        stories_count: 0,
        changes_count: 0,
        tasks_total: 0,
        tasks_completed: 0,
      },
  );
}

export interface ExecutionStateMeta {
  label: string;
  className: string;
}

const EXECUTION_STATE_META_MAP: Record<DashboardExecutionState, ExecutionStateMeta> = {
  IN_PROGRESS: {
    label: 'En curso',
    className: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  },
  READY: {
    label: 'Lista',
    className: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  NEEDS_APPROVAL: {
    label: 'Aprobación',
    className: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  BLOCKED_QUESTION: {
    label: 'Pregunta',
    className: 'bg-red-100 text-red-800 border-red-200',
  },
  VERIFYING: {
    label: 'Verifying',
    className: 'bg-purple-100 text-purple-800 border-purple-200',
  },
  PLANNING: {
    label: 'Planning',
    className: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  PENDING: {
    label: 'Pendiente',
    className: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  BLOCKED_DEPENDENCY: {
    label: 'Espera dep.',
    className: 'bg-orange-100 text-orange-800 border-orange-200',
  },
};

export function getExecutionStateMeta(state: string): ExecutionStateMeta {
  const normalized = state.trim().toUpperCase() as DashboardExecutionState;
  return (
    EXECUTION_STATE_META_MAP[normalized] ?? {
      label: state,
      className: 'bg-slate-100 text-slate-700 border-slate-200',
    }
  );
}

export interface PendingQueueGroup {
  id: string;
  label: string;
  color?: string;
  items: DashboardExecutionQueueItem[];
}

export function groupPendingQueue(
  items: DashboardExecutionQueueItem[],
  mode: CockpitPendingGroupingMode,
): PendingQueueGroup[] {
  if (mode === 'STATUS') {
    const buckets: PendingQueueGroup[] = [
      { id: 'ACTIVE', label: 'En curso / Listas', color: '#4f46e5', items: [] },
      { id: 'PLANNING', label: 'En planificación', color: '#0284c7', items: [] },
      { id: 'PENDING', label: 'Cola inicial (PENDING)', color: '#64748b', items: [] },
      { id: 'BLOCKED', label: 'Espera dependencia / Revisión', color: '#ea580c', items: [] },
    ];

    for (const story of items) {
      if (
        story.execution_state === 'IN_PROGRESS' ||
        story.execution_state === 'READY' ||
        story.execution_state === 'VERIFYING'
      ) {
        buckets[0].items.push(story);
      } else if (story.execution_state === 'PLANNING') {
        buckets[1].items.push(story);
      } else if (story.execution_state === 'PENDING') {
        buckets[2].items.push(story);
      } else {
        buckets[3].items.push(story);
      }
    }

    return buckets.filter((bucket) => bucket.items.length > 0);
  }

  const byModule = new Map<string, PendingQueueGroup>();
  for (const story of items) {
    const modKey = story.epic?.key || '__NO_EPIC__';
    const existing = byModule.get(modKey);
    if (existing) {
      existing.items.push(story);
    } else {
      byModule.set(modKey, {
        id: modKey,
        label: story.epic ? `${story.epic.key}: ${story.epic.title}` : 'Sin módulo / épica',
        color: story.epic?.color || '#94a3b8',
        items: [story],
      });
    }
  }
  return Array.from(byModule.values()).sort((a, b) => b.items.length - a.items.length);
}

export interface ThroughputSummary {
  total: number;
  previousTotal: number | null;
  trendPct: number;
  trendDirection: TrendDirection;
  tasksPerHour24h: number;
  tasksPerDay7d: number;
  changesCompleted24h: number;
  changesCompleted7d: number;
  storiesCompleted24h: number;
  storiesCompleted7d: number;
  avgChangeCycleMinutes: number | null;
}

export function getThroughputSummary(
  throughput: DashboardThroughput | null | undefined,
  window: CockpitThroughputWindow,
  metric: CockpitThroughputMetric,
): ThroughputSummary {
  const safeTasks24h = throughput?.tasks_completed_24h ?? 0;
  const safeTasks7d = throughput?.tasks_completed_7d ?? 0;
  const safeChanges24h = throughput?.changes_completed_24h ?? 0;
  const safeChanges7d = throughput?.changes_completed_7d ?? 0;
  const safeStories24h = throughput?.stories_completed_24h ?? 0;
  const safeStories7d = throughput?.stories_completed_7d ?? 0;

  if (window === '7D') {
    const total =
      metric === 'TASKS' ? safeTasks7d : metric === 'CHANGES' ? safeChanges7d : safeStories7d;
    const rawPrev =
      metric === 'TASKS'
        ? throughput?.tasks_completed_prev_7d
        : metric === 'CHANGES'
          ? throughput?.changes_completed_prev_7d
          : throughput?.stories_completed_prev_7d;
    const trendPct =
      typeof throughput?.trend_7d_pct === 'number' && Number.isFinite(throughput.trend_7d_pct)
        ? throughput.trend_7d_pct
        : 0;
    const trendDirection: TrendDirection =
      throughput?.trend_7d_direction === 'UP' ||
      throughput?.trend_7d_direction === 'DOWN' ||
      throughput?.trend_7d_direction === 'FLAT'
        ? throughput.trend_7d_direction
        : trendPct > 0
          ? 'UP'
          : trendPct < 0
            ? 'DOWN'
            : 'FLAT';

    return {
      total,
      previousTotal: typeof rawPrev === 'number' && Number.isFinite(rawPrev) ? rawPrev : null,
      trendPct,
      trendDirection,
      tasksPerHour24h: throughput?.tasks_per_hour_24h ?? 0,
      tasksPerDay7d: throughput?.tasks_per_day_7d ?? 0,
      changesCompleted24h: safeChanges24h,
      changesCompleted7d: safeChanges7d,
      storiesCompleted24h: safeStories24h,
      storiesCompleted7d: safeStories7d,
      avgChangeCycleMinutes: throughput?.avg_change_cycle_minutes ?? null,
    };
  }

  const total =
    metric === 'TASKS' ? safeTasks24h : metric === 'CHANGES' ? safeChanges24h : safeStories24h;
  const trendPct =
    typeof throughput?.trend_pct === 'number' && Number.isFinite(throughput.trend_pct)
      ? throughput.trend_pct
      : 0;
  const trendDirection: TrendDirection =
    throughput?.trend_direction === 'UP' ||
    throughput?.trend_direction === 'DOWN' ||
    throughput?.trend_direction === 'FLAT'
      ? throughput.trend_direction
      : trendPct > 0
        ? 'UP'
        : trendPct < 0
          ? 'DOWN'
          : 'FLAT';

  return {
    total,
    previousTotal: null,
    trendPct,
    trendDirection,
    tasksPerHour24h: throughput?.tasks_per_hour_24h ?? 0,
    tasksPerDay7d: throughput?.tasks_per_day_7d ?? 0,
    changesCompleted24h: safeChanges24h,
    changesCompleted7d: safeChanges7d,
    storiesCompleted24h: safeStories24h,
    storiesCompleted7d: safeStories7d,
    avgChangeCycleMinutes: throughput?.avg_change_cycle_minutes ?? null,
  };
}

export function formatTrendBadge(pct?: number | null, direction?: TrendDirection): string {
  const safePct = typeof pct === 'number' && Number.isFinite(pct) ? pct : 0;
  const rounded = Number.isInteger(safePct) ? String(safePct) : safePct.toFixed(1).replace(/\.0$/, '');
  if (safePct > 0 || (direction === 'UP' && safePct > 0)) {
    return `+${rounded}%`;
  }
  return `${rounded}%`;
}

export function formatActiveAgentLabel(agentName?: string | null): string | null {
  if (!agentName) return null;
  const trimmed = agentName.trim();
  if (!trimmed) return null;
  return trimmed.replace(/^npf-/, '').replace(/-agent$/, '') || trimmed;
}

export interface RealtimeBadgeMeta {
  label: string;
  className: string;
  dotClass: string;
}

export function formatRealtimeBadge(connectionState: RealtimeConnectionState): RealtimeBadgeMeta {
  if (connectionState === 'CONNECTED') {
    return {
      label: 'Live',
      className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      dotClass: 'bg-emerald-500 animate-pulse',
    };
  }
  if (connectionState === 'CONNECTING' || connectionState === 'RECONNECTING') {
    return {
      label: 'Reconectando',
      className: 'bg-amber-50 text-amber-800 border-amber-200',
      dotClass: 'bg-amber-500 animate-pulse',
    };
  }
  return {
    label: 'Polling',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
  };
}

export function mapCockpitError(err: unknown, projectKey?: string): string {
  const projectLabel = projectKey ? ` para ${projectKey}` : '';
  if (err instanceof ApiError) {
    if (err.status === 404) {
      return `No se encontró el proyecto${projectLabel}.`;
    }
    if (err.status === 403) {
      return `No tienes permisos suficientes para consultar el Cockpit${projectLabel}.`;
    }
    if (err.status === 401) {
      return 'Tu sesión ha expirado. Vuelve a iniciar sesión para continuar.';
    }
    if (err.status >= 500) {
      return `El servidor no pudo cargar el Dashboard Operativo${projectLabel}. Intenta nuevamente en unos segundos.`;
    }
    return `No se pudo cargar el Dashboard Operativo${projectLabel}. Revisa la conexión e intenta nuevamente.`;
  }
  if (err instanceof Error && /network|fetch|timeout|abort/i.test(err.message)) {
    return `No se pudo conectar con el servidor para cargar el Dashboard Operativo${projectLabel}.`;
  }
  return `No se pudo cargar el Dashboard Operativo${projectLabel}.`;
}
