import React, { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Filter, Search, X } from 'lucide-react';
import {
  OpenQuestion,
  Project,
  QuestionPhase,
  QuestionStatusFilter,
  QuestionSummaryResponse,
  UserProfileResponse,
} from '../../types';
import { questionsService } from '../../services/questionsService';
import { useUserProfileQuery } from '../../hooks/useUserProfileQuery';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { QuestionInteractiveCard } from './QuestionInteractiveCard';
import {
  QUESTION_PHASES,
  QUESTION_STATUS_FILTER_OPTIONS,
  canAnswerQuestionForProject,
  computeSummaryFromQuestions,
} from './questionFormatters';

export interface QuestionInboxProjectOption {
  key: string;
  name: string;
}

export interface QuestionInboxListProps {
  questions: OpenQuestion[];
  embedded?: boolean;
  projectKey?: string;
  isArchived?: boolean;
  totalServerCount?: number;
  summary?: QuestionSummaryResponse;
  statusFilter?: QuestionStatusFilter;
  onStatusFilterChange?: (status: QuestionStatusFilter) => void;
  selectedProjectKey?: string;
  onProjectChange?: (projectKey: string) => void;
  projectOptions?: QuestionInboxProjectOption[];
  selectedRepositoryName?: string;
  onRepositoryChange?: (repositoryName: string) => void;
  repositoryOptions?: string[];
  phaseFilter?: 'ALL' | QuestionPhase;
  onPhaseChange?: (phase: 'ALL' | QuestionPhase) => void;
  onlyBlocking?: boolean;
  onOnlyBlockingChange?: (checked: boolean) => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  onClearFilters?: () => void;
  hasActiveFilters?: boolean;
  hasLocalFilters?: boolean;
  projectStatusByKey?: Map<string, Project>;
  profile?: UserProfileResponse;
  isProfileLoading?: boolean;
  isProfileError?: boolean;
  emptyState?: React.ReactNode;
}

