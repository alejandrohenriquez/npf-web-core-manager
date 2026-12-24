import React, { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Sheet } from '../../components/ui/sheet';
import { Change, Story } from '../../types';
import { StoryTaskReadOnlyList } from './StoryTaskReadOnlyList';
import { StoryActivityTimeline } from './StoryActivityTimeline';
import { OpenSpecArtifactGraph, OpenSpecStageKey } from '../openspec/OpenSpecArtifactGraph';
import { OpenSpecArtifactReadOnlyViewer } from '../openspec/OpenSpecArtifactReadOnlyViewer';
import { QuestionInboxList } from '../questions/QuestionInboxList';
import { storiesService } from '../../services/storiesService';
import { changesService } from '../../services/changesService';
import { projectsService } from '../../services/projectsService';
import { questionsService } from '../../services/questionsService';
import { useUserProfileQuery } from '../../hooks/useUserProfileQuery';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge } from '../../components/ui/badge';
import { resolveStoryPipelineStage } from '../board/boardFormatters';
import {
  canReviewArtifactsForProject,
  getChangeInspectPath,
  getPhaseBadgeMeta,
} from '../changes/changeFormatters';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  CheckSquare,
  HelpCircle,
  History,
  Layers,
  Link2,
} from 'lucide-react';

interface StoryDetailSheetProps {
  open: boolean;
  onClose: () => void;
  story: Story | null;
  projectKey?: string;
  canReviewArtifacts?: boolean;
  isArchived?: boolean;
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
  const proposal = st.proposal || (ch.artifacts?.some((a) => a.rel_path.includes('proposal.md')) ? 'done' : 'pending');
  const design = st.design || (ch.artifacts?.some((a) => a.rel_path.includes('design.md')) ? 'done' : 'pending');
  const specs = ch.skip_specs
    ? 'skipped'
    : st.specs || (ch.artifacts?.some((a) => a.rel_path.startsWith('specs/') || a.rel_path.includes('spec.md')) ? 'done' : 'pending');
  const tasksDone = ch.tasks_total > 0 && ch.tasks_completed >= ch.tasks_total;
  return { proposal, design, specs, tasksDone };
}

