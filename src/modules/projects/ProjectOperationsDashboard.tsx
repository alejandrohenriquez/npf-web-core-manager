import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  FolderGit2,
  GitBranch,
  HelpCircle,
  Kanban,
  Layers,
  Link2,
  Minus,
  Package,
  Play,
  RefreshCw,
  Settings,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useProjectDashboardQuery } from '../../hooks/useProjectDashboardQuery';
import { useUserProfileQuery } from '../../hooks/useUserProfileQuery';
import { useRealtimeEvents } from '../realtime/RealtimeEventsContext';
import { changesService } from '../../services/changesService';
import { projectsService } from '../../services/projectsService';
import { storiesService } from '../../services/storiesService';
import { canReviewArtifactsForProject } from '../changes/changeFormatters';
import {
  buildPhaseDistribution,
  CockpitPendingGroupingMode,
  CockpitThroughputMetric,
  CockpitThroughputWindow,
  formatActiveAgentLabel,
  formatRealtimeBadge,
  formatTrendBadge,
  getExecutionStateMeta,
  getPhaseMeta,
  getThroughputSummary,
  groupPendingQueue,
  mapCockpitError,
} from './cockpitFormatters';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Sheet } from '../../components/ui/sheet';
import { StoryDetailSheet } from '../stories/StoryDetailSheet';
import { StoryTaskReadOnlyList } from '../stories/StoryTaskReadOnlyList';
import { OpenSpecArtifactGraph, OpenSpecStageKey } from '../openspec/OpenSpecArtifactGraph';
import { OpenSpecArtifactReadOnlyViewer } from '../openspec/OpenSpecArtifactReadOnlyViewer';
import {
  Change,
  DashboardActiveChangeHealth,
  DashboardCompletedChangeItem,
  DashboardCompletedStoryItem,
  DashboardReviewItem,
  DashboardThroughputBucket,
  Story,
} from '../../types';

interface ProjectOperationsDashboardProps {
  projectKey: string;
}

type ProgressUnit = 'STORIES' | 'TASKS';
type ClosuresTab = 'STORIES' | 'CHANGES';
type TrayTab = 'HUMAN' | 'PIPELINE' | 'DEPENDENCIES';

const ARTIFACT_PIPELINE_STEPS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'proposal', label: 'proposal' },
  { key: 'specs', label: 'specs' },
  { key: 'design', label: 'design' },
  { key: 'tasks', label: 'tasks' },
];

function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'hace unos segundos';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  return `hace ${diffDays} d`;
}

