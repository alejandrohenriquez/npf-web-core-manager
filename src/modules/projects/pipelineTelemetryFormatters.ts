import { ApiError } from '../../services/apiClient';
import {
  PipelineBottleneckSeverity,
  PipelineTelemetryPhase,
  PipelineTelemetryWindow,
} from '../../types';

export interface TelemetryWindowOption {
  value: PipelineTelemetryWindow;
  label: string;
}

export const TELEMETRY_WINDOW_OPTIONS: ReadonlyArray<TelemetryWindowOption> = [
  { value: '7', label: '7d' },
  { value: '30', label: '30d' },
  { value: '90', label: '90d' },
  { value: 'all', label: 'Todo' },
];

export const TELEMETRY_PHASES_ORDER: ReadonlyArray<PipelineTelemetryPhase> = [
  'PLANNING',
  'APPLYING',
  'VERIFYING',
];

export function formatDurationHours(
  hours: number | null | undefined,
  seconds?: number | null,
): string {
  if (hours === null || hours === undefined || !Number.isFinite(hours) || hours < 0) {
    return '—';
  }
  if (hours < 1) {
    const effectiveSeconds =
      seconds !== null && seconds !== undefined && Number.isFinite(seconds) && seconds >= 0
        ? seconds
        : hours * 3600;
    if (effectiveSeconds === 0) return '0m';
    if (effectiveSeconds < 60) return '< 1m';
    const mins = Math.round(effectiveSeconds / 60);
    return mins >= 60 ? `${hours.toFixed(1)} h` : `${mins}m`;
  }
  return `${hours.toFixed(1)} h`;
}

export function formatRatePct(ratePct: number | null | undefined): string {
  if (ratePct === null || ratePct === undefined || !Number.isFinite(ratePct)) {
    return '—';
  }
  return `${ratePct.toFixed(1)}%`;
}

export function formatSharePct(sharePct: number | null | undefined): string {
  if (sharePct === null || sharePct === undefined || !Number.isFinite(sharePct)) {
    return '—';
  }
  return `${sharePct.toFixed(1)}%`;
}

export interface FormattedTelemetryTrend {
  text: string;
  direction: 'UP' | 'DOWN' | 'FLAT';
}

export function formatTelemetryTrend(
  trendPct: number | null | undefined,
  direction: 'UP' | 'DOWN' | 'FLAT' | null | undefined,
): FormattedTelemetryTrend | null {
  if (
    trendPct === null ||
    trendPct === undefined ||
    !Number.isFinite(trendPct) ||
    !direction
  ) {
    return null;
  }
  const rounded = Number.isInteger(trendPct)
    ? String(trendPct)
    : trendPct.toFixed(1).replace(/\.0$/, '');
  const text = trendPct > 0 ? `+${rounded}%` : `${rounded}%`;
  return { text, direction };
}

export function formatModelDisplayLabel(
  model: string | null | undefined,
  isAttributed: boolean,
): string {
  if (!isAttributed || !model || model.trim() === '') {
    return 'Sin modelo atribuido';
  }
  return model.trim();
}

export function formatAgentDisplayLabel(agentName: string | null | undefined): string {
  if (!agentName || agentName.trim() === '') {
    return 'Sin agente';
  }
  return agentName.trim();
}

export function formatAuthorTypeLabel(authorType: string): string {
  const normalized = authorType.trim().toUpperCase();
  if (normalized === 'ANTIGRAVITY') return 'Agente';
  if (normalized === 'USER') return 'Usuario';
  if (normalized === 'SYSTEM') return 'Sistema';
  return authorType;
}

export interface BottleneckBadgeMeta {
  label: PipelineBottleneckSeverity;
  containerClass: string;
  badgeClass: string;
  iconClass: string;
}

export function getBottleneckBadgeMeta(
  severity: PipelineBottleneckSeverity,
): BottleneckBadgeMeta {
  if (severity === 'CRITICAL') {
    return {
      label: 'CRITICAL',
      containerClass: 'bg-red-50/90 border-red-200 text-red-950',
      badgeClass: 'bg-red-100 text-red-800 border-red-300',
      iconClass: 'text-red-600',
    };
  }
  if (severity === 'WARNING') {
    return {
      label: 'WARNING',
      containerClass: 'bg-amber-50/90 border-amber-200 text-amber-950',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
      iconClass: 'text-amber-600',
    };
  }
  return {
    label: 'INFO',
    containerClass: 'bg-sky-50/90 border-sky-200 text-sky-950',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-300',
    iconClass: 'text-sky-600',
  };
}

export function formatTelemetryTimestamp(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-CL', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function mapPipelineTelemetryError(err: unknown, projectKey?: string): string {
  const projectLabel = projectKey ? ` ${projectKey}` : '';
  if (err instanceof ApiError) {
    if (err.status === 404 && err.code === 'PROJECT_NOT_FOUND') {
      return `No se encontró el proyecto${projectLabel} para calcular telemetría.`;
    }
    if (err.status === 404) {
      return 'Telemetría del pipeline no disponible aún en este servidor (requiere npf-svc-core-manager >= 0.16.0).';
    }
    if (err.status === 403) {
      return 'No tienes permisos suficientes para consultar la telemetría del pipeline.';
    }
    if (err.status === 401) {
      return 'Tu sesión ha expirado. Vuelve a iniciar sesión para continuar.';
    }
    if (err.status === 422) {
      return 'La ventana de telemetría seleccionada no es válida.';
    }
    if (err.status >= 500) {
      return 'El servidor no pudo calcular la telemetría del pipeline. Intenta nuevamente en unos segundos.';
    }
    return 'No se pudo cargar la telemetría del pipeline. Revisa la conexión e intenta nuevamente.';
  }
  if (err instanceof Error && /network|fetch|timeout|abort/i.test(err.message)) {
    return 'No se pudo conectar con el servidor para cargar la telemetría del pipeline.';
  }
  return 'No se pudo cargar la telemetría del pipeline.';
}
