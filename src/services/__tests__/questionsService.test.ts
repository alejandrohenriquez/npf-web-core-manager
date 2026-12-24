import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authStorage } from '../authStorage';
import { normalizeQuestionsSummary, questionsService } from '../questionsService';
import { AuthTokenResponse, OpenQuestion, QuestionsSummaryParams } from '../../types';

function makeTokens(): AuthTokenResponse {
  return {
    access_token: 'access-questions',
    refresh_token: 'refresh-questions',
    token_type: 'bearer',
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    refresh_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    user: {
      id: 'user-1',
      username: 'atorres',
      email: 'atorres@example.com',
      full_name: 'Andrea Torres',
      primary_role: 'ARCHITECT',
      timezone: 'America/Santiago',
      is_active: true,
      is_system_admin: false,
    },
  };
}

function makeQuestion(overrides?: Partial<OpenQuestion>): OpenQuestion {
  return {
    id: 'q/123',
    project_key: 'NPF',
    story_key: 'NPF-31',
    change_key: 'NPF-31.1',
    repository_name: 'npf-web-core-manager',
    phase: 'DESIGN',
    question_type: 'SINGLE_SELECT',
    question_text: '¿Cómo filtrar fase?',
    is_blocking: true,
    options: [{ id: 'opt_a', label: 'Cliente', is_recommended: true }],
    status: 'OPEN',
    asked_by: 'ANTIGRAVITY',
    created_at: '2026-12-24T00:00:00Z',
    applied_files: [],
    ...overrides,
  };
}

describe('questionsService', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    authStorage.saveTokenResponse(makeTokens(), true);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('serializes supported filters and omits empty, ALL, and false is_blocking', async () => {
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify([makeQuestion()]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await questionsService.getQuestions({
      status: 'ALL',
      project_key: '  ',
      repository_name: '',
      is_blocking: false,
      phase: 'ALL',
      q: '   ',
    });
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/questions$/);

    await questionsService.getQuestions({
      status: 'OPEN',
      project_key: ' NPF ',
      repository_name: 'npf-web-core-manager',
      story_ref: 'NPF-31',
      change_ref: 'NPF-31.1',
      is_blocking: true,
      phase: ' design ' as unknown as 'DESIGN',
      q: '  specs/ui/spec.md  ',
    });

    const calledUrl = new URL(String(fetchMock.mock.calls[1][0]));
    expect(calledUrl.pathname).toMatch(/\/questions$/);
    expect(calledUrl.searchParams.get('status')).toBe('OPEN');
    expect(calledUrl.searchParams.get('project_key')).toBe('NPF');
    expect(calledUrl.searchParams.get('repository_name')).toBe('npf-web-core-manager');
    expect(calledUrl.searchParams.get('story_ref')).toBe('NPF-31');
    expect(calledUrl.searchParams.get('change_ref')).toBe('NPF-31.1');
    expect(calledUrl.searchParams.get('is_blocking')).toBe('true');
    expect(calledUrl.searchParams.get('phase')).toBe('DESIGN');
    expect(calledUrl.searchParams.get('q')).toBe('specs/ui/spec.md');
  });

  it('calls /questions/summary without status, serializes phase/q omitting ALL/blanks, and normalizes defensive numeric counts', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ALL: 7, OPEN: 3, ANSWERED: 1, APPLIED: 2, DISMISSED: 'bad' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ALL: 0, OPEN: 0, ANSWERED: 0, APPLIED: 0, DISMISSED: 0 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    globalThis.fetch = fetchMock as typeof fetch;

    const paramsWithRuntimeStatus = {
      status: 'OPEN',
      project_key: 'NPF',
      is_blocking: true,
      phase: ' specs ',
      q: '  100%_raw\\path  ',
    } as unknown as QuestionsSummaryParams;

    const summary = await questionsService.getQuestionsSummary(paramsWithRuntimeStatus);
    const calledUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(calledUrl.pathname).toMatch(/\/questions\/summary$/);
    expect(calledUrl.searchParams.has('status')).toBe(false);
    expect(calledUrl.searchParams.get('project_key')).toBe('NPF');
    expect(calledUrl.searchParams.get('is_blocking')).toBe('true');
    expect(calledUrl.searchParams.get('phase')).toBe('SPECS');
    expect(calledUrl.searchParams.get('q')).toBe('100%_raw\\path');
    expect(summary).toEqual({ ALL: 7, OPEN: 3, ANSWERED: 1, APPLIED: 2, DISMISSED: 0 });

    const fallback = await questionsService.getQuestionsSummary();
    expect(fallback).toEqual({ ALL: 0, OPEN: 0, ANSWERED: 0, APPLIED: 0, DISMISSED: 0 });

    await questionsService.getQuestionsSummary({ phase: 'ALL', q: '   ' });
    const omittedUrl = new URL(String(fetchMock.mock.calls[2][0]));
    expect(omittedUrl.searchParams.has('phase')).toBe(false);
    expect(omittedUrl.searchParams.has('q')).toBe(false);

    expect(normalizeQuestionsSummary({ ALL: -2, OPEN: 1.9, APPLIED: NaN })).toEqual({
      ALL: 0,
      OPEN: 1,
      ANSWERED: 0,
      APPLIED: 0,
      DISMISSED: 0,
    });
  });

  it('URL-encodes questionId in answerQuestion and dismissQuestion', async () => {
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify(makeQuestion({ status: 'ANSWERED' })), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await questionsService.answerQuestion('q/123?a=b', {
      selected_options: ['opt_a'],
      answer_text: 'Nota',
    });
    expect(String(fetchMock.mock.calls[0][0])).toContain('questions/q%2F123%3Fa%3Db/answer');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PATCH');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      selected_options: ['opt_a'],
      answer_text: 'Nota',
      answer_source: 'HUMAN_WEB',
    });

    await questionsService.answerQuestion('q/123?a=b', {
      selected_options: ['opt_a'],
      answer_source: 'SERVICE_TOKEN',
    });
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      selected_options: ['opt_a'],
      answer_source: 'SERVICE_TOKEN',
    });

    await questionsService.dismissQuestion('q/123?a=b');
    expect(String(fetchMock.mock.calls[2][0])).toContain('questions/q%2F123%3Fa%3Db/dismiss');
    expect(fetchMock.mock.calls[2][1]?.method).toBe('PATCH');
  });
});
