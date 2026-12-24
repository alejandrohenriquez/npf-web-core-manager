import { useQuery } from '@tanstack/react-query';
import { questionsService } from '../services/questionsService';
import { useRealtimeRefetchInterval } from '../modules/realtime/RealtimeEventsContext';
import { QuestionsListParams, QuestionsSummaryParams } from '../types';

function normalizeSummaryParams(params?: QuestionsSummaryParams): QuestionsSummaryParams {
  if (!params) return {};
  const normalized: QuestionsSummaryParams = {};
  const projectKey = params.project_key?.trim();
  if (projectKey) normalized.project_key = projectKey;
  const repositoryName = params.repository_name?.trim();
  if (repositoryName) normalized.repository_name = repositoryName;
  const storyRef = params.story_ref?.trim();
  if (storyRef) normalized.story_ref = storyRef;
  const changeRef = params.change_ref?.trim();
  if (changeRef) normalized.change_ref = changeRef;
  if (params.is_blocking === true) normalized.is_blocking = true;
  const phase = params.phase?.trim().toUpperCase();
  if (phase && phase !== 'ALL') {
    normalized.phase = phase as QuestionsSummaryParams['phase'];
  }
  const q = params.q?.trim();
  if (q) normalized.q = q;
  return normalized;
}

function normalizeListParams(params?: QuestionsListParams): QuestionsListParams {
  if (!params) return {};
  const normalized: QuestionsListParams = {
    ...normalizeSummaryParams(params),
  };
  if (params.status && params.status !== 'ALL') {
    normalized.status = params.status;
  }
  return normalized;
}

export function useQuestionsInboxQuery(params?: QuestionsListParams) {
  const refetchInterval = useRealtimeRefetchInterval(4000);
  const normalizedParams = normalizeListParams(params);
  return useQuery({
    queryKey: ['questions', 'list', normalizedParams],
    queryFn: () => questionsService.getQuestions(normalizedParams),
    refetchInterval,
  });
}

export function useQuestionsSummaryQuery(params?: QuestionsSummaryParams) {
  const refetchInterval = useRealtimeRefetchInterval(4000);
  const normalizedParams = normalizeSummaryParams(params);
  return useQuery({
    queryKey: ['questions', 'summary', normalizedParams],
    queryFn: () => questionsService.getQuestionsSummary(normalizedParams),
    refetchInterval,
  });
}
