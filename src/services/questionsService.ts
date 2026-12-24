import { request } from './apiClient';
import {
  OpenQuestion,
  QuestionAnswerPayload,
  QuestionsListParams,
  QuestionsSummaryParams,
  QuestionSummaryResponse,
} from '../types';

function normalizeCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : 0;
}

function appendScopeParams(search: URLSearchParams, params?: QuestionsSummaryParams): void {
  if (!params) return;
  const projectKey = params.project_key?.trim();
  if (projectKey) {
    search.set('project_key', projectKey);
  }
  const repositoryName = params.repository_name?.trim();
  if (repositoryName) {
    search.set('repository_name', repositoryName);
  }
  const storyRef = params.story_ref?.trim();
  if (storyRef) {
    search.set('story_ref', storyRef);
  }
  const changeRef = params.change_ref?.trim();
  if (changeRef) {
    search.set('change_ref', changeRef);
  }
  if (params.is_blocking === true) {
    search.set('is_blocking', 'true');
  }
  const phase = params.phase?.trim().toUpperCase();
  if (phase && phase !== 'ALL') {
    search.set('phase', phase);
  }
  const q = params.q?.trim();
  if (q) {
    search.set('q', q);
  }
}

export function buildQuestionsQueryString(params?: QuestionsListParams): string {
  if (!params) return '';
  const search = new URLSearchParams();
  if (params.status && params.status !== 'ALL') {
    search.set('status', params.status);
  }
  appendScopeParams(search, params);
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function buildQuestionsSummaryQueryString(params?: QuestionsSummaryParams): string {
  if (!params) return '';
  const search = new URLSearchParams();
  appendScopeParams(search, params);
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function normalizeQuestionsSummary(raw: unknown): QuestionSummaryResponse {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ALL: 0, OPEN: 0, ANSWERED: 0, APPLIED: 0, DISMISSED: 0 };
  }
  const record = raw as Partial<Record<keyof QuestionSummaryResponse, unknown>>;
  return {
    ALL: normalizeCount(record.ALL),
    OPEN: normalizeCount(record.OPEN),
    ANSWERED: normalizeCount(record.ANSWERED),
    APPLIED: normalizeCount(record.APPLIED),
    DISMISSED: normalizeCount(record.DISMISSED),
  };
}

export const questionsService = {
  getQuestions: async (params?: QuestionsListParams): Promise<OpenQuestion[]> => {
    return request<OpenQuestion[]>(`questions${buildQuestionsQueryString(params)}`);
  },

  getQuestionsSummary: async (
    params?: QuestionsSummaryParams,
  ): Promise<QuestionSummaryResponse> => {
    const raw = await request<unknown>(`questions/summary${buildQuestionsSummaryQueryString(params)}`);
    return normalizeQuestionsSummary(raw);
  },

  answerQuestion: async (
    questionId: string,
    payload: QuestionAnswerPayload,
  ): Promise<OpenQuestion> => {
    return request<OpenQuestion>(`questions/${encodeURIComponent(questionId)}/answer`, {
      method: 'PATCH',
      body: JSON.stringify({
        ...payload,
        answer_source: payload.answer_source ?? 'HUMAN_WEB',
      }),
    });
  },

  dismissQuestion: async (questionId: string): Promise<OpenQuestion> => {
    return request<OpenQuestion>(`questions/${encodeURIComponent(questionId)}/dismiss`, {
      method: 'PATCH',
    });
  },
};