export const QuestionInboxList: React.FC<QuestionInboxListProps> = ({
  questions,
  embedded,
  projectKey: embeddedProjectKey,
  isArchived: embeddedIsArchived,
  totalServerCount,
  summary: propSummary,
  statusFilter: propStatusFilter,
  onStatusFilterChange,
  selectedProjectKey = '',
  onProjectChange,
  projectOptions = [],
  selectedRepositoryName = '',
  onRepositoryChange,
  repositoryOptions = [],
  phaseFilter = 'ALL',
  onPhaseChange,
  onlyBlocking: propOnlyBlocking,
  onOnlyBlockingChange,
  searchValue = '',
  onSearchChange,
  onClearFilters,
  hasActiveFilters = false,
  hasLocalFilters = false,
  projectStatusByKey,
  profile: propProfile,
  isProfileLoading: propIsProfileLoading,
  isProfileError: propIsProfileError,
  emptyState,
}) => {
  const queryClient = useQueryClient();
  const isEmbedded = embedded ?? !onStatusFilterChange;

  const [localStatusFilter, setLocalStatusFilter] = useState<QuestionStatusFilter>('OPEN');
  const [localOnlyBlocking, setLocalOnlyBlocking] = useState(false);

  const shouldFetchProfile =
    propProfile === undefined && propIsProfileLoading === undefined && propIsProfileError === undefined;
  const fallbackProfileQuery = useUserProfileQuery();
  const profile = shouldFetchProfile ? fallbackProfileQuery.data : propProfile;
  const isProfileLoading = shouldFetchProfile
    ? fallbackProfileQuery.isLoading
    : Boolean(propIsProfileLoading);
  const isProfileError = shouldFetchProfile
    ? fallbackProfileQuery.isError
    : Boolean(propIsProfileError);

  const activeStatusFilter = propStatusFilter ?? localStatusFilter;
  const activeOnlyBlocking = propOnlyBlocking ?? localOnlyBlocking;

  const effectiveSummary = useMemo(
    () => propSummary ?? computeSummaryFromQuestions(questions),
    [propSummary, questions],
  );

  const visibleQuestions = useMemo(() => {
    if (!isEmbedded) {
      return questions;
    }
    return questions.filter((question) => {
      if (activeStatusFilter !== 'ALL' && question.status !== activeStatusFilter) {
        return false;
      }
      if (activeOnlyBlocking && !question.is_blocking) {
        return false;
      }
      return true;
    });
  }, [isEmbedded, questions, activeStatusFilter, activeOnlyBlocking]);

  const invalidateRelatedQueries = async () => {
    const keys: ReadonlyArray<readonly string[]> = [
      ['questions'],
      ['stories'],
      ['changes'],
      ['projects'],
      ['projects_summary'],
      ['project_dashboard'],
    ];
    await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  };

  const handleAnswer = async (
    questionId: string,
    selectedOptions: string[],
    answerText: string,
  ) => {
    await questionsService.answerQuestion(questionId, {
      selected_options: selectedOptions,
      answer_text: answerText,
    });
    await invalidateRelatedQueries();
  };

  const handleDismiss = async (questionId: string) => {
    await questionsService.dismissQuestion(questionId);
    await invalidateRelatedQueries();
  };

  const handleStatusClick = (nextStatus: QuestionStatusFilter) => {
    if (onStatusFilterChange) {
      onStatusFilterChange(nextStatus);
    } else {
      setLocalStatusFilter(nextStatus);
    }
  };

  const handleBlockingToggle = (checked: boolean) => {
    if (onOnlyBlockingChange) {
      onOnlyBlockingChange(checked);
    } else {
      setLocalOnlyBlocking(checked);
    }
  };

  const hasSelectedProjectOutsideOptions =
    Boolean(selectedProjectKey) &&
    !projectOptions.some((opt) => opt.key.toUpperCase() === selectedProjectKey.toUpperCase());

  const showLocalFilterNotice =
    !isEmbedded && hasLocalFilters && typeof totalServerCount === 'number';

  return (
    <div data-container="questions-inbox" className="space-y-5">
      <div
        data-container="questions-filter-bar"
        className="flex flex-col gap-3.5 p-4 bg-white rounded-xl border border-slate-200 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar por estado">
            <Filter className="w-4 h-4 text-slate-400 mr-0.5 shrink-0" />
            {QUESTION_STATUS_FILTER_OPTIONS.map((option) => {
              const isActive = activeStatusFilter === option.value;
              const count = effectiveSummary[option.value] ?? 0;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => handleStatusClick(option.value)}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-xs font-semibold transition-colors ${
                    isActive ? option.activeClass : option.inactiveClass
                  }`}
                >
                  {option.dotClass && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-white' : option.dotClass}`}
                    />
                  )}
                  <span>{option.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      isActive ? 'bg-white/20 text-white' : 'bg-slate-900/5 text-slate-700'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={activeOnlyBlocking}
              onChange={(e) => handleBlockingToggle(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Solo Bloqueantes</span>
          </label>
        </div>

        {!isEmbedded && (
          <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 pt-3 border-t border-slate-100">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
              <select
                aria-label="Filtrar por proyecto"
                value={selectedProjectKey}
                onChange={(e) => onProjectChange?.(e.target.value)}
                className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Todos los proyectos</option>
                {hasSelectedProjectOutsideOptions && (
                  <option value={selectedProjectKey}>{selectedProjectKey}</option>
                )}
                {projectOptions.map((project) => (
                  <option key={project.key} value={project.key}>
                    {project.key} · {project.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por repositorio"
                value={selectedRepositoryName}
                onChange={(e) => onRepositoryChange?.(e.target.value)}
                className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Todos los repositorios</option>
                {repositoryOptions.map((repoName) => (
                  <option key={repoName} value={repoName}>
                    {repoName}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por fase"
                value={phaseFilter}
                onChange={(e) => onPhaseChange?.(e.target.value as 'ALL' | QuestionPhase)}
                className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="ALL">Todas las fases</option>
                {QUESTION_PHASES.map((phase) => (
                  <option key={phase} value={phase}>
                    {phase}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 lg:w-[340px]">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  type="search"
                  aria-label="Buscar preguntas"
                  placeholder="Buscar pregunta, historia, change, archivo..."
                  value={searchValue}
                  onChange={(e) => onSearchChange?.(e.target.value)}
                  className="pl-8 text-xs"
                />
              </div>

              {onClearFilters && hasActiveFilters && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onClearFilters}
                  className="shrink-0 gap-1"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Limpiar filtros</span>
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {showLocalFilterNotice && (
        <div className="text-xs text-slate-600 px-1">
          Mostrando <span className="font-semibold text-slate-900">{visibleQuestions.length}</span> de{' '}
          <span className="font-semibold text-slate-900">{totalServerCount}</span> en este estado
          {' '}(filtrado local por fase/búsqueda).
        </div>
      )}

      <div data-container="questions-cards-list" className="space-y-4">
        {visibleQuestions.map((question) => {
          const cardProjectKey = question.project_key?.trim() || embeddedProjectKey || null;
          const projectFromMap =
            cardProjectKey && projectStatusByKey
              ? projectStatusByKey.get(cardProjectKey.toUpperCase())
              : undefined;
          const cardIsArchived =
            embeddedIsArchived !== undefined
              ? embeddedIsArchived
              : projectFromMap?.status === 'ARCHIVED';
          const cardCanAnswer =
            !isProfileLoading &&
            canAnswerQuestionForProject(profile, isProfileError, cardProjectKey);

          return (
            <QuestionInteractiveCard
              key={question.id}
              question={question}
              onAnswer={handleAnswer}
              onDismiss={handleDismiss}
              canAnswer={cardCanAnswer}
              isArchived={cardIsArchived}
              isProfileLoading={isProfileLoading}
            />
          );
        })}

        {visibleQuestions.length === 0 &&
          (emptyState !== undefined ? (
            emptyState
          ) : (
            <div className="py-12 text-center text-sm text-slate-400 bg-white rounded-xl border border-slate-200">
              No hay preguntas en esta vista.
            </div>
          ))}
      </div>
    </div>
  );
};
