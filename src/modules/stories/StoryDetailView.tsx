import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  CheckSquare,
  ExternalLink,
  FileText,
  GitBranch,
  HelpCircle,
  History,
  Kanban,
  Layers,
  Link2,
  RefreshCw,
} from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { useChangeDetailQuery } from '../../hooks/useChangeDetailQuery';
import { useUserProfileQuery } from '../../hooks/useUserProfileQuery';
import { ApiError } from '../../services/apiClient';
import { changesService } from '../../services/changesService';
import { projectsService } from '../../services/projectsService';
import { questionsService } from '../../services/questionsService';
import { storiesService } from '../../services/storiesService';
import { Change } from '../../types';
import { resolveStoryPipelineStage } from '../board/boardFormatters';
import {
  canReviewArtifactsForProject,
  getChangeInspectPath,
  getPhaseBadgeMeta,
  getStoryDetailPath,
} from '../changes/changeFormatters';
import { OpenSpecArtifactGraph, OpenSpecStageKey } from '../openspec/OpenSpecArtifactGraph';
import { OpenSpecArtifactReadOnlyViewer } from '../openspec/OpenSpecArtifactReadOnlyViewer';
import { SafeMarkdownContent } from '../openspec/SafeMarkdownContent';
import { InlineReferenceText } from '../openspec/InlineReferenceText';
import { ConstitutionReferenceProvider } from '../constitution/ConstitutionReferenceProvider';
import { QuestionInboxList } from '../questions/QuestionInboxList';
import { useRealtimeRefetchInterval } from '../realtime/RealtimeEventsContext';
import { StoryActivityTimeline } from './StoryActivityTimeline';
import { StoryTaskReadOnlyList } from './StoryTaskReadOnlyList';

export interface StoryDetailViewProps {
  projectKey?: string;
  storyRef?: string;
}

function getArtifactPillClass(status?: string): string {
  const normalized = (status || '').toLowerCase();
  if (normalized === 'done' || normalized === 'approved') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (normalized === 'skipped') {
    return 'bg-slate-100 text-slate-500 border-slate-200';
  }
  return 'bg-amber-50 text-amber-800 border-amber-200';
}

function getArtifactPillText(label: string, status?: string): string {
  const normalized = (status || '').toLowerCase();
  if (normalized === 'done' || normalized === 'approved') return `${label}: ✓`;
  if (normalized === 'skipped') return `${label}: omit.`;
  return `${label}: pend.`;
}

function summarizeChangeOpenSpec(ch: Change) {
  const st = ch.artifact_status || {};
  const proposal =
    st.proposal ||
    (ch.artifacts?.some((a) => a.rel_path.includes('proposal.md')) ? 'done' : 'pending');
  const design =
    st.design ||
    (ch.artifacts?.some((a) => a.rel_path.includes('design.md')) ? 'done' : 'pending');
  const specs = ch.skip_specs
    ? 'skipped'
    : st.specs ||
      (ch.artifacts?.some((a) => a.rel_path.startsWith('specs/') || a.rel_path.includes('spec.md'))
        ? 'done'
        : 'pending');
  const tasksDone = ch.tasks_total > 0 && ch.tasks_completed >= ch.tasks_total;
  return { proposal, design, specs, tasksDone };
}

function mapStoryDetailError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403 || error.code === 'FORBIDDEN') {
      return 'No tienes permisos para consultar esta historia en este proyecto.';
    }
    if (error.status === 404 || error.code === 'STORY_NOT_FOUND') {
      return 'No se encontró la historia solicitada en este proyecto.';
    }
    return 'No se pudo cargar el detalle de la historia. Intenta nuevamente.';
  }
  return 'No se pudo conectar con el servidor para cargar esta historia. Verifica tu conexión e intenta nuevamente.';
}

