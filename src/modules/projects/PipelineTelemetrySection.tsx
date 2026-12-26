import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Bot,
  Clock,
  Cpu,
  FolderGit2,
  Info,
  Minus,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { usePipelineMetricsQuery } from '../../hooks/usePipelineMetricsQuery';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import {
  PhaseDurationMetric,
  PipelineTelemetryPhase,
  PipelineTelemetryWindow,
} from '../../types';
import {
  formatAgentDisplayLabel,
  formatAuthorTypeLabel,
  formatDurationHours,
  formatModelDisplayLabel,
  formatRatePct,
  formatSharePct,
  formatTelemetryTimestamp,
  formatTelemetryTrend,
  getBottleneckBadgeMeta,
  mapPipelineTelemetryError,
  TELEMETRY_PHASES_ORDER,
  TELEMETRY_WINDOW_OPTIONS,
} from './pipelineTelemetryFormatters';

interface PipelineTelemetrySectionProps {
  projectKey: string;
}

const PHASE_ACCENT_CLASS: Record<PipelineTelemetryPhase, string> = {
  PLANNING: 'bg-sky-50 text-sky-800 border-sky-200',
  APPLYING: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  VERIFYING: 'bg-purple-50 text-purple-800 border-purple-200',
};

function getTrendBadgeClass(direction: 'UP' | 'DOWN' | 'FLAT'): string {
  if (direction === 'UP') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (direction === 'DOWN') return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

export const PipelineTelemetrySection: React.FC<PipelineTelemetrySectionProps> = ({
  projectKey,
}) => {
  const [windowDays, setWindowDays] = useState<PipelineTelemetryWindow>('30');
  const [hoveredBucketIdx, setHoveredBucketIdx] = useState<number | null>(null);

  const encodedProjectKey = encodeURIComponent(projectKey);
  const { data, isLoading, isError, error, refetch, isFetching } = usePipelineMetricsQuery(
    projectKey,
    windowDays,
  );

  const hasValidPayload = Boolean(data && data.throughput && data.retries);

  const orderedPhaseMetrics = useMemo<PhaseDurationMetric[]>(() => {
    const byPhase = new Map<PipelineTelemetryPhase, PhaseDurationMetric>();
    const rawMetrics =
      hasValidPayload && Array.isArray(data?.phase_durations) ? data.phase_durations : [];
    for (const metric of rawMetrics) {
      byPhase.set(metric.phase, metric);
    }
    return TELEMETRY_PHASES_ORDER.map(
      (phase) =>
        byPhase.get(phase) ?? {
          phase,
          sample_count: 0,
          avg_seconds: null,
          median_seconds: null,
          avg_hours: null,
          median_hours: null,
          active_count: 0,
        },
    );
  }, [data?.phase_durations, hasValidPayload]);

  const byPeriod =
    hasValidPayload && Array.isArray(data?.throughput.by_period)
      ? data.throughput.by_period
      : [];
  const byRepository =
    hasValidPayload && Array.isArray(data?.throughput.by_repository)
      ? data.throughput.by_repository
      : [];
  const agentDistribution =
    hasValidPayload && Array.isArray(data?.agent_distribution)
      ? data.agent_distribution
      : [];
  const modelDistribution =
    hasValidPayload && Array.isArray(data?.model_distribution)
      ? data.model_distribution
      : [];
  const activeAgentsSnapshot =
    hasValidPayload && Array.isArray(data?.active_agents_snapshot)
      ? data.active_agents_snapshot
      : [];
  const maxPeriodCount = useMemo(
    () => Math.max(1, ...byPeriod.map((item) => item.archived_changes_count)),
    [byPeriod],
  );

  const trend = hasValidPayload
    ? formatTelemetryTrend(data?.throughput.trend_pct, data?.throughput.trend_direction)
    : null;
  const bottleneck = hasValidPayload ? (data?.throughput.bottleneck ?? null) : null;
  const bottleneckMeta = bottleneck ? getBottleneckBadgeMeta(bottleneck.severity) : null;
  const dq = hasValidPayload ? data?.data_quality : undefined;

  return (
    <section
      data-container="pipeline-telemetry-section"
      aria-label="Telemetría operativa del pipeline"
      className="flex flex-col gap-3 min-w-0 pt-2"
    >
      {/* Header & Window Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-2">
              <h2 className="text-sm font-bold text-slate-900">Telemetría del Pipeline</h2>
              {hasValidPayload && data && (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                  {data.window_key}
                </span>
              )}
              {isFetching && !isLoading && (
                <span className="text-[10px] text-slate-400">Actualizando…</span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 truncate">
              {hasValidPayload && data
                ? `Generado: ${formatTelemetryTimestamp(data.generated_at)}`
                : 'Duración por fase, rechazos, throughput y uso de agentes/modelos'}
            </p>
          </div>
        </div>

        <div
          data-container="pipeline-telemetry-window-selector"
          role="group"
          aria-label="Ventana de telemetría"
          className="flex rounded-md bg-slate-100 p-0.5 text-[11px] font-medium shrink-0"
        >
          {TELEMETRY_WINDOW_OPTIONS.map((option) => {
            const isActive = windowDays === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => {
                  setWindowDays(option.value);
                  setHoveredBucketIdx(null);
                }}
                className={`px-2.5 py-1 rounded transition whitespace-nowrap ${
                  isActive
                    ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div
          data-container="pipeline-telemetry-loading-state"
          aria-busy="true"
          aria-label="Cargando telemetría del pipeline"
          className="space-y-3"
        >
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
            {[0, 1, 2, 3, 4].map((idx) => (
              <Card key={idx} className="p-3.5 border border-slate-200 bg-white space-y-2.5">
                <div className="h-3 w-20 rounded bg-slate-100 animate-pulse" />
                <div className="h-7 w-16 rounded bg-slate-200 animate-pulse" />
                <div className="h-3 w-28 max-w-full rounded bg-slate-100 animate-pulse" />
              </Card>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-7 p-4 h-44 bg-white border border-slate-200 animate-pulse" />
            <Card className="lg:col-span-5 p-4 h-44 bg-white border border-slate-200 animate-pulse" />
          </div>
        </div>
      )}

      {/* Error State (non-blocking) */}
      {!isLoading && (isError || !hasValidPayload) && (
        <Card
          data-container="pipeline-telemetry-error-state"
          role="alert"
          className="p-4 border border-amber-200 bg-amber-50/70 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-xs font-medium text-amber-950">
              {mapPipelineTelemetryError(error, projectKey)}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            className="inline-flex items-center gap-1.5 bg-white text-xs h-8 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reintentar</span>
          </Button>
        </Card>
      )}

      {/* Loaded State */}
      {!isLoading && !isError && hasValidPayload && data && (
        <>
          {/* Bottleneck Callout */}
          {bottleneck && bottleneckMeta && (
            <div
              data-container="pipeline-telemetry-bottleneck"
              className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-sm ${bottleneckMeta.containerClass}`}
            >
              <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${bottleneckMeta.iconClass}`}
                  aria-hidden="true"
                />
                <div className="flex flex-wrap items-center gap-1.5 min-w-0 text-xs">
                  <Badge
                    variant="secondary"
                    className={`text-[10px] font-bold px-1.5 py-0 border shrink-0 ${bottleneckMeta.badgeClass}`}
                  >
                    {bottleneckMeta.label}
                  </Badge>
                  {bottleneck.phase && (
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/80 border border-slate-200 text-slate-700 shrink-0">
                      {bottleneck.phase}
                    </span>
                  )}
                  <span className="font-semibold">Cuello de botella:</span>
                  <span>{bottleneck.reason}</span>
                </div>
              </div>
              {bottleneck.repository_name && (
                <Link
                  to={`/projects/${encodedProjectKey}/repositories/${encodeURIComponent(bottleneck.repository_name)}`}
                  className="font-mono text-[11px] font-semibold underline underline-offset-2 hover:opacity-80 shrink-0 inline-flex items-center gap-1"
                >
                  <FolderGit2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{bottleneck.repository_name}</span>
                </Link>
              )}
            </div>
          )}

          {/* KPI Cards */}
          <div
            data-container="pipeline-telemetry-kpis"
            className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3"
          >
            {orderedPhaseMetrics.map((metric) => (
              <Card
                key={metric.phase}
                className="p-3.5 border border-slate-200 bg-white shadow-sm flex flex-col justify-between gap-2 min-w-0"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <Badge
                    variant="secondary"
                    className={`text-[10px] font-bold px-1.5 py-0 border ${PHASE_ACCENT_CLASS[metric.phase]}`}
                  >
                    {metric.phase}
                  </Badge>
                  <span className="font-mono text-[10px] text-slate-500 whitespace-nowrap">
                    {metric.active_count} activos
                  </span>
                </div>
                <div className="text-2xl font-bold text-slate-900 tabular-nums">
                  {formatDurationHours(metric.avg_hours, metric.avg_seconds)}
                </div>
                <div className="text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                    Med: {formatDurationHours(metric.median_hours, metric.median_seconds)}
                  </span>
                  <span className="font-mono text-[10px] tabular-nums">
                    n={metric.sample_count}
                  </span>
                </div>
              </Card>
            ))}

            {/* Retries KPI */}
            <Card className="p-3.5 border border-slate-200 bg-white shadow-sm flex flex-col justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                <RotateCcw className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                <span className="truncate">Rechazos</span>
              </div>
              <div className="space-y-1.5">
                <div className="space-y-0.5">
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="text-[11px] font-medium text-slate-600">Review</span>
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatRatePct(data.retries.review_rejection_rate_pct)}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                    {data.retries.review_rejected_changes_count}/
                    {data.retries.review_denominator_changes_count} ·{' '}
                    {data.retries.review_retries_total} reintentos
                  </div>
                </div>
                <div className="border-t border-slate-100 pt-1.5 space-y-0.5">
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="text-[11px] font-medium text-slate-600">QA</span>
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatRatePct(data.retries.qa_rejection_rate_pct)}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                    {data.retries.qa_rejected_changes_count}/
                    {data.retries.qa_denominator_changes_count} · {data.retries.qa_retries_total}{' '}
                    reintentos
                  </div>
                </div>
              </div>
            </Card>

            {/* Archived Throughput KPI */}
            <Card className="p-3.5 border border-slate-200 bg-white shadow-sm flex flex-col justify-between gap-2 min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-600 truncate">
                  <Archive className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span>Archivados</span>
                </span>
                {trend ? (
                  <span
                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap shrink-0 ${getTrendBadgeClass(
                      trend.direction,
                    )}`}
                  >
                    {trend.direction === 'UP' ? (
                      <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                    ) : trend.direction === 'DOWN' ? (
                      <ArrowDownRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                    ) : (
                      <Minus className="w-3 h-3 shrink-0" aria-hidden="true" />
                    )}
                    {trend.text}
                  </span>
                ) : (
                  <span className="text-[11px] font-mono text-slate-400">—</span>
                )}
              </div>
              <div className="text-2xl font-bold text-slate-900 tabular-nums">
                {data.throughput.archived_changes_total}
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                {data.throughput.archived_changes_prev_window !== null
                  ? `Prev.: ${data.throughput.archived_changes_prev_window} archivados`
                  : 'Sin ventana previa'}
              </div>
            </Card>
          </div>

          {/* Throughput Chart & Agents/Models Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Native SVG Throughput Bar Chart */}
            <Card
              data-container="pipeline-telemetry-throughput"
              className="lg:col-span-7 p-4 border border-slate-200 bg-white shadow-sm flex flex-col gap-3 min-w-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BarChart3 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-slate-900 truncate">
                    Throughput Archivado ({data.window_key})
                  </h3>
                </div>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                  {byPeriod.length} periodos
                </span>
              </div>

              <div className="relative h-36 w-full overflow-hidden">
                {byPeriod.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400 text-center px-4">
                    Sin cambios archivados registrados en esta ventana.
                  </div>
                ) : (
                  <>
                    <svg
                      viewBox={`0 0 ${byPeriod.length * 24} 88`}
                      className="w-full h-24"
                      preserveAspectRatio="none"
                      role="img"
                      aria-label="Gráfico de barras de cambios archivados por periodo"
                    >
                      <line
                        x1="0"
                        y1="76"
                        x2={byPeriod.length * 24}
                        y2="76"
                        stroke="#e2e8f0"
                        strokeWidth="1"
                      />
                      {byPeriod.map((bucket, idx) => {
                        const val = bucket.archived_changes_count;
                        const barHeight = val > 0 ? Math.max(4, (val / maxPeriodCount) * 68) : 2;
                        const x = idx * 24 + 4;
                        const y = 76 - barHeight;
                        const isHovered = hoveredBucketIdx === idx;
                        return (
                          <g
                            key={bucket.bucket_start}
                            onMouseEnter={() => setHoveredBucketIdx(idx)}
                            onMouseLeave={() => setHoveredBucketIdx(null)}
                            className="cursor-pointer"
                          >
                            <rect x={idx * 24} y={0} width={24} height={88} fill="transparent" />
                            <rect
                              x={x}
                              y={y}
                              width={16}
                              height={barHeight}
                              rx={3}
                              fill={
                                val === 0 ? '#e2e8f0' : isHovered ? '#047857' : '#10b981'
                              }
                            />
                          </g>
                        );
                      })}
                    </svg>
                    <div className="flex justify-between text-[10px] font-mono text-slate-400 px-1 pt-1 gap-2 overflow-hidden">
                      <span className="truncate">{byPeriod[0].label}</span>
                      {byPeriod.length > 2 && (
                        <span className="truncate">
                          {byPeriod[Math.floor(byPeriod.length / 2)].label}
                        </span>
                      )}
                      {byPeriod.length > 1 && (
                        <span className="truncate">
                          {byPeriod[byPeriod.length - 1].label}
                        </span>
                      )}
                    </div>
                    {hoveredBucketIdx !== null && byPeriod[hoveredBucketIdx] && (
                      <div className="absolute top-0 right-1 px-2 py-1 rounded bg-slate-900 text-white text-[11px] font-mono shadow-sm pointer-events-none">
                        {byPeriod[hoveredBucketIdx].label}:{' '}
                        {byPeriod[hoveredBucketIdx].archived_changes_count} archivados
                      </div>
                    )}
                  </>
                )}
              </div>
            </Card>

            {/* Agents, Models, Active Snapshot & Data Quality */}
            <Card
              data-container="pipeline-telemetry-agents"
              className="lg:col-span-5 p-4 border border-slate-200 bg-white shadow-sm flex flex-col gap-3 min-w-0"
            >
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-bold text-slate-900">Agentes y Modelos</h3>
              </div>

              {/* Active Agents Snapshot */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Agentes activos ahora
                </div>
                {activeAgentsSnapshot.length === 0 ? (
                  <p className="text-xs text-slate-400">Sin agentes activos en este momento.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {activeAgentsSnapshot.map((agent) => (
                      <span
                        key={agent.agent_name}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-mono bg-indigo-50 text-indigo-800 border border-indigo-200"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
                        <span className="truncate max-w-[180px]">{agent.agent_name}</span>
                        <span className="font-bold tabular-nums">({agent.changes_count})</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Agent Distribution */}
              <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Distribución por agente
                </div>
                {agentDistribution.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Sin ejecuciones registradas en esta ventana.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {agentDistribution.map((item, idx) => {
                      const label = formatAgentDisplayLabel(item.agent_name);
                      const clampedWidth = Math.max(0, Math.min(100, item.share_pct));
                      return (
                        <li
                          key={`${item.author_type}-${item.agent_name ?? 'none'}-${item.model ?? 'none'}-${idx}`}
                          className="space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`truncate ${
                                  item.agent_name ? 'font-mono text-[11px] text-slate-800' : 'italic text-slate-500'
                                }`}
                              >
                                {label}
                              </span>
                              <Badge
                                variant="secondary"
                                className="text-[9px] px-1.5 py-0 bg-slate-100 text-slate-600 border border-slate-200 shrink-0"
                              >
                                {formatAuthorTypeLabel(item.author_type)}
                              </Badge>
                            </div>
                            <span className="font-mono text-[11px] text-slate-600 tabular-nums shrink-0">
                              {item.executions_count} ({formatSharePct(item.share_pct)})
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-indigo-500"
                              style={{ width: `${clampedWidth}%` }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Model Distribution */}
              <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  <Cpu className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>Distribución por modelo</span>
                </div>
                {modelDistribution.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Sin registros de modelos en esta ventana.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {modelDistribution.map((item, idx) => {
                      const label = formatModelDisplayLabel(item.model, item.is_attributed);
                      const clampedWidth = Math.max(0, Math.min(100, item.share_pct));
                      return (
                        <li
                          key={`${item.is_attributed ? 'attr' : 'unattr'}-${item.model ?? 'null'}-${idx}`}
                          className="space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span
                              className={`truncate ${
                                item.is_attributed && item.model
                                  ? 'font-mono text-[11px] text-slate-800'
                                  : 'italic text-slate-500'
                              }`}
                            >
                              {label}
                            </span>
                            <span className="font-mono text-[11px] text-slate-600 tabular-nums shrink-0">
                              {item.executions_count} ({formatSharePct(item.share_pct)})
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                item.is_attributed ? 'bg-purple-500' : 'bg-slate-300'
                              }`}
                              style={{ width: `${clampedWidth}%` }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Data Quality Notices */}
              {dq && (
                <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                  <div className="text-[10px] font-mono text-slate-500">
                    Transiciones: {dq.total_phase_transitions_in_window} · Logs c/ modelo:{' '}
                    {dq.story_logs_with_model_count}/{dq.total_story_logs_in_window} · c/ agente:{' '}
                    {dq.story_logs_with_agent_count}/{dq.total_story_logs_in_window}
                  </div>
                  {!dq.has_sufficient_phase_data && (
                    <div className="flex items-start gap-1.5 rounded-md bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-[11px] text-slate-600">
                      <Info className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Aún no hay transiciones de fase completadas en esta ventana.
                      </span>
                    </div>
                  )}
                  {!dq.has_model_metadata && (
                    <div className="flex items-start gap-1.5 rounded-md bg-amber-50/70 border border-amber-200 px-2.5 py-1.5 text-[11px] text-amber-900">
                      <Info className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Sin metadatos de modelo registrados en esta ventana (story_logs.metadata.model).
                      </span>
                    </div>
                  )}
                </div>
              )}
            </Card>
          </div>

          {/* Repository Breakdown Table */}
          <Card
            data-container="pipeline-telemetry-repositories"
            className="border border-slate-200 bg-white shadow-sm overflow-hidden min-w-0"
          >
            <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FolderGit2 className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  Desglose por Repositorio
                </h3>
              </div>
              <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                {byRepository.length} repos
              </span>
            </div>

            {byRepository.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Sin métricas por repositorio en esta ventana.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-100 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2 px-4">Repositorio</th>
                      <th className="py-2 px-3 text-right">Archivados</th>
                      <th className="py-2 px-3 text-right">Activos</th>
                      <th className="py-2 px-3 text-right">Bloqueados</th>
                      <th className="py-2 px-3 text-right">Reintentos</th>
                      <th className="py-2 px-4 text-right">Applying prom.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {byRepository.map((repo) => (
                      <tr key={repo.repository_id} className="hover:bg-slate-50/80 transition">
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <Link
                              to={`/projects/${encodedProjectKey}/repositories/${encodeURIComponent(repo.repository_name)}`}
                              className="font-mono text-xs font-semibold text-indigo-700 hover:underline"
                            >
                              {repo.repository_name}
                            </Link>
                            <Badge
                              variant="secondary"
                              className="text-[9px] px-1.5 py-0 bg-slate-100 text-slate-600 border border-slate-200"
                            >
                              {repo.repo_type}
                            </Badge>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                          {repo.archived_changes_count}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                          {repo.active_changes_count}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          <span
                            className={
                              repo.blocked_changes_count > 0
                                ? 'px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-semibold'
                                : 'text-slate-500'
                            }
                          >
                            {repo.blocked_changes_count}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {repo.review_retries_total} Rev / {repo.qa_retries_total} QA
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {formatDurationHours(repo.avg_applying_hours)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </section>
  );
};