function formatFinishTimestamp(isoDate: string): { absolute: string; relative: string } {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return { absolute: '—', relative: '' };
  }
  const absolute = new Intl.DateTimeFormat('es-CL', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  return {
    absolute,
    relative: formatRelativeTime(isoDate),
  };
}

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function formatBucketLabel(bucketStartIso: string, window: CockpitThroughputWindow): string {
  const d = new Date(bucketStartIso);
  if (Number.isNaN(d.getTime())) return '';
  if (window === '24H') {
    return new Intl.DateTimeFormat('es-CL', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  }
  return new Intl.DateTimeFormat('es-CL', {
    day: '2-digit',
    month: '2-digit',
  }).format(d);
}

type ClosureEntry<T> =
  | { kind: 'SINGLE'; item: T }
  | { kind: 'BATCH'; id: string; items: T[]; totalTasks: number; timestampIso: string };

function groupClosuresIntoBatches<T extends { id: string; finished_at: string; tasks_total: number }>(
  items: T[],
): ClosureEntry<T>[] {
  if (items.length === 0) return [];
  const entries: ClosureEntry<T>[] = [];
  let i = 0;
  while (i < items.length) {
    const anchor = items[i];
    const anchorMs = new Date(anchor.finished_at).getTime();
    let j = i + 1;
    while (j < items.length) {
      const nextMs = new Date(items[j].finished_at).getTime();
      if (Number.isNaN(anchorMs) || Number.isNaN(nextMs)) break;
      if (Math.abs(anchorMs - nextMs) <= 120_000) {
        j++;
      } else {
        break;
      }
    }
    const groupSize = j - i;
    if (groupSize >= 3) {
      const batchItems = items.slice(i, j);
      const totalTasks = batchItems.reduce((acc, it) => acc + (it.tasks_total || 0), 0);
      entries.push({
        kind: 'BATCH',
        id: `batch-${anchor.id}-${groupSize}`,
        items: batchItems,
        totalTasks,
        timestampIso: anchor.finished_at,
      });
      i = j;
    } else {
      entries.push({ kind: 'SINGLE', item: anchor });
      i += 1;
    }
  }
  return entries;
}

const PRIORITY_DOT_CLASS: Record<string, string> = {
  LOW: 'bg-slate-400',
  MEDIUM: 'bg-blue-500',
  HIGH: 'bg-amber-500',
  CRITICAL: 'bg-red-600',
};

function getReviewBadgeMeta(item: DashboardReviewItem): { label: string; className: string } {
  if (item.kind === 'BLOCKING_QUESTION') {
    return { label: 'PREGUNTA', className: 'bg-red-100 text-red-800 border-red-200' };
  }
  if (item.kind === 'STALLED_CHANGE') {
    return { label: 'ESTANCADA', className: 'bg-red-100 text-red-800 border-red-200' };
  }
  if (item.kind === 'ANSWERED_QUESTION') {
    return { label: 'POR APLICAR', className: 'bg-blue-100 text-blue-800 border-blue-200' };
  }
  if (item.kind === 'ARTIFACT_APPROVAL') {
    if (item.artifact_review_state === 'STALE') {
      return { label: 'STALE', className: 'bg-amber-100 text-amber-900 border-amber-300' };
    }
    if (item.artifact_review_state === 'NEEDS_CHANGES') {
      return { label: 'AJUSTES', className: 'bg-orange-100 text-orange-800 border-orange-200' };
    }
    return { label: 'APROBAR', className: 'bg-amber-100 text-amber-800 border-amber-200' };
  }
  if (item.kind === 'VERIFYING_ARCHIVE') {
    return { label: 'VERIFYING', className: 'bg-purple-100 text-purple-800 border-purple-200' };
  }
  if (item.kind === 'PENDING_DEPENDENCY') {
    return { label: 'DEPENDENCIA', className: 'bg-orange-100 text-orange-800 border-orange-200' };
  }
  return { label: 'PLANNING', className: 'bg-slate-100 text-slate-700 border-slate-200' };
}

function getTrendBadgeClass(direction: 'UP' | 'DOWN' | 'FLAT'): string {
  if (direction === 'UP') {
    return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
  }
  if (direction === 'DOWN') {
    return 'bg-amber-50 text-amber-800 border border-amber-200';
  }
  return 'bg-slate-100 text-slate-600 border border-slate-200';
}

export const ProjectOperationsDashboard: React.FC<ProjectOperationsDashboardProps> = ({
  projectKey,
}) => {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const storyQueryParam = searchParams.get('story')?.trim() || null;
  const encodedProjectKey = encodeURIComponent(projectKey);

  const { connectionState } = useRealtimeEvents();
  const realtimeBadge = formatRealtimeBadge(connectionState);

  const {
    data: dashboard,
    isLoading,
    isError,
    error,
    refetch,
  } = useProjectDashboardQuery(projectKey, 30);
  const profileQuery = useUserProfileQuery();
  const projectQuery = useQuery({
    queryKey: ['project', projectKey],
    queryFn: () => projectsService.getProject(projectKey),
    enabled: Boolean(projectKey),
  });
  const isArchived = projectQuery.data?.status === 'ARCHIVED';
  const canReviewArtifacts =
    !profileQuery.isLoading &&
    canReviewArtifactsForProject(profileQuery.data, profileQuery.isError, projectKey);

  const [progressUnit, setProgressUnit] = useState<ProgressUnit>('STORIES');
  const [throughputWindow, setThroughputWindow] = useState<CockpitThroughputWindow>('24H');
  const [throughputMetric, setThroughputMetric] = useState<CockpitThroughputMetric>('TASKS');
  const [hoveredBucketIdx, setHoveredBucketIdx] = useState<number | null>(null);

  const [trayExpanded, setTrayExpanded] = useState<boolean>(false);
  const [trayTab, setTrayTab] = useState<TrayTab>('HUMAN');

  const [pendingGrouping, setPendingGrouping] = useState<CockpitPendingGroupingMode>('STATUS');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [closuresTab, setClosuresTab] = useState<ClosuresTab>('STORIES');
  const [expandedBatches, setExpandedBatches] = useState<Record<string, boolean>>({});

  const [selectedStoryKey, setSelectedStoryKey] = useState<string | null>(storyQueryParam);
  const [inspectedChangeRef, setInspectedChangeRef] = useState<string | null>(null);
  const [inspectTab, setInspectTab] = useState<'tasks' | 'artifacts'>('tasks');
  const [selectedArtifactPath, setSelectedArtifactPath] = useState<string>('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (storyQueryParam) {
      setSelectedStoryKey(storyQueryParam);
    }
  }, [storyQueryParam]);

  const handleCloseStorySheet = () => {
    setSelectedStoryKey(null);
    if (searchParams.has('story')) {
      const next = new URLSearchParams(searchParams);
      next.delete('story');
      setSearchParams(next, { replace: true });
    }
  };

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const humanTotal = dashboard?.human_attention?.total ?? 0;
  useEffect(() => {
    if (humanTotal > 0) {
      setTrayExpanded(true);
      setTrayTab('HUMAN');
    }
  }, [humanTotal]);

  const { data: selectedStoryDetail } = useQuery({
    queryKey: ['story', selectedStoryKey],
    queryFn: () => (selectedStoryKey ? storiesService.getStory(selectedStoryKey) : null),
    enabled: !!selectedStoryKey,
    refetchInterval: 4000,
  });

  const { data: inspectedChangeDetail } = useQuery<Change | null>({
    queryKey: ['change_detail', inspectedChangeRef],
    queryFn: () => (inspectedChangeRef ? changesService.getChange(inspectedChangeRef) : null),
    enabled: !!inspectedChangeRef,
    refetchInterval: 4000,
  });

  const executionQueue = dashboard?.execution_queue || [];
  const humanItems = dashboard?.human_attention?.items || [];
  const pipelineItems = dashboard?.pipeline_pending_items || [];
  const dependencyWaits = dashboard?.dependency_waits || [];

  const activeChangesList: DashboardActiveChangeHealth[] = useMemo(() => {
    const list = dashboard?.engine_health?.active_changes;
    if (Array.isArray(list) && list.length > 0) {
      return list;
    }
    return dashboard?.engine_health?.active_change ? [dashboard.engine_health.active_change] : [];
  }, [dashboard?.engine_health?.active_change, dashboard?.engine_health?.active_changes]);

  const activeHealth = dashboard?.engine_health?.active_change || activeChangesList[0] || null;

  const liveElapsedSeconds = useMemo(() => {
    if (!activeHealth || activeHealth.phase !== 'APPLYING') return 0;
    const refIso = activeHealth.last_progress_at || activeHealth.started_at;
    if (!refIso) return activeHealth.elapsed_seconds || 0;
    const refMs = new Date(refIso).getTime();
    if (Number.isNaN(refMs)) return activeHealth.elapsed_seconds || 0;
    return Math.max(0, Math.floor((nowMs - refMs) / 1000));
  }, [activeHealth, nowMs]);

  const groupedPending = useMemo(
    () => groupPendingQueue(executionQueue, pendingGrouping),
    [executionQueue, pendingGrouping],
  );

  const storyClosureEntries = useMemo(
    () => groupClosuresIntoBatches(dashboard?.recent_completed_stories || []),
    [dashboard?.recent_completed_stories],
  );
  const changeClosureEntries = useMemo(
    () => groupClosuresIntoBatches(dashboard?.recent_completed_changes || []),
    [dashboard?.recent_completed_changes],
  );

  const openChangeDrawer = (
    changeRef: string,
    tab: 'tasks' | 'artifacts' = 'tasks',
    artifactPath = '',
  ) => {
    setInspectedChangeRef(changeRef);
    setInspectTab(tab);
    setSelectedArtifactPath(artifactPath);
  };

  const handleSelectStageFromGraph = (stage: OpenSpecStageKey) => {
    const arts = inspectedChangeDetail?.artifacts || [];
    let target = arts[0]?.rel_path || '';
    if (stage === 'proposal') {
      target = arts.find((a) => a.rel_path.includes('proposal.md'))?.rel_path || target;
    } else if (stage === 'specs') {
      target =
        arts.find((a) => a.rel_path.startsWith('specs/') || a.rel_path.includes('spec.md'))
          ?.rel_path || target;
    } else if (stage === 'design') {
      target = arts.find((a) => a.rel_path.includes('design.md'))?.rel_path || target;
    } else if (stage === 'tasks') {
      target = arts.find((a) => a.rel_path.includes('tasks.md'))?.rel_path || target;
    }
    if (target) {
      setSelectedArtifactPath(target);
    }
    setInspectTab('artifacts');
  };

  const invalidateReviewQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['change_detail'] }),
      queryClient.invalidateQueries({ queryKey: ['changes', projectKey] }),
      queryClient.invalidateQueries({ queryKey: ['story'] }),
      queryClient.invalidateQueries({ queryKey: ['stories', projectKey] }),
      queryClient.invalidateQueries({ queryKey: ['project_dashboard', projectKey] }),
    ]);
  };

  const handleApproveInspectedArtifact = async (artifactId: string) => {
    if (!inspectedChangeDetail) return;
    await changesService.approveArtifact(
      inspectedChangeDetail.key || inspectedChangeDetail.id,
      artifactId,
    );
    await invalidateReviewQueries();
  };

  const handleRequestInspectedArtifactChanges = async (artifactId: string, reason: string) => {
    if (!inspectedChangeDetail) return;
    await changesService.requestArtifactChanges(
      inspectedChangeDetail.key || inspectedChangeDetail.id,
      artifactId,
      { reason },
    );
    await invalidateReviewQueries();
  };

  const toggleGroupCollapsed = (groupId: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const toggleBatchExpanded = (batchId: string) => {
    setExpandedBatches((prev) => ({ ...prev, [batchId]: !prev[batchId] }));
  };

  const renderChangePhaseBadge = (phase: DashboardCompletedChangeItem['phase']) => {
    if (phase === 'ARCHIVED') {
      return (
        <Badge variant="success" className="text-[10px] font-semibold px-1.5 py-0">
          ✓ Archivado
        </Badge>
      );
    }
    return (
      <Badge
        variant="secondary"
        className="text-[10px] font-semibold px-1.5 py-0 bg-purple-100 text-purple-800 border-purple-200"
      >
        ✓ Verifying
      </Badge>
    );
  };

  if (isLoading) {
    return (
      <div
        data-container="cockpit-loading-state"
        aria-busy="true"
        aria-label={`Cargando Dashboard Operativo de ${projectKey}`}
        className="flex flex-col gap-4 pb-8"
      >
        <div className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/"
              aria-label="Volver al inicio"
              className="p-1.5 rounded-lg hover:bg-slate-100 transition text-slate-500"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100">
                {projectKey}
              </span>
              <span className="text-sm text-slate-500 truncate">
                Cargando Dashboard Operativo de {projectKey}...
              </span>
            </div>
          </div>
          <div className="h-6 w-20 rounded-full bg-slate-100 animate-pulse shrink-0" />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((idx) => (
            <Card key={idx} className="p-4 border border-slate-200 bg-white space-y-3">
              <div className="h-3 w-24 rounded bg-slate-100 animate-pulse" />
              <div className="h-7 w-16 rounded bg-slate-200 animate-pulse" />
              <div className="h-3 w-36 max-w-full rounded bg-slate-100 animate-pulse" />
            </Card>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Card className="lg:col-span-6 p-4 border border-slate-200 bg-white space-y-3">
            <div className="h-4 w-40 rounded bg-slate-200 animate-pulse" />
            <div className="h-4 w-full rounded-full bg-slate-100 animate-pulse" />
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <div key={idx} className="h-3 w-20 rounded bg-slate-100 animate-pulse" />
              ))}
            </div>
          </Card>
          <Card className="lg:col-span-6 p-4 border border-slate-200 bg-white space-y-3">
            <div className="h-4 w-40 rounded bg-slate-200 animate-pulse" />
            <div className="h-24 w-full rounded bg-slate-100 animate-pulse" />
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Card className="lg:col-span-7 p-4 border border-slate-200 bg-white h-40 animate-pulse" />
          <Card className="lg:col-span-5 p-4 border border-slate-200 bg-white h-40 animate-pulse" />
        </div>
      </div>
    );
  }

  if (isError || !dashboard) {
    const safeErrorMessage = mapCockpitError(error, projectKey);
    return (
      <div
        data-container="cockpit-error-state"
        role="alert"
        className="p-8 rounded-xl bg-white border border-red-200 text-center space-y-4 shadow-sm"
      >
        <div className="mx-auto h-10 w-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
          <AlertTriangle className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-slate-900">Error al cargar el Cockpit</h2>
          <p className="text-sm text-red-700 max-w-lg mx-auto">{safeErrorMessage}</p>
        </div>
        <div className="flex items-center justify-center flex-wrap gap-2">
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => void refetch()}
            className="inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reintentar</span>
          </Button>
          <Link to="/">
            <Button variant="outline" size="sm">
              Volver al inicio
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const nextWork = dashboard.next_work;
  const selectedNext = nextWork?.eligible ? nextWork.selected : null;
  const exclusions = nextWork?.exclusions;
  const humanAttention = dashboard.human_attention || {
    total: 0,
    open_questions_count: dashboard.open_questions_count,
    pending_approvals_count: 0,
    stalled_changes_count: 0,
    items: [],
  };
  const engineHealth = dashboard.engine_health || {
    status: selectedNext || activeChangesList.length > 0 ? 'ACTIVE' : 'IDLE',
    threshold_seconds: 3600,
    active_agents_count: activeChangesList.length,
    active_change: activeHealth,
    active_changes: activeChangesList,
  };
  const activeAgentsCount =
    typeof engineHealth.active_agents_count === 'number' &&
    Number.isFinite(engineHealth.active_agents_count)
      ? Math.max(0, Math.floor(engineHealth.active_agents_count))
      : activeChangesList.length;
  const isStalled =
    Boolean(activeHealth?.is_stalled) ||
    (activeHealth?.phase === 'APPLYING' && liveElapsedSeconds >= engineHealth.threshold_seconds);

  const progressSummary = dashboard.progress_summary || {
    stories_done: 0,
    stories_active: dashboard.in_progress_count + dashboard.in_review_count,
    stories_planning: dashboard.backlog_count,
    stories_pending: undefined,
    stories_blocked_dep: 0,
    stories_blocked_human: 0,
    stories_total: executionQueue.length,
    tasks_completed: 0,
    tasks_total: 0,
    unestimated_stories_count: 0,
    phase_distribution: undefined,
  };

  const storiesPendingCount =
    typeof progressSummary.stories_pending === 'number' &&
    Number.isFinite(progressSummary.stories_pending)
      ? Math.max(0, Math.floor(progressSummary.stories_pending))
      : executionQueue.filter((s) => s.execution_state === 'PENDING').length;

  const phaseDistribution = buildPhaseDistribution(progressSummary);
  const phaseTotalStories = phaseDistribution
    ? Math.max(
        1,
        phaseDistribution.reduce((acc, row) => acc + row.stories_count, 0),
      )
    : 1;
  const phaseTotalTasks = phaseDistribution
    ? phaseDistribution.reduce((acc, row) => acc + row.tasks_total, 0)
    : 0;

  // Legacy 4-segment fallback when phase_distribution is absent
  const storiesTotal = Math.max(1, progressSummary.stories_total);
  const legacyDonePct =
    progressUnit === 'STORIES'
      ? (progressSummary.stories_done / storiesTotal) * 100
      : progressSummary.tasks_total > 0
        ? (progressSummary.tasks_completed / progressSummary.tasks_total) * 100
        : 0;
  const legacyActivePct =
    progressUnit === 'STORIES' ? (progressSummary.stories_active / storiesTotal) * 100 : 0;
  const legacyPlanningPct =
    progressUnit === 'STORIES' ? (progressSummary.stories_planning / storiesTotal) * 100 : 0;
  const legacyBlockedTotal =
    progressSummary.stories_blocked_dep + progressSummary.stories_blocked_human;
  const legacyBlockedPct =
    progressUnit === 'STORIES' ? (legacyBlockedTotal / storiesTotal) * 100 : 0;

  const throughput = dashboard.throughput;
  const activeBuckets: DashboardThroughputBucket[] =
    throughputWindow === '24H' ? throughput?.window_24h || [] : throughput?.window_7d || [];
  const getBucketValue = (b: DashboardThroughputBucket) => {
    if (throughputMetric === 'TASKS') return b.tasks_completed;
    if (throughputMetric === 'CHANGES') return b.changes_completed;
    return b.stories_completed;
  };
  const maxBucketValue = Math.max(1, ...activeBuckets.map(getBucketValue));
  const throughputSummary = getThroughputSummary(throughput, throughputWindow, throughputMetric);
  const velocity7dSummary = getThroughputSummary(throughput, '7D', 'STORIES');

  const activeQueueCount = executionQueue.filter(
    (s) =>
      s.execution_state === 'IN_PROGRESS' ||
      s.execution_state === 'READY' ||
      s.execution_state === 'VERIFYING',
  ).length;
  const planningQueueCount = executionQueue.filter(
    (s) => s.execution_state === 'PLANNING',
  ).length;
  const depQueueCount = executionQueue.filter(
    (s) => s.execution_state === 'BLOCKED_DEPENDENCY',
  ).length;

  const repositoryCoverage = dashboard.repository_coverage || [];

  const activeTrayItems =
    trayTab === 'HUMAN' ? humanItems : trayTab === 'PIPELINE' ? pipelineItems : dependencyWaits;

  const focusArtifactStatus = activeHealth?.artifact_status;
  const hasArtifactStepper = Boolean(
    focusArtifactStatus && Object.keys(focusArtifactStatus).length > 0,
  );
  const focusAgentLabel = formatActiveAgentLabel(activeHealth?.agent_name);

  const renderReviewRow = (item: DashboardReviewItem) => {
    const badgeMeta = getReviewBadgeMeta(item);
    const rowTargetChange = item.change_key || item.change_id;

    if (item.kind === 'BLOCKING_QUESTION') {
      return (
        <Link
          key={item.id}
          to={`/questions?project=${encodeURIComponent(dashboard.project_key)}`}
          className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-red-50/40 transition"
        >
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <Badge
                variant="secondary"
                className={`text-[10px] font-semibold px-1.5 py-0 shrink-0 ${badgeMeta.className}`}
              >
                {badgeMeta.label}
              </Badge>
              {(item.change_key || item.story_key) && (
                <span className="font-mono text-[11px] font-bold text-slate-700 truncate">
                  {item.change_key || item.story_key}
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-slate-900 truncate">{item.title}</p>
            {item.detail && <p className="text-[11px] text-slate-500 truncate">{item.detail}</p>}
          </div>
          <span className="text-[11px] font-semibold text-red-700 inline-flex items-center gap-0.5 shrink-0">
            Responder <ArrowRight className="w-3 h-3" />
          </span>
        </Link>
      );
    }

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          if (item.kind === 'ARTIFACT_APPROVAL' && rowTargetChange) {
            openChangeDrawer(rowTargetChange, 'artifacts', item.artifact_rel_path || '');
          } else if (rowTargetChange && item.kind !== 'PENDING_DEPENDENCY') {
            openChangeDrawer(rowTargetChange, 'tasks');
          } else if (item.story_key) {
            setSelectedStoryKey(item.story_key);
          }
        }}
        className="w-full text-left flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50 transition"
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <Badge
              variant="secondary"
              className={`text-[10px] font-semibold px-1.5 py-0 shrink-0 ${badgeMeta.className}`}
            >
              {badgeMeta.label}
            </Badge>
            {item.change_key && (
              <span className="font-mono text-[11px] font-bold text-slate-800 shrink-0">
                {item.change_key}
              </span>
            )}
            {item.repository_name && (
              <span className="font-mono text-[10px] text-slate-500 truncate">
                · {item.repository_name}
              </span>
            )}
          </div>
          <p className="text-xs font-medium text-slate-900 truncate">{item.title}</p>
          {item.detail && <p className="text-[11px] text-slate-500 truncate">{item.detail}</p>}
        </div>
        <span className="text-[11px] font-semibold text-indigo-700 inline-flex items-center gap-0.5 shrink-0">
          {item.kind === 'ARTIFACT_APPROVAL' ? 'Revisar' : 'Ver'} <ArrowRight className="w-3 h-3" />
        </span>
      </button>
    );
  };

  const renderTrendIcon = (direction: 'UP' | 'DOWN' | 'FLAT') => {
    if (direction === 'UP') return <ArrowUpRight className="w-3 h-3 shrink-0" />;
    if (direction === 'DOWN') return <ArrowDownRight className="w-3 h-3 shrink-0" />;
    return <Minus className="w-3 h-3 shrink-0" />;
  };

  return (
    <div data-container="cockpit-view" className="flex flex-col gap-4 pb-8 min-w-0">
      {/* Contextual Cockpit Header */}
      <div
        data-container="cockpit-header"
        className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-2.5 shadow-sm"
      >
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <Link
            to="/"
            aria-label="Volver al dashboard de proyectos"
            className="p-1.5 rounded-lg hover:bg-slate-100 transition text-slate-500 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="flex items-center flex-wrap gap-2 min-w-0">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100 shrink-0">
                {dashboard.project_key}
              </span>
              <h1 className="text-base font-bold text-slate-900 truncate">
                {dashboard.project_name}
              </h1>
              <span
                data-container="cockpit-sse-status"
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border shrink-0 ${realtimeBadge.className}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${realtimeBadge.dotClass}`} />
                <span>{realtimeBadge.label}</span>
              </span>
            </div>
            {(projectQuery.data?.workspace_path || projectQuery.data?.openspec_version) && (
              <div className="flex items-center flex-wrap gap-2 text-[11px] font-mono text-slate-500 min-w-0">
                {projectQuery.data?.workspace_path && (
                  <span
                    className="truncate max-w-[260px] sm:max-w-md"
                    title={projectQuery.data.workspace_path}
                  >
                    {projectQuery.data.workspace_path}
                  </span>
                )}
                {projectQuery.data?.openspec_version && (
                  <span className="px-1.5 py-0 rounded bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                    OpenSpec v{projectQuery.data.openspec_version}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
          <Link to={`/projects/${encodedProjectKey}/kanban`}>
            <Button variant="outline" size="sm" className="flex items-center gap-1.5 text-xs h-8 whitespace-nowrap">
              <Kanban className="w-3.5 h-3.5 shrink-0" />
              <span>Tablero Kanban</span>
            </Button>
          </Link>
          <Link to={`/projects/${encodedProjectKey}/changes`}>
            <Button variant="outline" size="sm" className="flex items-center gap-1.5 text-xs h-8 whitespace-nowrap">
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Changes & Repos</span>
            </Button>
          </Link>
          <Link to={`/projects/${encodedProjectKey}/repositories`}>
            <Button variant="outline" size="sm" className="flex items-center gap-1.5 text-xs h-8 whitespace-nowrap">
              <GitBranch className="w-3.5 h-3.5 shrink-0" />
              <span>Repositorios</span>
            </Button>
          </Link>
          <Link to={`/projects/${encodedProjectKey}/constitution`}>
            <Button variant="outline" size="sm" className="flex items-center gap-1.5 text-xs h-8 whitespace-nowrap">
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Constitución</span>
            </Button>
          </Link>
          <Link to={`/projects/${encodedProjectKey}/notifications`}>
            <Button variant="outline" size="sm" className="flex items-center gap-1.5 text-xs h-8 whitespace-nowrap">
              <Bell className="w-3.5 h-3.5 shrink-0" />
              <span>Notificaciones</span>
            </Button>
          </Link>
          <Link to={`/projects/${encodedProjectKey}/settings`}>
            <Button variant="outline" size="sm" className="flex items-center gap-1.5 text-xs h-8 whitespace-nowrap">
              <Settings className="w-3.5 h-3.5 shrink-0" />
              <span>Configuración</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* ZONA 1: KPIs (2x2 móvil / 4 cols desktop) */}
      <div data-container="cockpit-kpis" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* KPI 1: Atención Humana */}
        <Card
          data-container="cockpit-kpi-human-attention"
          className={`p-3.5 sm:p-4 border shadow-sm transition min-w-0 ${
            humanAttention.total === 0
              ? 'bg-emerald-50/70 border-emerald-200'
              : 'bg-red-50/70 border-red-200'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-600 truncate">
                Atención Humana
              </div>
              <div
                className={`text-2xl font-bold mt-1 tabular-nums ${
                  humanAttention.total === 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {humanAttention.total}
              </div>
            </div>
            {humanAttention.total === 0 ? (
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Pipeline autónomo
              </span>
            ) : (
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-800 border border-red-200 whitespace-nowrap shrink-0">
                <ShieldAlert className="w-3.5 h-3.5" />
                Requiere acción
              </span>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-600">
            <span>
              {humanAttention.open_questions_count} preg. · {humanAttention.pending_approvals_count}{' '}
              aprob. · {humanAttention.stalled_changes_count} estanc.
            </span>
            {humanAttention.open_questions_count > 0 ? (
              <Link
                to={`/questions?project=${encodeURIComponent(dashboard.project_key)}`}
                className="font-semibold text-red-700 hover:underline inline-flex items-center gap-0.5 whitespace-nowrap"
              >
                Preguntas <ArrowRight className="w-3 h-3" />
              </Link>
            ) : humanAttention.total > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setTrayExpanded(true);
                  setTrayTab('HUMAN');
                }}
                className="font-semibold text-red-700 hover:underline whitespace-nowrap"
              >
                Ver bandeja
              </button>
            ) : (
              <span className="sm:hidden text-[10px] font-semibold text-emerald-700">
                Pipeline autónomo
              </span>
            )}
          </div>
        </Card>

        {/* KPI 2: Estado del Motor / Multi-Agente */}
        <Card
          data-container="cockpit-kpi-engine-health"
          className={`p-3.5 sm:p-4 border shadow-sm min-w-0 ${
            isStalled
              ? 'bg-amber-50/70 border-amber-300'
              : engineHealth.status === 'ACTIVE'
                ? 'bg-white border-indigo-200'
                : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
                Estado del Motor
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                <span
                  className={`text-lg sm:text-xl font-bold ${
                    isStalled
                      ? 'text-amber-800'
                      : engineHealth.status === 'ACTIVE'
                        ? 'text-indigo-700'
                        : engineHealth.status === 'BLOCKED'
                          ? 'text-red-700'
                          : 'text-slate-700'
                  }`}
                >
                  {isStalled
                    ? 'ESTANCADO'
                    : engineHealth.status === 'ACTIVE'
                      ? 'ACTIVO'
                      : engineHealth.status === 'BLOCKED'
                        ? 'BLOQUEADO'
                        : 'DETENIDO'}
                </span>
              </div>
            </div>
            <div
              className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                isStalled
                  ? 'bg-amber-100 text-amber-700'
                  : engineHealth.status === 'ACTIVE'
                    ? 'bg-indigo-50 text-indigo-600'
                    : 'bg-slate-100 text-slate-500'
              }`}
            >
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-600">
            {activeAgentsCount > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-indigo-700 whitespace-nowrap">
                <Bot className="w-3 h-3 shrink-0" aria-hidden="true" />
                {activeAgentsCount} {activeAgentsCount === 1 ? 'agente activo' : 'agentes activos'}
              </span>
            )}
            {activeHealth ? (
              <span
                className={`font-mono font-semibold flex items-center gap-1 shrink-0 ${
                  isStalled ? 'text-amber-800' : 'text-slate-700'
                }`}
              >
                <Clock className="w-3 h-3" />
                {activeHealth.phase === 'APPLYING'
                  ? formatDuration(liveElapsedSeconds)
                  : activeHealth.change_key || activeHealth.change_slug}
              </span>
            ) : activeAgentsCount === 0 ? (
              <span className="text-slate-400">Sin change en ejecución</span>
            ) : null}
          </div>
        </Card>

        {/* KPI 3: Pendientes (Cola) */}
        <Card
          data-container="cockpit-kpi-queue"
          className="p-3.5 sm:p-4 border border-slate-200 bg-white shadow-sm min-w-0"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
                Pendientes (Cola)
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {executionQueue.length}{' '}
                <span className="text-xs font-medium text-slate-500">stories</span>
              </div>
            </div>
            <div className="h-8 w-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-[11px] text-slate-600 leading-snug">
            {activeQueueCount} en curso · {planningQueueCount} planning ·{' '}
            <strong className="text-slate-800">{storiesPendingCount} pending</strong> ·{' '}
            {depQueueCount} dep.
          </div>
        </Card>

        {/* KPI 4: Cerradas 7D / Velocidad 24H */}
        <Card
          data-container="cockpit-kpi-velocity"
          className="p-3.5 sm:p-4 border border-slate-200 bg-white shadow-sm min-w-0"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
                Cerradas 7D
              </div>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-2xl font-bold text-slate-900 tabular-nums">
                  {velocity7dSummary.total}
                </span>
                <span className="text-xs font-medium text-slate-500">stories</span>
              </div>
            </div>
            {throughput && (
              <span
                className={`inline-flex items-center gap-0.5 px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold whitespace-nowrap shrink-0 ${getTrendBadgeClass(
                  velocity7dSummary.trendDirection,
                )}`}
              >
                {renderTrendIcon(velocity7dSummary.trendDirection)}
                {formatTrendBadge(velocity7dSummary.trendPct, velocity7dSummary.trendDirection)}
              </span>
            )}
          </div>
          <div className="mt-2 text-[11px] text-slate-600 tabular-nums truncate">
            24H: {throughput?.tasks_completed_24h ?? 0} tareas ({throughput?.tasks_per_hour_24h ?? 0}{' '}
            t/h)
          </div>
        </Card>
      </div>

      {/* ZONA 2: Métricas — Progreso 6 fases + Cobertura Repo | Pulso de Velocidad */}
      <div data-container="cockpit-metrics-row" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Panel A: Progreso del Proyecto + Cobertura por Repositorio */}
        <Card
          data-container="cockpit-progress-panel"
          className="lg:col-span-6 p-4 border border-slate-200 bg-white shadow-sm flex flex-col justify-between gap-4 min-w-0"
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900">Progreso del Proyecto</h2>
                <p className="text-[11px] text-slate-500">
                  {progressUnit === 'STORIES'
                    ? `${progressSummary.stories_done} de ${progressSummary.stories_total} historias completadas`
                    : `${progressSummary.tasks_completed} de ${progressSummary.tasks_total} tareas completadas`}
                </p>
              </div>
              <div className="flex rounded-md bg-slate-100 p-0.5 text-[11px] font-medium shrink-0">
                <button
                  type="button"
                  onClick={() => setProgressUnit('STORIES')}
                  className={`px-2.5 py-1 rounded transition whitespace-nowrap ${
                    progressUnit === 'STORIES'
                      ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Historias
                </button>
                <button
                  type="button"
                  onClick={() => setProgressUnit('TASKS')}
                  className={`px-2.5 py-1 rounded transition whitespace-nowrap ${
                    progressUnit === 'TASKS'
                      ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tareas
                </button>
              </div>
            </div>

            {phaseDistribution ? (
              <div className="space-y-2.5">
                <div className="w-full h-4 rounded-full bg-slate-100 overflow-hidden flex border border-slate-200">
                  {phaseDistribution.map((row) => {
                    const meta = getPhaseMeta(row.phase);
                    const value =
                      progressUnit === 'STORIES' ? row.stories_count : row.tasks_total;
                    const denominator =
                      progressUnit === 'STORIES' ? phaseTotalStories : Math.max(1, phaseTotalTasks);
                    const pct = value > 0 ? (value / denominator) * 100 : 0;
                    if (pct <= 0) return null;
                    return (
                      <div
                        key={row.phase}
                        className={`${meta.barClass} h-full transition-all`}
                        style={{ width: `${pct}%` }}
                        title={
                          progressUnit === 'STORIES'
                            ? `${meta.label}: ${row.stories_count} historias`
                            : `${meta.label}: ${row.tasks_completed}/${row.tasks_total} tareas`
                        }
                      />
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 text-[11px] pt-0.5">
                  {phaseDistribution.map((row) => {
                    const meta = getPhaseMeta(row.phase);
                    return (
                      <div key={row.phase} className="flex items-center gap-1.5 min-w-0">
                        <span className={`w-2.5 h-2.5 rounded-sm ${meta.dotClass} shrink-0`} />
                        <span className="text-slate-600 truncate">
                          {meta.label}:{' '}
                          <strong className="text-slate-900 tabular-nums">
                            {progressUnit === 'STORIES'
                              ? row.stories_count
                              : `${row.tasks_completed}/${row.tasks_total}`}
                          </strong>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="w-full h-4 rounded-full bg-slate-100 overflow-hidden flex border border-slate-200">
                  {legacyDonePct > 0 && (
                    <div
                      className="bg-emerald-500 h-full transition-all"
                      style={{ width: `${legacyDonePct}%` }}
                      title={`Completado: ${legacyDonePct.toFixed(1)}%`}
                    />
                  )}
                  {legacyActivePct > 0 && (
                    <div
                      className="bg-indigo-500 h-full transition-all"
                      style={{ width: `${legacyActivePct}%` }}
                      title={`En ejecución: ${legacyActivePct.toFixed(1)}%`}
                    />
                  )}
                  {legacyPlanningPct > 0 && (
                    <div
                      className="bg-slate-300 h-full transition-all"
                      style={{ width: `${legacyPlanningPct}%` }}
                      title={`Por planificar: ${legacyPlanningPct.toFixed(1)}%`}
                    />
                  )}
                  {legacyBlockedPct > 0 && (
                    <div
                      className="bg-amber-400 h-full transition-all"
                      style={{ width: `${legacyBlockedPct}%` }}
                      title={`Bloqueado: ${legacyBlockedPct.toFixed(1)}%`}
                    />
                  )}
                </div>

                {progressUnit === 'STORIES' ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-1">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 shrink-0" />
                      <span className="text-slate-600">
                        Done: <strong className="text-slate-900">{progressSummary.stories_done}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500 shrink-0" />
                      <span className="text-slate-600">
                        Ejecución:{' '}
                        <strong className="text-slate-900">{progressSummary.stories_active}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-slate-300 shrink-0" />
                      <span className="text-slate-600">
                        Planning:{' '}
                        <strong className="text-slate-900">{progressSummary.stories_planning}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 shrink-0" />
                      <span className="text-slate-600">
                        Bloqueadas: <strong className="text-slate-900">{legacyBlockedTotal}</strong>
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1">
                    <span>
                      Avance global sobre tareas conocidas:{' '}
                      <strong className="text-slate-900">{legacyDonePct.toFixed(1)}%</strong>
                    </span>
                    <span className="font-mono">
                      {progressSummary.tasks_completed}/{progressSummary.tasks_total}
                    </span>
                  </div>
                )}
              </div>
            )}

            {progressSummary.unestimated_stories_count > 0 && (
              <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200/80 rounded-md px-2.5 py-1.5">
                ETA parcial: <strong>{progressSummary.unestimated_stories_count}</strong> historias en
                PLANNING aún sin tareas desglosadas.
              </div>
            )}
          </div>

          {/* Sub-panel: Cobertura por Repositorio */}
          <div
            data-container="cockpit-repo-coverage"
            className="border-t border-slate-100 pt-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <FolderGit2 className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                <h3 className="text-xs font-bold text-slate-800 truncate">
                  Cobertura OpenSpec por Repositorio
                </h3>
              </div>
              <Link
                to={`/projects/${encodedProjectKey}/repositories`}
                className="text-[11px] font-semibold text-indigo-700 hover:underline inline-flex items-center gap-0.5 whitespace-nowrap shrink-0"
              >
                Ver mapa <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            {repositoryCoverage.length === 0 ? (
              <div className="text-[11px] text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-lg px-3 py-2">
                Sin repositorios registrados con métricas de cobertura aún.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                {repositoryCoverage.map((repo) => {
                  const hasPct =
                    typeof repo.coverage_pct === 'number' && Number.isFinite(repo.coverage_pct);
                  const clampedPct = hasPct
                    ? Math.max(0, Math.min(100, Math.round(repo.coverage_pct!)))
                    : 0;
                  const repoLabelPct = !repo.has_openspec
                    ? 'Sin OpenSpec'
                    : hasPct
                      ? `${clampedPct}%`
                      : '—';

                  return (
                    <Link
                      key={repo.repository_id || repo.repository_name}
                      to={`/projects/${encodedProjectKey}/repositories/${encodeURIComponent(
                        repo.repository_name,
                      )}`}
                      className="rounded-lg border border-slate-200 bg-slate-50/60 hover:bg-indigo-50/40 hover:border-indigo-200 p-2.5 transition space-y-1.5 min-w-0"
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <span
                          className="font-mono text-[11px] font-semibold text-slate-800 truncate"
                          title={repo.repository_name}
                        >
                          {repo.repository_name}
                        </span>
                        <span
                          className={`text-[10px] font-mono font-bold whitespace-nowrap shrink-0 ${
                            !repo.has_openspec
                              ? 'text-slate-400'
                              : clampedPct >= 80
                                ? 'text-emerald-700'
                                : clampedPct >= 40
                                  ? 'text-amber-700'
                                  : 'text-slate-600'
                          }`}
                        >
                          {repoLabelPct}
                        </span>
                      </div>

                      <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                        {hasPct && (
                          <div
                            className={`h-full rounded-full transition-all ${
                              clampedPct >= 80
                                ? 'bg-emerald-500'
                                : clampedPct >= 40
                                  ? 'bg-indigo-500'
                                  : 'bg-amber-500'
                            }`}
                            style={{ width: `${clampedPct}%` }}
                          />
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-1 text-[10px] text-slate-500 font-mono">
                        <span className="truncate">
                          {repo.specs_count} specs · {repo.active_changes_count} act. ·{' '}
                          {repo.archived_changes_count} arch.
                        </span>
                        {repo.openspec_version && (
                          <span className="text-slate-400 shrink-0">v{repo.openspec_version}</span>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </Card>

        {/* Panel B: Pulso de Velocidad (24H / 7D) */}
        <Card
          data-container="cockpit-throughput-panel"
          className="lg:col-span-6 p-4 border border-slate-200 bg-white shadow-sm flex flex-col justify-between gap-3 min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <BarChart3 className="w-4 h-4 text-indigo-600 shrink-0" />
              <h2 className="text-sm font-bold text-slate-900">Pulso de Velocidad</h2>
              <span
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${getTrendBadgeClass(
                  throughputSummary.trendDirection,
                )}`}
              >
                {renderTrendIcon(throughputSummary.trendDirection)}
                {formatTrendBadge(throughputSummary.trendPct, throughputSummary.trendDirection)}
              </span>
            </div>

            <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
              <div className="flex rounded-md bg-slate-100 p-0.5 text-[11px] font-medium">
                {(['TASKS', 'CHANGES', 'STORIES'] as CockpitThroughputMetric[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setThroughputMetric(m)}
                    className={`px-2 py-0.5 rounded transition whitespace-nowrap ${
                      throughputMetric === m
                        ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {m === 'TASKS' ? 'Tareas' : m === 'CHANGES' ? 'Changes' : 'Stories'}
                  </button>
                ))}
              </div>
              <div className="flex rounded-md bg-slate-100 p-0.5 text-[11px] font-medium">
                {(['24H', '7D'] as CockpitThroughputWindow[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => {
                      setThroughputWindow(w);
                      setHoveredBucketIdx(null);
                    }}
                    className={`px-2 py-0.5 rounded transition whitespace-nowrap ${
                      throughputWindow === w
                        ? 'bg-white text-slate-900 shadow-sm font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Native SVG Bar Chart */}
          <div className="relative h-32 w-full">
            {activeBuckets.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Sin datos de velocidad aún.
              </div>
            ) : (
              <>
                <svg
                  viewBox={`0 0 ${activeBuckets.length * 24} 88`}
                  className="w-full h-24 overflow-visible"
                  preserveAspectRatio="none"
                >
                  <line
                    x1="0"
                    y1="76"
                    x2={activeBuckets.length * 24}
                    y2="76"
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />
                  {activeBuckets.map((b, idx) => {
                    const val = getBucketValue(b);
                    const barHeight = val > 0 ? Math.max(4, (val / maxBucketValue) * 68) : 2;
                    const x = idx * 24 + 4;
                    const y = 76 - barHeight;
                    const isHovered = hoveredBucketIdx === idx;
                    return (
                      <g
                        key={b.bucket_start}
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
                            val === 0
                              ? '#e2e8f0'
                              : isHovered
                                ? '#4338ca'
                                : throughputMetric === 'TASKS'
                                  ? '#6366f1'
                                  : throughputMetric === 'CHANGES'
                                    ? '#9333ea'
                                    : '#10b981'
                          }
                        />
                      </g>
                    );
                  })}
                </svg>
                <div className="flex justify-between text-[10px] font-mono text-slate-400 px-1">
                  <span>{formatBucketLabel(activeBuckets[0].bucket_start, throughputWindow)}</span>
                  {activeBuckets.length > 2 && (
                    <span>
                      {formatBucketLabel(
                        activeBuckets[Math.floor(activeBuckets.length / 2)].bucket_start,
                        throughputWindow,
                      )}
                    </span>
                  )}
                  <span>
                    {formatBucketLabel(
                      activeBuckets[activeBuckets.length - 1].bucket_start,
                      throughputWindow,
                    )}
                  </span>
                </div>
                {hoveredBucketIdx !== null && activeBuckets[hoveredBucketIdx] && (
                  <div className="absolute top-0 right-1 px-2 py-1 rounded bg-slate-900 text-white text-[11px] font-mono shadow-sm pointer-events-none">
                    {formatBucketLabel(activeBuckets[hoveredBucketIdx].bucket_start, throughputWindow)}
                    : {getBucketValue(activeBuckets[hoveredBucketIdx])}{' '}
                    {throughputMetric === 'TASKS'
                      ? 'tareas'
                      : throughputMetric === 'CHANGES'
                        ? 'changes'
                        : 'stories'}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 border-t border-slate-100 pt-2">
            {throughputWindow === '7D' ? (
              <span className="tabular-nums">
                Total 7D: <strong className="text-slate-900">{throughputSummary.total}</strong>{' '}
                {throughputMetric === 'TASKS'
                  ? 'tareas'
                  : throughputMetric === 'CHANGES'
                    ? 'changes'
                    : 'stories'}
                {throughputSummary.previousTotal !== null && (
                  <>
                    {' '}
                    · Prev. 7D: <strong>{throughputSummary.previousTotal}</strong>
                  </>
                )}
              </span>
            ) : (
              <span className="tabular-nums">
                Promedio: <strong>{throughputSummary.tasksPerHour24h}</strong> tareas/h ·{' '}
                <strong>{throughputSummary.changesCompleted24h}</strong> changes/24h
              </span>
            )}
            <span className="tabular-nums">
              Ciclo medio por change:{' '}
              <strong>
                {throughputSummary.avgChangeCycleMinutes != null
                  ? `${throughputSummary.avgChangeCycleMinutes} min`
                  : '—'}
              </strong>
            </span>
          </div>
        </Card>
      </div>

      {/* ZONA 3: Foco Activo (#1) + Bandeja de Bloqueos (grid 12 cols desktop / apilado móvil) */}
      <div
        data-container="cockpit-focus-section"
        className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
      >
        <div className="lg:col-span-7 min-w-0">
          {selectedNext || activeHealth ? (
            <div
              data-container="cockpit-active-focus-banner"
              className={`rounded-xl border p-4 shadow-sm space-y-3 ${
                isStalled
                  ? 'border-amber-300 bg-gradient-to-r from-amber-50 via-white to-amber-50/40'
                  : 'border-indigo-200 bg-gradient-to-r from-indigo-50/90 via-white to-emerald-50/60'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div
                    className={`h-9 w-9 rounded-lg text-white flex items-center justify-center shrink-0 shadow-sm ${
                      isStalled ? 'bg-amber-600' : 'bg-indigo-600'
                    }`}
                  >
                    <Play className="w-4 h-4 fill-current" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center flex-wrap gap-1.5 text-xs">
                      <span
                        className={`font-bold uppercase tracking-wider text-[10px] px-2 py-0.5 rounded text-white ${
                          isStalled ? 'bg-amber-600' : 'bg-indigo-600'
                        }`}
                      >
                        Foco Activo (#1)
                      </span>
                      <Badge
                        variant="secondary"
                        className={
                          (selectedNext?.phase || activeHealth?.phase) === 'APPLYING'
                            ? 'text-[10px] bg-indigo-100 text-indigo-800 border-indigo-200'
                            : 'text-[10px] bg-emerald-100 text-emerald-800 border-emerald-200'
                        }
                      >
                        {selectedNext?.phase || activeHealth?.phase}
                      </Badge>
                      <span className="font-mono font-bold text-slate-800">
                        {selectedNext?.change_key ||
                          activeHealth?.change_key ||
                          selectedNext?.change_slug ||
                          activeHealth?.change_slug}
                      </span>
                      {(selectedNext?.repository_name || activeHealth?.repository_name) && (
                        <span className="font-mono text-[11px] text-slate-500 truncate">
                          · {selectedNext?.repository_name || activeHealth?.repository_name}
                        </span>
                      )}
                      {activeHealth?.agent_name && focusAgentLabel && (
                        <span
                          title={activeHealth.agent_name}
                          className="inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200"
                        >
                          <Bot className="w-3 h-3 shrink-0" aria-hidden="true" />
                          {focusAgentLabel}
                        </span>
                      )}
                      {(selectedNext?.phase || activeHealth?.phase) === 'APPLYING' && (
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[11px] px-2 py-0.5 rounded-full border ${
                            isStalled
                              ? 'bg-red-100 text-red-800 border-red-200 font-semibold'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          {formatDuration(liveElapsedSeconds)}
                          {isStalled ? ' · Estancada' : ''}
                        </span>
                      )}
                    </div>

                    {selectedNext ? (
                      <p className="text-sm font-semibold text-slate-900">
                        {selectedNext.next_task.task_code ? (
                          <span className="font-mono text-indigo-700 mr-1.5">
                            {selectedNext.next_task.task_code}
                          </span>
                        ) : null}
                        {selectedNext.next_task.title || selectedNext.next_task.description}
                      </p>
                    ) : activeHealth?.story_title ? (
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {activeHealth.story_title}
                      </p>
                    ) : null}

                    {/* OpenSpec artifact pipeline stepper */}
                    {hasArtifactStepper && focusArtifactStatus && (
                      <div
                        aria-label="Pipeline de artefactos OpenSpec"
                        className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-1.5 pt-0.5"
                      >
                        {ARTIFACT_PIPELINE_STEPS.map((step, idx) => {
                          const rawState = String(
                            focusArtifactStatus[step.key] ?? 'pending',
                          ).toLowerCase();
                          const chipClass =
                            rawState === 'done'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : rawState === 'skipped'
                                ? 'bg-slate-100 text-slate-500 border-slate-200 line-through'
                                : 'bg-white text-slate-600 border-slate-200';
                          return (
                            <React.Fragment key={step.key}>
                              <span
                                className={`inline-flex items-center justify-center sm:justify-start gap-1 px-2 py-0.5 rounded-md border font-mono text-[10px] font-medium ${chipClass}`}
                              >
                                {rawState === 'done' ? (
                                  <CheckCircle2
                                    className="w-3 h-3 text-emerald-600 shrink-0"
                                    aria-hidden="true"
                                  />
                                ) : rawState === 'skipped' ? (
                                  <Minus
                                    className="w-3 h-3 text-slate-400 shrink-0"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <span
                                    className="w-1.5 h-1.5 rounded-full bg-slate-300 shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                                <span>{step.label}</span>
                              </span>
                              {idx < ARTIFACT_PIPELINE_STEPS.length - 1 && (
                                <ArrowRight
                                  className="hidden sm:inline w-3 h-3 text-slate-300 shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs h-8 bg-white whitespace-nowrap"
                    onClick={() =>
                      openChangeDrawer(
                        selectedNext?.change_key ||
                          selectedNext?.change_id ||
                          activeHealth?.change_key ||
                          activeHealth!.change_id,
                        'tasks',
                      )
                    }
                  >
                    Ver Change
                  </Button>
                  {(selectedNext?.story_key || activeHealth?.story_key) && (
                    <Button
                      variant="primary"
                      size="sm"
                      className="text-xs h-8 whitespace-nowrap"
                      onClick={() =>
                        setSelectedStoryKey(
                          selectedNext?.story_key || activeHealth?.story_key || null,
                        )
                      }
                    >
                      Ver Story
                    </Button>
                  )}
                </div>
              </div>

              {/* Dual progress bars */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] font-mono text-slate-600">
                    <span>Change</span>
                    <span>
                      {selectedNext?.tasks_completed ?? activeHealth?.tasks_completed ?? 0}/
                      {selectedNext?.tasks_total ?? activeHealth?.tasks_total ?? 0}
                    </span>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-indigo-600 h-1.5 rounded-full transition-all"
                      style={{
                        width: `${(() => {
                          const total = selectedNext?.tasks_total ?? activeHealth?.tasks_total ?? 0;
                          const done =
                            selectedNext?.tasks_completed ?? activeHealth?.tasks_completed ?? 0;
                          return total > 0 ? Math.round((done / total) * 100) : 0;
                        })()}%`,
                      }}
                    />
                  </div>
                </div>

                {activeHealth && activeHealth.story_tasks_total > 0 && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] font-mono text-slate-600">
                      <span>Story {activeHealth.story_key}</span>
                      <span>
                        {activeHealth.story_tasks_completed}/{activeHealth.story_tasks_total} (
                        {activeHealth.story_progress_pct}%)
                      </span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                      <div
                        className="bg-emerald-500 h-1.5 rounded-full transition-all"
                        style={{ width: `${activeHealth.story_progress_pct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Multi-agent active changes list */}
              {activeChangesList.length > 1 && (
                <div
                  data-container="cockpit-active-agents-list"
                  className="border-t border-slate-200/70 pt-2.5 space-y-1.5"
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Agentes activos en paralelo ({activeChangesList.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {activeChangesList.map((ch) => {
                      const agentLabel = formatActiveAgentLabel(ch.agent_name);
                      return (
                        <button
                          key={ch.change_id}
                          type="button"
                          onClick={() => openChangeDrawer(ch.change_key || ch.change_id, 'tasks')}
                          className="text-left flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white/90 hover:bg-indigo-50/50 hover:border-indigo-200 px-2.5 py-1.5 transition min-w-0"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono text-[11px] font-bold text-slate-800 truncate">
                                {ch.change_key || ch.change_slug}
                              </span>
                              {agentLabel && (
                                <span
                                  title={ch.agent_name || undefined}
                                  className="text-[10px] font-mono px-1 rounded bg-indigo-50 text-indigo-700 shrink-0"
                                >
                                  {agentLabel}
                                </span>
                              )}
                            </div>
                            {ch.repository_name && (
                              <div className="font-mono text-[10px] text-slate-500 truncate">
                                {ch.repository_name}
                              </div>
                            )}
                          </div>
                          <span className="font-mono text-[10px] font-semibold text-slate-600 tabular-nums shrink-0">
                            {ch.tasks_completed}/{ch.tasks_total}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div
              data-container="cockpit-stalled-banner"
              className="rounded-xl border border-amber-200 bg-amber-50/90 p-4 shadow-sm flex items-start gap-3"
            >
              <div className="h-9 w-9 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center flex-wrap gap-1.5">
                  <span className="font-bold uppercase tracking-wider text-[10px] px-2 py-0.5 rounded bg-amber-600 text-white">
                    Pipeline Detenido · Sin Siguiente Tarea (#1)
                  </span>
                  {exclusions && (
                    <div className="flex items-center flex-wrap gap-1.5 text-[11px] text-amber-900">
                      {exclusions.unapproved_or_stale > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-200">
                          {exclusions.unapproved_or_stale} sin aprobar/stale
                        </span>
                      )}
                      {exclusions.blocked_questions > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-800 border border-red-200">
                          {exclusions.blocked_questions} pregunta(s)
                        </span>
                      )}
                      {exclusions.pending_dependencies > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 border border-orange-200">
                          {exclusions.pending_dependencies} dep. pendiente(s)
                        </span>
                      )}
                      {exclusions.verifying_ready_to_archive > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 border border-purple-200">
                          {exclusions.verifying_ready_to_archive} en Verifying
                        </span>
                      )}
                      {exclusions.planning_or_pending > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                          {exclusions.planning_or_pending} en planning/pending
                        </span>
                      )}
                      {exclusions.empty_tasks > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                          {exclusions.empty_tasks} sin tareas
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <p className="text-xs font-medium text-amber-950">
                  {nextWork?.message || 'No hay tareas elegibles para implementar en este momento.'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Bandeja de Bloqueos Colapsable */}
        <Card
          data-container="cockpit-blockers-tray"
          className="lg:col-span-5 border-slate-200 bg-white overflow-hidden shadow-sm min-w-0"
        >
          <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
            <button
              type="button"
              onClick={() => setTrayExpanded((prev) => !prev)}
              className="flex items-center gap-2 text-xs font-semibold text-slate-800 hover:text-indigo-700 transition min-w-0"
            >
              {trayExpanded ? (
                <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
              )}
              {humanAttention.total === 0 ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 truncate">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />0 bloqueos humanos
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-red-700 truncate">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  {humanAttention.total} bloqueo(s) humanos
                </span>
              )}
            </button>

            {trayExpanded && (
              <div className="flex rounded-md bg-slate-200/70 p-0.5 text-[11px] sm:text-xs font-medium overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => setTrayTab('HUMAN')}
                  className={`px-2 py-0.5 rounded transition whitespace-nowrap ${
                    trayTab === 'HUMAN'
                      ? 'bg-white text-red-700 shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Humano ({humanItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTrayTab('PIPELINE')}
                  className={`px-2 py-0.5 rounded transition whitespace-nowrap ${
                    trayTab === 'PIPELINE'
                      ? 'bg-white text-purple-700 shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pipeline ({pipelineItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTrayTab('DEPENDENCIES')}
                  className={`px-2 py-0.5 rounded transition whitespace-nowrap ${
                    trayTab === 'DEPENDENCIES'
                      ? 'bg-white text-orange-700 shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Dependencias ({dependencyWaits.length})
                </button>
              </div>
            )}
          </div>

          {trayExpanded && (
            <div className="border-t border-slate-100 max-h-64 overflow-y-auto divide-y divide-slate-100">
              {activeTrayItems.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">
                  Sin elementos en esta bandeja.
                </div>
              ) : (
                activeTrayItems.map(renderReviewRow)
              )}
            </div>
          )}
        </Card>
      </div>

      {/* ZONA 4: Dos Columnas Inferiores */}
      <div data-container="cockpit-columns" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Columna Izquierda: Pendientes Agrupados */}
        <Card
          data-container="cockpit-pending-queue-panel"
          className="lg:col-span-7 border-slate-200 bg-white flex flex-col overflow-hidden shadow-sm min-w-0"
        >
          <div className="shrink-0 px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center space-x-2 min-w-0">
              <Play className="w-4 h-4 text-indigo-600 shrink-0" />
              <h2 className="text-sm font-bold text-slate-900 truncate">
                Pendientes Agrupados ({executionQueue.length})
              </h2>
            </div>

            <div className="flex rounded-md bg-slate-100 p-0.5 text-[11px] font-medium shrink-0">
              <button
                type="button"
                onClick={() => setPendingGrouping('STATUS')}
                className={`px-2.5 py-1 rounded transition whitespace-nowrap ${
                  pendingGrouping === 'STATUS'
                    ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Por Estado
              </button>
              <button
                type="button"
                onClick={() => setPendingGrouping('MODULE')}
                className={`px-2.5 py-1 rounded transition whitespace-nowrap ${
                  pendingGrouping === 'MODULE'
                    ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Por Módulo
              </button>
            </div>
          </div>

          <div className="max-h-[520px] overflow-y-auto divide-y divide-slate-100">
            {groupedPending.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No hay historias activas en cola.
              </div>
            ) : (
              groupedPending.map((group) => {
                const isCollapsed = Boolean(collapsedGroups[group.id]);
                return (
                  <div key={group.id} data-queue-group={group.id}>
                    <button
                      type="button"
                      onClick={() => toggleGroupCollapsed(group.id)}
                      className="w-full px-4 py-2 bg-slate-50/80 hover:bg-slate-100/80 transition flex items-center justify-between text-xs font-semibold text-slate-800"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isCollapsed ? (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        )}
                        {group.color && (
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: group.color }}
                          />
                        )}
                        <span className="truncate">{group.label}</span>
                      </div>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 shrink-0">
                        {group.items.length}
                      </span>
                    </button>

                    {!isCollapsed && (
                      <div className="divide-y divide-slate-100">
                        {group.items.map((st) => {
                          const stateMeta = getExecutionStateMeta(st.execution_state);
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => setSelectedStoryKey(st.key)}
                              className={`w-full text-left px-4 py-2.5 hover:bg-slate-50 transition space-y-1 ${
                                st.is_next_work ? 'bg-indigo-50/40' : ''
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                                  <span
                                    className={`font-mono text-[11px] font-bold px-1.5 py-0.5 rounded ${
                                      st.is_next_work
                                        ? 'bg-indigo-600 text-white'
                                        : 'bg-slate-100 text-slate-700'
                                    }`}
                                  >
                                    #{st.queue_position}
                                  </span>
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${
                                      PRIORITY_DOT_CLASS[st.priority] || 'bg-blue-500'
                                    }`}
                                    title={`Prioridad: ${st.priority}`}
                                  />
                                  <span className="font-mono text-xs font-bold text-indigo-700">
                                    {st.key}
                                  </span>
                                  <Badge
                                    variant="secondary"
                                    className={`text-[10px] font-semibold px-1.5 py-0 ${stateMeta.className}`}
                                  >
                                    {st.is_next_work ? 'Siguiente #1' : stateMeta.label}
                                  </Badge>
                                </div>

                                {st.tasks_total > 0 && (
                                  <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                                    {st.tasks_completed}/{st.tasks_total} ({st.progress_pct}%)
                                  </span>
                                )}
                              </div>

                              <p className="text-xs font-medium text-slate-900 truncate">
                                {st.title}
                              </p>

                              <div className="flex items-center flex-wrap gap-2 text-[11px] text-slate-500">
                                <span className="font-mono">
                                  {st.changes_count} {st.changes_count === 1 ? 'change' : 'changes'}
                                </span>
                                {st.epic && pendingGrouping === 'STATUS' && (
                                  <span className="inline-flex items-center gap-1 truncate max-w-[160px]">
                                    <span
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                      style={{ backgroundColor: st.epic.color || '#6366f1' }}
                                    />
                                    <span className="truncate">{st.epic.title}</span>
                                  </span>
                                )}
                                {st.pending_dependency_keys.length > 0 && (
                                  <span className="inline-flex items-center gap-1 text-orange-700 font-medium">
                                    <Link2 className="w-3 h-3" />
                                    Espera {st.pending_dependency_keys.join(', ')}
                                  </span>
                                )}
                                {st.open_questions_count > 0 && (
                                  <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                                    <HelpCircle className="w-3 h-3" />
                                    {st.open_questions_count} preg.
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </Card>

        {/* Columna Derecha: Actividad y Cierres Recientes */}
        <Card
          data-container="cockpit-recent-closures-panel"
          className="lg:col-span-5 border-slate-200 bg-white flex flex-col overflow-hidden shadow-sm min-w-0"
        >
          <div className="shrink-0 px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center space-x-2 min-w-0">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
              <h2 className="text-sm font-bold text-slate-900 truncate">
                Actividad y Cierres Recientes
              </h2>
            </div>

            <div className="flex rounded-md bg-slate-100 p-0.5 text-[11px] font-medium shrink-0">
              <button
                type="button"
                onClick={() => setClosuresTab('STORIES')}
                className={`px-2.5 py-1 rounded transition whitespace-nowrap ${
                  closuresTab === 'STORIES'
                    ? 'bg-white text-emerald-700 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Stories ({dashboard.recent_completed_stories.length})
              </button>
              <button
                type="button"
                onClick={() => setClosuresTab('CHANGES')}
                className={`px-2.5 py-1 rounded transition whitespace-nowrap ${
                  closuresTab === 'CHANGES'
                    ? 'bg-white text-purple-700 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Changes ({dashboard.recent_completed_changes.length})
              </button>
            </div>
          </div>

          <div className="max-h-[520px] overflow-y-auto divide-y divide-slate-100">
            {closuresTab === 'STORIES' ? (
              storyClosureEntries.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No hay stories completadas aún.
                </div>
              ) : (
                storyClosureEntries.map((entry) => {
                  if (entry.kind === 'BATCH') {
                    const ts = formatFinishTimestamp(entry.timestampIso);
                    const isOpen = Boolean(expandedBatches[entry.id]);
                    return (
                      <div key={entry.id} className="bg-slate-50/50">
                        <button
                          type="button"
                          onClick={() => toggleBatchExpanded(entry.id)}
                          className="w-full text-left px-4 py-2.5 hover:bg-slate-100/70 transition flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Package className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span className="text-xs font-semibold text-slate-800 truncate">
                              Lote de {entry.items.length} cierres
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700 shrink-0">
                              {entry.totalTasks} tareas
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500 shrink-0">
                            <span>{ts.absolute}</span>
                            {isOpen ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </div>
                        </button>
                        {isOpen && (
                          <div className="divide-y divide-slate-100 border-t border-slate-100 bg-white pl-4">
                            {entry.items.map((st: DashboardCompletedStoryItem) => {
                              const itemTs = formatFinishTimestamp(st.finished_at);
                              return (
                                <button
                                  key={st.id}
                                  type="button"
                                  onClick={() => setSelectedStoryKey(st.key)}
                                  className="w-full text-left px-4 py-2 hover:bg-slate-50 transition flex items-center justify-between gap-2"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="font-mono text-[11px] font-bold text-emerald-700 shrink-0">
                                      {st.key}
                                    </span>
                                    <span className="text-xs text-slate-800 truncate">
                                      {st.title}
                                    </span>
                                  </div>
                                  <span className="text-[10px] font-mono text-slate-500 shrink-0">
                                    {st.tasks_total} tareas · {itemTs.absolute}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }

                  const st = entry.item;
                  const ts = formatFinishTimestamp(st.finished_at);
                  const isHeavy = st.tasks_total >= 50;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSelectedStoryKey(st.key)}
                      className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center space-x-2 min-w-0">
                          <span className="font-mono text-[11px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 shrink-0">
                            {st.key}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {st.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                              isHeavy
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200 font-semibold'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {st.tasks_total} tareas
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">
                            {ts.absolute}
                          </span>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {st.tasks_completed}/{st.tasks_total} completadas · {ts.relative}
                        {st.is_estimated_time ? ' (aprox.)' : ''}
                      </div>
                    </button>
                  );
                })
              )
            ) : changeClosureEntries.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No hay changes terminados aún.
              </div>
            ) : (
              changeClosureEntries.map((entry) => {
                if (entry.kind === 'BATCH') {
                  const ts = formatFinishTimestamp(entry.timestampIso);
                  const isOpen = Boolean(expandedBatches[entry.id]);
                  return (
                    <div key={entry.id} className="bg-slate-50/50">
                      <button
                        type="button"
                        onClick={() => toggleBatchExpanded(entry.id)}
                        className="w-full text-left px-4 py-2.5 hover:bg-slate-100/70 transition flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Package className="w-4 h-4 text-purple-600 shrink-0" />
                          <span className="text-xs font-semibold text-slate-800 truncate">
                            Lote de {entry.items.length} changes
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700 shrink-0">
                            {entry.totalTasks} tareas
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500 shrink-0">
                          <span>{ts.absolute}</span>
                          {isOpen ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </div>
                      </button>
                      {isOpen && (
                        <div className="divide-y divide-slate-100 border-t border-slate-100 bg-white pl-4">
                          {entry.items.map((ch: DashboardCompletedChangeItem) => {
                            const itemTs = formatFinishTimestamp(ch.finished_at);
                            return (
                              <button
                                key={ch.id}
                                type="button"
                                onClick={() => openChangeDrawer(ch.key || ch.id, 'tasks')}
                                className="w-full text-left px-4 py-2 hover:bg-slate-50 transition flex items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="font-mono text-xs font-bold text-slate-800 truncate">
                                    {ch.key || ch.change_slug}
                                  </span>
                                  {renderChangePhaseBadge(ch.phase)}
                                </div>
                                <span className="text-[10px] font-mono text-slate-500 shrink-0">
                                  {ch.tasks_total} tareas · {itemTs.absolute}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }

                const ch = entry.item;
                const ts = formatFinishTimestamp(ch.finished_at);
                const isHeavy = ch.tasks_total >= 50;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => openChangeDrawer(ch.key || ch.id, 'tasks')}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center space-x-2 min-w-0">
                        <GitBranch className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                        <span className="font-mono text-xs font-bold text-slate-800 truncate">
                          {ch.key || ch.change_slug}
                        </span>
                        {renderChangePhaseBadge(ch.phase)}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                            isHeavy
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200 font-semibold'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {ch.tasks_total} tareas
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">{ts.absolute}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-mono truncate">
                        {ch.repository_name || 'repositorio'}
                        {ch.story_key ? ` · ${ch.story_key}` : ''}
                      </span>
                      <span className="shrink-0">
                        {ch.tasks_completed}/{ch.tasks_total} completadas · {ts.relative}
                        {ch.is_estimated_time ? ' (aprox.)' : ''}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>
      </div>

      {/* Story Detail Drawer */}
      <StoryDetailSheet
        open={!!selectedStoryKey}
        onClose={handleCloseStorySheet}
        story={(selectedStoryDetail as Story | null) || null}
        projectKey={projectKey}
        canReviewArtifacts={canReviewArtifacts}
        isArchived={isArchived}
      />

      {/* Change Detail & Artifact Approval Drawer */}
      <Sheet
        open={!!inspectedChangeRef && !!inspectedChangeDetail}
        onClose={() => setInspectedChangeRef(null)}
        containerName="change-inspect-sheet"
        title={
          inspectedChangeDetail
            ? `${inspectedChangeDetail.key ? inspectedChangeDetail.key + ' — ' : ''}${
                inspectedChangeDetail.change_slug
              }`
            : 'Detalle del Change'
        }
      >
        {inspectedChangeDetail && (
          <div className="space-y-5">
            <OpenSpecArtifactGraph
              artifactStatus={inspectedChangeDetail.artifact_status || {}}
              skipSpecs={inspectedChangeDetail.skip_specs}
              onSelectStage={handleSelectStageFromGraph}
            />

            <div className="flex border-b border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setInspectTab('tasks')}
                className={`px-4 py-2.5 border-b-2 transition flex items-center space-x-1.5 ${
                  inspectTab === 'tasks'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>
                  Tareas & OpenSpec ({inspectedChangeDetail.tasks_completed}/
                  {inspectedChangeDetail.tasks_total})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setInspectTab('artifacts')}
                className={`px-4 py-2.5 border-b-2 transition flex items-center space-x-1.5 ${
                  inspectTab === 'artifacts'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>
                  Visor de Artefactos OpenSpec ({inspectedChangeDetail.artifacts?.length || 0})
                </span>
              </button>
            </div>

            {inspectTab === 'tasks' ? (
              <StoryTaskReadOnlyList
                tasks={inspectedChangeDetail.tasks || []}
                artifacts={inspectedChangeDetail.artifacts || []}
                change={inspectedChangeDetail}
                syncedAt={inspectedChangeDetail.synced_at}
                onOpenArtifactInTab={(relPath) => {
                  setSelectedArtifactPath(relPath);
                  setInspectTab('artifacts');
                }}
              />
            ) : (
              <OpenSpecArtifactReadOnlyViewer
                artifacts={inspectedChangeDetail.artifacts || []}
                onApproveArtifact={handleApproveInspectedArtifact}
                onRequestChanges={handleRequestInspectedArtifactChanges}
                canReviewArtifacts={canReviewArtifacts}
                isArchived={isArchived}
                selectedPath={selectedArtifactPath}
                onSelectPathChange={setSelectedArtifactPath}
              />
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
};