export const StoryDetailView: React.FC<StoryDetailViewProps> = ({
  projectKey: propProjectKey,
  storyRef: propStoryRef,
}) => {
  const params = useParams<{ projectKey: string; storyRef: string }>();
  const queryClient = useQueryClient();

  const storyRef = propStoryRef || params.storyRef || '';
  const routeProjectKey = propProjectKey || params.projectKey || '';
  const refetchInterval4s = useRealtimeRefetchInterval(4000);
  const refetchInterval5s = useRealtimeRefetchInterval(5000);

  const [selectedChangeId, setSelectedChangeId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'tasks' | 'artifacts' | 'questions' | 'logs'>('tasks');
  const [selectedArtifactPath, setSelectedArtifactPath] = useState<string>('');

  const storyQuery = useQuery({
    queryKey: ['story', storyRef],
    queryFn: () => storiesService.getStory(storyRef),
    enabled: Boolean(storyRef),
    refetchInterval: refetchInterval4s,
  });

  const currentStory = storyQuery.data;

  useEffect(() => {
    setSelectedChangeId('');
    setSelectedArtifactPath('');
    setActiveTab('tasks');
  }, [storyRef]);

  useEffect(() => {
    if (!currentStory?.changes?.length) {
      setSelectedChangeId('');
      return;
    }
    if (!currentStory.changes.some((c) => c.id === selectedChangeId)) {
      setSelectedChangeId(currentStory.changes[0].id);
      setSelectedArtifactPath('');
    }
  }, [currentStory?.id, currentStory?.changes, selectedChangeId]);

  const effectiveProjectKey =
    routeProjectKey || (currentStory?.key ? currentStory.key.split('-')[0] : '');
  const encodedProjectKey = encodeURIComponent(effectiveProjectKey);

  const profileQuery = useUserProfileQuery();
  const projectQuery = useQuery({
    queryKey: ['project', effectiveProjectKey],
    queryFn: () => projectsService.getProject(effectiveProjectKey),
    enabled: Boolean(effectiveProjectKey),
  });

  const effectiveIsArchived = projectQuery.data?.status === 'ARCHIVED';
  const effectiveCanReviewArtifacts =
    !profileQuery.isLoading &&
    canReviewArtifactsForProject(profileQuery.data, profileQuery.isError, effectiveProjectKey);

  const linkedChanges = currentStory?.changes || [];
  const baseChange =
    linkedChanges.find((c) => c.id === selectedChangeId) || linkedChanges[0] || null;
  const baseChangeRef = baseChange ? baseChange.key || baseChange.id : null;

  const changeDetailQuery = useChangeDetailQuery(baseChangeRef);
  const currentChange = changeDetailQuery.data || baseChange;

  const questionsQuery = useQuery({
    queryKey: ['questions', 'story', storyRef],
    queryFn: () => questionsService.getQuestions({ story_ref: storyRef }),
    enabled: Boolean(storyRef),
    refetchInterval: refetchInterval5s,
  });

  const logsQuery = useQuery({
    queryKey: ['story_logs', storyRef],
    queryFn: () => storiesService.getStoryLogs(storyRef),
    enabled: Boolean(storyRef),
    refetchInterval: refetchInterval4s,
  });

  const phaseBreakdown = useMemo(() => {
    if (linkedChanges.length === 0) return 'Sin changes vinculados';
    const counts = new Map<string, number>();
    for (const ch of linkedChanges) {
      counts.set(ch.phase, (counts.get(ch.phase) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([phase, count]) => `${count} ${phase}`)
      .join(' · ');
  }, [linkedChanges]);

  const invalidateReviewQueries = async () => {
    const keys: ReadonlyArray<readonly string[]> = [
      ['changes', effectiveProjectKey],
      ['story'],
      ['stories', effectiveProjectKey],
      ['change_detail'],
      ['project_dashboard', effectiveProjectKey],
    ];
    await Promise.all(
      keys
        .filter((k) => k.every((seg) => Boolean(seg)))
        .map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
  };

  const handleApproveArtifact = async (artifactId: string) => {
    if (!currentChange) return;
    await changesService.approveArtifact(currentChange.key || currentChange.id, artifactId);
    await invalidateReviewQueries();
  };

  const handleRequestArtifactChanges = async (artifactId: string, reason: string) => {
    if (!currentChange) return;
    await changesService.requestArtifactChanges(
      currentChange.key || currentChange.id,
      artifactId,
      { reason },
    );
    await invalidateReviewQueries();
  };

  const handleAddComment = async (content: string) => {
    if (!currentStory) return;
    await storiesService.addStoryLog(currentStory.key, { content });
    await queryClient.invalidateQueries({ queryKey: ['story_logs', storyRef] });
  };

  const handleSelectStageFromGraph = (stage: OpenSpecStageKey) => {
    const arts = currentChange?.artifacts || [];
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
    setActiveTab('artifacts');
  };

  const handleOpenArtifactFromTasks = (relPath: string) => {
    setSelectedArtifactPath(relPath);
    setActiveTab('artifacts');
  };

  const handleRefresh = () => {
    void storyQuery.refetch();
    void questionsQuery.refetch();
    void logsQuery.refetch();
    if (baseChangeRef) {
      void changeDetailQuery.refetch();
    }
  };

  const isRefreshing =
    storyQuery.isFetching ||
    questionsQuery.isFetching ||
    logsQuery.isFetching ||
    changeDetailQuery.isFetching;

  const headerNode = (
    <div
      data-container="story-detail-header"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
    >
      <div className="flex items-center gap-3 min-w-0">
        <Link
          to={`/projects/${encodedProjectKey}`}
          className="p-1.5 rounded-lg hover:bg-slate-100 transition text-slate-500 shrink-0"
          aria-label="Volver al Cockpit del proyecto"
          title="Volver al Cockpit del proyecto"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            {effectiveProjectKey && (
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100">
                {effectiveProjectKey}
              </span>
            )}
            <span className="font-mono text-xs font-semibold text-slate-700">
              Historia {currentStory?.key || storyRef}
            </span>
          </div>
          <nav
            aria-label="Breadcrumb de historia"
            className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500"
          >
            <Link
              to={`/projects/${encodedProjectKey}`}
              className="hover:text-indigo-700 transition font-medium"
            >
              {projectQuery.data?.name || effectiveProjectKey || 'Proyecto'}
            </Link>
            {currentStory?.epic && (
              <>
                <span aria-hidden="true">/</span>
                <span className="font-mono text-slate-600">{currentStory.epic.key}</span>
              </>
            )}
            <span aria-hidden="true">/</span>
            <span className="font-mono font-semibold text-slate-800">
              {currentStory?.key || storyRef}
            </span>
          </nav>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Link to={`/projects/${encodedProjectKey}`}>
          <Button variant="outline" size="sm" className="h-8 text-xs">
            Cockpit
          </Button>
        </Link>
        <Link to={`/projects/${encodedProjectKey}/kanban`}>
          <Button variant="outline" size="sm" className="h-8 text-xs inline-flex items-center gap-1.5">
            <Kanban className="w-3.5 h-3.5" />
            <span>Kanban</span>
          </Button>
        </Link>
        <Link to={`/projects/${encodedProjectKey}/changes`}>
          <Button variant="outline" size="sm" className="h-8 text-xs inline-flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" />
            <span>Changes</span>
          </Button>
        </Link>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="h-8 text-xs inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>Refrescar</span>
        </Button>
      </div>
    </div>
  );

  if (storyQuery.isLoading) {
    return (
      <div data-container="story-detail-view" className="space-y-5">
        {headerNode}
        <div
          data-container="story-detail-loading-state"
          aria-busy="true"
          className="space-y-4 animate-pulse"
        >
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="h-24 rounded-xl bg-slate-200/70" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 h-80 rounded-xl bg-slate-200/70" />
            <div className="lg:col-span-7 h-80 rounded-xl bg-slate-200/60" />
          </div>
          <div className="h-48 rounded-xl bg-slate-200/60" />
        </div>
      </div>
    );
  }

  if (storyQuery.isError || !currentStory) {
    return (
      <div data-container="story-detail-view" className="space-y-5">
        {headerNode}
        <div
          data-container="story-detail-error-state"
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-8 text-center space-y-3"
        >
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-red-100 text-red-600 mx-auto">
            <AlertCircle className="w-5 h-5" />
          </div>
          <p className="text-sm font-medium text-red-800">{mapStoryDetailError(storyQuery.error)}</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void storyQuery.refetch()}
            >
              Reintentar
            </Button>
            <Link to={`/projects/${encodedProjectKey}`}>
              <Button variant="primary" size="sm">
                Ir al Cockpit
              </Button>
            </Link>
            <Link to={`/projects/${encodedProjectKey}/kanban`}>
              <Button variant="outline" size="sm">
                Ir al Kanban
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const storyQuestions = questionsQuery.data || [];
  const logs = logsQuery.data || [];
  const artifactsCount = currentChange?.artifacts?.length || 0;
  const tasksCompleted =
    currentChange?.tasks_completed ??
    (currentChange?.tasks?.filter((t) => t.is_completed).length || 0);
  const tasksTotal = currentChange?.tasks_total ?? (currentChange?.tasks?.length || 0);

  const proposalCovered = linkedChanges.filter(
    (ch) => summarizeChangeOpenSpec(ch).proposal === 'done',
  ).length;
  const specsCovered = linkedChanges.filter((ch) => {
    const s = summarizeChangeOpenSpec(ch).specs;
    return s === 'done' || s === 'skipped';
  }).length;
  const depsTotal = currentStory.dependencies_total ?? currentStory.depends_on?.length ?? 0;
  const depsPending = currentStory.pending_dependencies_count ?? 0;
  const depsClosed = currentStory.dependencies_closed_count ?? 0;

  return (
    <ConstitutionReferenceProvider projectKey={effectiveProjectKey}>
      <div data-container="story-detail-view" className="space-y-5">
        {headerNode}

      {/* Unified 4 KPIs Strip */}
      <div
        data-container="story-detail-kpis"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Avance de tareas
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {currentStory.progress_pct}%
          </div>
          <div className="mt-1 text-xs font-mono text-slate-500 tabular-nums">
            {currentStory.tasks_completed}/{currentStory.tasks_total} completadas
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Changes vinculados
          </div>
          <div className="mt-1 text-2xl font-bold text-indigo-700 tabular-nums">
            {linkedChanges.length}
          </div>
          <div className="mt-1 text-xs font-mono text-slate-500 truncate" title={phaseBreakdown}>
            {phaseBreakdown}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Cobertura OpenSpec
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
            {linkedChanges.length > 0 ? `${specsCovered}/${linkedChanges.length}` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {proposalCovered} proposal · {specsCovered} specs
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Dependencias
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{depsTotal}</div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {depsPending} pend. · {depsClosed} cerr.
          </div>
        </div>
      </div>

      {/* Main Split (Stitch OD-14: node_11982215584617131856) */}
      <div
        data-container="story-detail-sheet"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        {/* Left Column: Metadata, Description, Acceptance Criteria, Dependencies */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-5 min-w-0">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">{resolveStoryPipelineStage(currentStory)}</Badge>
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                Prioridad: {currentStory.priority}
              </span>
              {currentStory.epic && (
                <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium border border-indigo-100">
                  {currentStory.epic.key}: <InlineReferenceText text={currentStory.epic.title} />
                </span>
              )}
              {currentStory.external_refs && currentStory.external_refs.length > 0 && (
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                  Ref: {currentStory.external_refs.join(', ')}
                </span>
              )}
            </div>

            <h1 className="text-xl font-bold text-slate-900 leading-snug">
              {currentStory.key} — <InlineReferenceText text={currentStory.title} />
            </h1>
          </div>

          <div className="space-y-4 border-t border-slate-100 pt-4">
            <div className="space-y-1.5">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Descripción
              </h2>
              {currentStory.description ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 text-sm text-slate-700">
                  <SafeMarkdownContent content={currentStory.description} />
                </div>
              ) : (
                <p className="text-xs italic text-slate-400">Sin descripción registrada.</p>
              )}
            </div>

            <div className="space-y-1.5">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Criterios de Aceptación
              </h2>
              {currentStory.acceptance_criteria ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 text-sm text-slate-700">
                  <SafeMarkdownContent content={currentStory.acceptance_criteria} />
                </div>
              ) : (
                <p className="text-xs italic text-slate-400">
                  Sin criterios de aceptación registrados.
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-indigo-600" />
                <span>Dependencias ({depsTotal})</span>
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {depsPending} pendientes · {depsClosed} cerradas
              </span>
            </div>
            {currentStory.depends_on && currentStory.depends_on.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {currentStory.depends_on.map((dep) => (
                  <Link
                    key={dep.id}
                    to={getStoryDetailPath(effectiveProjectKey, dep.key)}
                    className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-md border transition hover:ring-1 hover:ring-indigo-400 ${
                      dep.is_closed
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                    title={dep.title}
                  >
                    <span className="font-bold">{dep.key}</span>
                    <span>[{dep.status}]</span>
                    <span>{dep.is_closed ? 'Cerrada' : 'Pendiente'}</span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-xs italic text-slate-400">Sin dependencias registradas.</p>
            )}
          </div>
        </section>

        {/* Right Column: Linked Changes (1:N) */}
        <section
          data-container="story-linked-changes"
          className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4 min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 inline-flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-indigo-600" />
              <span>Changes vinculados ({linkedChanges.length})</span>
            </h2>
            <span className="text-xs font-mono px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 tabular-nums">
              Total historia: {currentStory.tasks_completed}/{currentStory.tasks_total} tareas (
              {currentStory.progress_pct}%)
            </span>
          </div>

          {linkedChanges.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/60 p-8 text-center text-xs text-slate-500">
              Esta historia aún no tiene changes vinculados.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {linkedChanges.map((ch) => {
                const isSelected = currentChange?.id === ch.id;
                const phaseMeta = getPhaseBadgeMeta(ch.phase);
                const summary = summarizeChangeOpenSpec(ch);
                const inspectPath = effectiveProjectKey
                  ? getChangeInspectPath(effectiveProjectKey, ch)
                  : '#';
                const repoPath =
                  effectiveProjectKey && ch.repository_name
                    ? `/projects/${encodedProjectKey}/repositories/${encodeURIComponent(
                        ch.repository_name,
                      )}`
                    : null;

                return (
                  <div
                    key={ch.id}
                    onClick={() => setSelectedChangeId(ch.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedChangeId(ch.id);
                      }
                    }}
                    className={`rounded-xl border p-3.5 text-xs transition cursor-pointer space-y-3 ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/40 ring-1 ring-indigo-500/20 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {ch.key && effectiveProjectKey ? (
                            <Link
                              to={inspectPath}
                              onClick={(e) => e.stopPropagation()}
                              className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 hover:bg-indigo-200 transition"
                            >
                              {ch.key}
                            </Link>
                          ) : ch.key ? (
                            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-800">
                              {ch.key}
                            </span>
                          ) : null}
                          <span
                            className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded border ${phaseMeta.badgeClass}`}
                          >
                            {phaseMeta.label}
                          </span>
                        </div>

                        {repoPath ? (
                          <Link
                            to={repoPath}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-slate-900 hover:text-indigo-700 truncate max-w-full"
                            title={ch.repository_name || ''}
                          >
                            <GitBranch className="w-3 h-3 text-slate-500 shrink-0" />
                            <span className="truncate">{ch.repository_name}</span>
                          </Link>
                        ) : (
                          <div className="font-mono text-[11px] font-semibold text-slate-900 truncate">
                            {ch.repository_name || '—'}
                          </div>
                        )}

                        <div
                          className="font-mono text-[11px] text-slate-600 truncate"
                          title={ch.change_slug || ch.name}
                        >
                          {ch.change_slug || ch.name}
                        </div>
                      </div>

                      {effectiveProjectKey && (
                        <Link
                          to={inspectPath}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 shrink-0"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Inspeccionar</span>
                        </Link>
                      )}
                    </div>

                    {/* 2x2 OpenSpec Artifact Grid */}
                    <div className="grid grid-cols-2 gap-1.5">
                      <span
                        className={`text-[10px] font-mono px-2 py-1 rounded border text-center ${getArtifactPillClass(
                          summary.proposal,
                        )}`}
                      >
                        {getArtifactPillText('Proposal', summary.proposal)}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-2 py-1 rounded border text-center ${getArtifactPillClass(
                          summary.design,
                        )}`}
                      >
                        {getArtifactPillText('Design', summary.design)}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-2 py-1 rounded border text-center ${getArtifactPillClass(
                          summary.specs,
                        )}`}
                      >
                        {getArtifactPillText('Specs', summary.specs)}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-2 py-1 rounded border text-center tabular-nums ${
                          summary.tasksDone
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        Tareas: {ch.tasks_completed}/{ch.tasks_total}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Full-width OpenSpec Artifact Graph + 4 Operational Tabs */}
      <div className="space-y-4">
        {currentChange && (
          <OpenSpecArtifactGraph
            artifactStatus={currentChange.artifact_status || {}}
            skipSpecs={currentChange.skip_specs}
            onSelectStage={handleSelectStageFromGraph}
          />
        )}

        <div className="flex flex-wrap border-b border-slate-200 text-xs font-semibold bg-white rounded-t-xl px-2 pt-1 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveTab('tasks')}
            className={`px-4 py-2.5 border-b-2 transition flex items-center space-x-1.5 ${
              activeTab === 'tasks'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>
              Tareas & OpenSpec ({tasksCompleted}/{tasksTotal})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('artifacts')}
            className={`px-4 py-2.5 border-b-2 transition flex items-center space-x-1.5 ${
              activeTab === 'artifacts'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Visor de Artefactos OpenSpec ({artifactsCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('questions')}
            className={`px-4 py-2.5 border-b-2 transition flex items-center space-x-1.5 ${
              activeTab === 'questions'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Preguntas</span>
            {currentStory.open_questions_count > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px]">
                {currentStory.open_questions_count}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`px-4 py-2.5 border-b-2 transition flex items-center space-x-1.5 ${
              activeTab === 'logs'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Bitácora ({logs.length})</span>
          </button>
        </div>

        {/* Tab 1: Tasks + Inline OpenSpec Text Preview */}
        {activeTab === 'tasks' &&
          (currentChange ? (
            <StoryTaskReadOnlyList
              tasks={currentChange.tasks || []}
              artifacts={currentChange.artifacts || []}
              change={currentChange}
              syncedAt={currentChange.synced_at}
              onOpenArtifactInTab={handleOpenArtifactFromTasks}
            />
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-400">
              Selecciona o vincula un Change para ver sus tareas OpenSpec.
            </div>
          ))}

        {/* Tab 2: Full OpenSpec Artifacts Viewer */}
        {activeTab === 'artifacts' &&
          (currentChange ? (
            <OpenSpecArtifactReadOnlyViewer
              artifacts={currentChange.artifacts || []}
              onApproveArtifact={handleApproveArtifact}
              onRequestChanges={handleRequestArtifactChanges}
              canReviewArtifacts={effectiveCanReviewArtifacts}
              isArchived={effectiveIsArchived}
              selectedPath={selectedArtifactPath}
              onSelectPathChange={setSelectedArtifactPath}
            />
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-400">
              No hay artefactos OpenSpec indexados porque esta historia aún no tiene changes
              vinculados.
            </div>
          ))}

        {/* Tab 3: Questions */}
        {activeTab === 'questions' && (
          <QuestionInboxList
            embedded
            questions={storyQuestions}
            projectKey={effectiveProjectKey}
            isArchived={effectiveIsArchived}
          />
        )}

        {/* Tab 4: Logs */}
        {activeTab === 'logs' && (
          <StoryActivityTimeline logs={logs} onAddComment={handleAddComment} />
        )}
      </div>
      </div>
    </ConstitutionReferenceProvider>
  );
};