export const StoryDetailSheet: React.FC<StoryDetailSheetProps> = ({
  open,
  onClose,
  story,
  projectKey: propProjectKey,
  canReviewArtifacts: propCanReviewArtifacts,
  isArchived: propIsArchived,
}) => {
  const queryClient = useQueryClient();
  const routeParams = useParams<{ projectKey?: string }>();
  const [selectedChangeId, setSelectedChangeId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'tasks' | 'questions' | 'artifacts' | 'logs'>('tasks');
  const [selectedArtifactPath, setSelectedArtifactPath] = useState<string>('');
  const [showStoryCriteria, setShowStoryCriteria] = useState<boolean>(false);

  useEffect(() => {
    if (story?.changes && story.changes.length > 0) {
      setSelectedChangeId(story.changes[0].id);
    } else {
      setSelectedChangeId('');
    }
    setSelectedArtifactPath('');
  }, [story?.id]);

  const { data: freshStory } = useQuery({
    queryKey: ['story', story?.key],
    queryFn: () => (story ? storiesService.getStory(story.key) : null),
    enabled: !!story && open,
    refetchInterval: 4000,
  });

  const currentStory = freshStory || story;

  const effectiveProjectKey =
    propProjectKey ||
    routeParams.projectKey ||
    (currentStory?.key ? currentStory.key.split('-')[0] : '');

  const profileQuery = useUserProfileQuery();
  const projectQuery = useQuery({
    queryKey: ['project', effectiveProjectKey],
    queryFn: () => projectsService.getProject(effectiveProjectKey),
    enabled: open && propIsArchived === undefined && Boolean(effectiveProjectKey),
  });

  const effectiveIsArchived =
    propIsArchived !== undefined ? propIsArchived : projectQuery.data?.status === 'ARCHIVED';
  const effectiveCanReviewArtifacts =
    propCanReviewArtifacts !== undefined
      ? propCanReviewArtifacts
      : !profileQuery.isLoading &&
        canReviewArtifactsForProject(profileQuery.data, profileQuery.isError, effectiveProjectKey);

  const baseChange =
    currentStory?.changes?.find((c) => c.id === selectedChangeId) ||
    currentStory?.changes?.[0];

  const { data: detailedChange } = useQuery({
    queryKey: ['change_detail', baseChange?.id],
    queryFn: () => (baseChange ? changesService.getChange(baseChange.key || baseChange.id) : null),
    enabled: !!baseChange && open,
    refetchInterval: 4000,
  });

  const currentChange = detailedChange || baseChange;

  const { data: storyQuestions = [] } = useQuery({
    queryKey: ['questions', 'story', currentStory?.key],
    queryFn: () => (currentStory ? questionsService.getQuestions({ story_ref: currentStory.key }) : []),
    enabled: !!currentStory && open,
    refetchInterval: 5000,
  });

  const { data: logs = [] } = useQuery({
    queryKey: ['story_logs', story?.key],
    queryFn: () => (story ? storiesService.getStoryLogs(story.key) : []),
    enabled: !!story && open,
    refetchInterval: 4000,
  });

  if (!currentStory) return null;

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
    await storiesService.addStoryLog(currentStory.key, { content });
    queryClient.invalidateQueries({ queryKey: ['story_logs', currentStory.key] });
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

  const linkedChanges = currentStory.changes || [];
  const artifactsCount = currentChange?.artifacts?.length || 0;
  const tasksCompleted =
    currentChange?.tasks_completed ?? (currentChange?.tasks?.filter((t) => t.is_completed).length || 0);
  const tasksTotal = currentChange?.tasks_total ?? (currentChange?.tasks?.length || 0);

  const proposalCovered = linkedChanges.filter((ch) => summarizeChangeOpenSpec(ch).proposal === 'done').length;
  const specsCovered = linkedChanges.filter((ch) => {
    const s = summarizeChangeOpenSpec(ch).specs;
    return s === 'done' || s === 'skipped';
  }).length;
  const depsTotal = currentStory.dependencies_total ?? currentStory.depends_on?.length ?? 0;
  const depsPending = currentStory.pending_dependencies_count ?? 0;
  const depsClosed = currentStory.dependencies_closed_count ?? 0;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      containerName="story-detail-sheet"
      title={`${currentStory.key} — ${currentStory.title}`}
    >
      <div className="space-y-5">
        {/* Story Metadata Header */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">{resolveStoryPipelineStage(currentStory)}</Badge>
              <span className="text-xs font-semibold text-slate-600">
                Prioridad: {currentStory.priority}
              </span>
              {currentStory.epic && (
                <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium border border-indigo-100">
                  {currentStory.epic.key}: {currentStory.epic.title}
                </span>
              )}
              {currentStory.external_refs && currentStory.external_refs.length > 0 && (
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                  Ref: {currentStory.external_refs.join(', ')}
                </span>
              )}
            </div>

            {(currentStory.description || currentStory.acceptance_criteria) && (
              <button
                type="button"
                onClick={() => setShowStoryCriteria(!showStoryCriteria)}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-800 flex items-center space-x-1"
              >
                <span>
                  {showStoryCriteria ? 'Ocultar ficha funcional' : 'Ver descripción y criterios'}
                </span>
                {showStoryCriteria ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>

          {showStoryCriteria && (
            <div className="pt-2 border-t border-slate-200 space-y-3 text-xs text-slate-700">
              {currentStory.description && (
                <div>
                  <div className="font-bold text-slate-800 uppercase text-[10px] tracking-wider mb-1">
                    Descripción Funcional
                  </div>
                  <div className="prose prose-slate prose-xs max-w-none bg-white p-3 rounded-lg border border-slate-200">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {currentStory.description}
                    </ReactMarkdown>
                  </div>
                </div>
              )}
              {currentStory.acceptance_criteria && (
                <div>
                  <div className="font-bold text-slate-800 uppercase text-[10px] tracking-wider mb-1">
                    Criterios de Aceptación
                  </div>
                  <div className="prose prose-slate prose-xs max-w-none bg-white p-3 rounded-lg border border-slate-200">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {currentStory.acceptance_criteria}
                    </ReactMarkdown>
                  </div>
                </div>
              )}
            </div>
          )}

          {currentStory.depends_on && currentStory.depends_on.length > 0 && (
            <div className="pt-2 border-t border-slate-200 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
                <span className="flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Dependencias ({depsTotal})</span>
                </span>
                <span className="font-mono text-[10px] text-slate-500">
                  {depsPending} pendientes · {depsClosed} cerradas
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {currentStory.depends_on.map((dep) => (
                  <span
                    key={dep.id}
                    className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2 py-0.5 rounded border ${
                      dep.is_closed
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                    title={dep.title}
                  >
                    <span className="font-bold">{dep.key}</span>
                    <span>[{dep.status}]</span>
                    <span>{dep.is_closed ? 'Cerrada' : 'Pendiente'}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 4 Real Story KPIs */}
        <div
          data-container="story-detail-kpis"
          className="grid grid-cols-2 lg:grid-cols-4 gap-2.5"
        >
          <div className="rounded-lg border border-slate-200 bg-white p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Avance de tareas
            </div>
            <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
              {currentStory.progress_pct}%
            </div>
            <div className="text-[11px] font-mono text-slate-500 tabular-nums">
              {currentStory.tasks_completed}/{currentStory.tasks_total} completadas
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Changes vinculados
            </div>
            <div className="mt-1 text-lg font-bold text-indigo-700 tabular-nums">
              {linkedChanges.length}
            </div>
            <div className="text-[11px] text-slate-500">repositorios en alcance</div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Cobertura OpenSpec
            </div>
            <div className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
              {linkedChanges.length > 0 ? `${specsCovered}/${linkedChanges.length}` : '—'}
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              {proposalCovered} proposal · {specsCovered} specs
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Dependencias
            </div>
            <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
              {depsTotal}
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              {depsPending} pend. · {depsClosed} cerr.
            </div>
          </div>
        </div>

        {/* Linked Changes Cards (1:N Changes per Story) */}
        {linkedChanges.length > 0 && (
          <div data-container="story-linked-changes" className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-indigo-600" />
                <span>Changes vinculados ({linkedChanges.length})</span>
              </span>
              <span className="text-[11px] text-slate-500 font-mono">
                Total historia: {currentStory.tasks_completed}/{currentStory.tasks_total} tareas (
                {currentStory.progress_pct}%)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto p-0.5">
              {linkedChanges.map((ch) => {
                const isSelected = currentChange?.id === ch.id;
                const phaseMeta = getPhaseBadgeMeta(ch.phase);
                const summary = summarizeChangeOpenSpec(ch);
                const inspectPath = effectiveProjectKey
                  ? getChangeInspectPath(effectiveProjectKey, ch)
                  : '#';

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
                    className={`rounded-xl border p-3 text-xs transition cursor-pointer space-y-2 ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-500/20 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {ch.key && (
                            <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800">
                              {ch.key}
                            </span>
                          )}
                          <span
                            className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded border ${phaseMeta.badgeClass}`}
                          >
                            {phaseMeta.label}
                          </span>
                        </div>
                        <div
                          className="font-mono text-[11px] font-semibold text-slate-900 truncate"
                          title={ch.repository_name || ''}
                        >
                          {ch.repository_name || '—'}
                        </div>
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
                          className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 shrink-0"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Inspeccionar</span>
                        </Link>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${getArtifactPillClass(summary.proposal)}`}
                      >
                        {getArtifactPillText('Proposal', summary.proposal)}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${getArtifactPillClass(summary.design)}`}
                      >
                        {getArtifactPillText('Design', summary.design)}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${getArtifactPillClass(summary.specs)}`}
                      >
                        {getArtifactPillText('Specs', summary.specs)}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded border tabular-nums ${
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
          </div>
        )}

        {/* Interactive OpenSpec Artifact Graph */}
        {currentChange && (
          <OpenSpecArtifactGraph
            artifactStatus={currentChange.artifact_status || {}}
            skipSpecs={currentChange.skip_specs}
            onSelectStage={handleSelectStageFromGraph}
          />
        )}

        {/* 4 Tabs Header */}
        <div className="flex flex-wrap border-b border-slate-200 text-xs font-semibold">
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
              <span className="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 text-[10px]">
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
        {activeTab === 'tasks' && currentChange && (
          <StoryTaskReadOnlyList
            tasks={currentChange.tasks || []}
            artifacts={currentChange.artifacts || []}
            change={currentChange}
            syncedAt={currentChange.synced_at}
            onOpenArtifactInTab={handleOpenArtifactFromTasks}
          />
        )}

        {/* Tab 2: Full OpenSpec Artifacts Viewer */}
        {activeTab === 'artifacts' && currentChange && (
          <OpenSpecArtifactReadOnlyViewer
            artifacts={currentChange.artifacts || []}
            onApproveArtifact={handleApproveArtifact}
            onRequestChanges={handleRequestArtifactChanges}
            canReviewArtifacts={effectiveCanReviewArtifacts}
            isArchived={effectiveIsArchived}
            selectedPath={selectedArtifactPath}
            onSelectPathChange={setSelectedArtifactPath}
          />
        )}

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
    </Sheet>
  );
};
