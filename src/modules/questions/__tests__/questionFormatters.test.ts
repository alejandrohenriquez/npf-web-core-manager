import { describe, expect, it } from 'vitest';
import { ApiError } from '../../../services/apiClient';
import { OpenQuestion, UserProfileResponse } from '../../../types';
import {
  canAnswerQuestionForProject,
  computeSummaryFromQuestions,
  filterQuestionsLocally,
  mapQuestionActionError,
  mapQuestionsLoadError,
  parseQuestionStatusFilter,
  resolveSelectedOptionLabels,
} from '../questionFormatters';

function makeProfile(overrides?: Partial<UserProfileResponse>): UserProfileResponse {
  return {
    id: 'user-1',
    username: 'atorres',
    email: 'atorres@example.com',
    full_name: 'Andrea Torres',
    primary_role: 'ARCHITECT',
    timezone: 'UTC',
    is_active: true,
    is_system_admin: false,
    notify_blocking_questions: true,
    confirm_on_design_approval: true,
    project_memberships: [
      {
        project_id: 'p1',
        project_key: 'NPF',
        project_name: 'NP Factory',
        project_status: 'ACTIVE',
        role: 'ARCHITECT',
      },
      {
        project_id: 'p2',
        project_key: 'DEV',
        project_name: 'Dev Project',
        project_status: 'ACTIVE',
        role: 'DEVELOPER',
      },
      {
        project_id: 'p3',
        project_key: 'VIEW',
        project_name: 'Viewer Project',
        project_status: 'ACTIVE',
        role: 'VIEWER',
      },
    ],
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  };
}

function makeQuestion(overrides?: Partial<OpenQuestion>): OpenQuestion {
  return {
    id: 'q-1',
    project_key: 'NPF',
    story_key: 'NPF-31',
    change_key: 'NPF-31.1',
    repository_name: 'npf-web-core-manager',
    phase: 'DESIGN',
    question_type: 'SINGLE_SELECT',
    question_text: '¿Separar vistas?',
    context: 'Impacto en routing SPA.',
    is_blocking: true,
    options: [
      { id: 'opt_a', label: 'Extraer vista' },
      { id: 'opt_b', text: 'Mantener en App.tsx' },
    ],
    status: 'OPEN',
    asked_by: 'ANTIGRAVITY',
    created_at: '2026-12-24T00:00:00Z',
    applied_files: [],
    ...overrides,
  };
}

describe('questionFormatters', () => {
  it('parses status filter defaulting invalid or missing values to OPEN', () => {
    expect(parseQuestionStatusFilter(null)).toBe('OPEN');
    expect(parseQuestionStatusFilter('invalid')).toBe('OPEN');
    expect(parseQuestionStatusFilter('applied')).toBe('APPLIED');
    expect(parseQuestionStatusFilter('DISMISSED')).toBe('DISMISSED');
    expect(parseQuestionStatusFilter('all')).toBe('ALL');
  });

  it('computes summary counts accurately from embedded questions list', () => {
    const summary = computeSummaryFromQuestions([
      makeQuestion({ id: '1', status: 'OPEN' }),
      makeQuestion({ id: '2', status: 'OPEN' }),
      makeQuestion({ id: '3', status: 'ANSWERED' }),
      makeQuestion({ id: '4', status: 'APPLIED' }),
      makeQuestion({ id: '5', status: 'DISMISSED' }),
    ]);
    expect(summary).toEqual({ ALL: 5, OPEN: 2, ANSWERED: 1, APPLIED: 1, DISMISSED: 1 });
  });

  it('filters locally by phase and case-insensitive q across text, keys, note and applied_files', () => {
    const questions = [
      makeQuestion({ id: '1', phase: 'DESIGN', question_text: 'Diseño bandeja' }),
      makeQuestion({
        id: '2',
        phase: 'SPECS',
        question_text: 'Contrato API',
        applied_note: 'Sincronizado en spec',
        applied_files: ['openspec/changes/demo/specs/ui/spec.md'],
      }),
      makeQuestion({ id: '3', phase: 'TASKS', question_text: 'Orden de pruebas' }),
    ];

    expect(filterQuestionsLocally(questions, { phase: 'DESIGN' }).map((q) => q.id)).toEqual(['1']);
    expect(filterQuestionsLocally(questions, { q: 'TASKS' })).toEqual([]);
    expect(filterQuestionsLocally(questions, { phase: 'TASKS' }).map((q) => q.id)).toEqual(['3']);
    expect(filterQuestionsLocally(questions, { q: 'specs/ui/spec.md' }).map((q) => q.id)).toEqual([
      '2',
    ]);
    expect(filterQuestionsLocally(questions, { q: 'sincronizado' }).map((q) => q.id)).toEqual(['2']);
    expect(
      filterQuestionsLocally(questions, { phase: 'ALL', q: '   ' }).map((q) => q.id),
    ).toEqual(['1', '2', '3']);
  });

  it('resolves selected_options labels safely without [object Object]', () => {
    const question = makeQuestion({
      selected_options: ['opt_a', 'opt_b', 'unknown_id', { label: 'Etiqueta directa' }, { id: 'opt_a' }, {}],
    });
    expect(resolveSelectedOptionLabels(question)).toEqual([
      'Extraer vista',
      'Mantener en App.tsx',
      'unknown_id',
      'Etiqueta directa',
      'Extraer vista',
    ]);
  });

  it('enforces fail-closed ARCHITECT+ RBAC including null projectKey', () => {
    const profile = makeProfile();
    const admin = makeProfile({ is_system_admin: true, project_memberships: [] });
    const owner = makeProfile({
      project_memberships: [
        {
          project_id: 'p1',
          project_key: 'NPF',
          project_name: 'NP Factory',
          project_status: 'ACTIVE',
          role: 'OWNER',
        },
      ],
    });

    expect(canAnswerQuestionForProject(undefined, false, 'NPF')).toBe(false);
    expect(canAnswerQuestionForProject(admin, true, 'NPF')).toBe(false);
    expect(canAnswerQuestionForProject(profile, false, 'npf')).toBe(true);
    expect(canAnswerQuestionForProject(owner, false, 'NPF')).toBe(true);
    expect(canAnswerQuestionForProject(profile, false, 'DEV')).toBe(false);
    expect(canAnswerQuestionForProject(profile, false, 'VIEW')).toBe(false);
    expect(canAnswerQuestionForProject(profile, false, 'OTHER')).toBe(false);
    expect(canAnswerQuestionForProject(profile, false, null)).toBe(false);
    expect(canAnswerQuestionForProject(admin, false, null)).toBe(true);
  });

  it('maps load and action errors to sanitized Spanish messages without hardcoded IPs', () => {
    const loadCases = [
      mapQuestionsLoadError(new ApiError(403, 'FORBIDDEN', 'raw trace 192.168.31.30')),
      mapQuestionsLoadError(new ApiError(404, 'NOT_FOUND', 'missing')),
      mapQuestionsLoadError(new ApiError(500, 'INTERNAL', 'SQL traceback')),
      mapQuestionsLoadError(new TypeError('Failed to fetch 192.168.31.30:8010')),
    ];
    for (const msg of loadCases) {
      expect(msg).not.toContain('192.168.31.30');
      expect(msg).not.toContain('traceback');
    }

    expect(
      mapQuestionActionError(
        new ApiError(409, 'PROJECT_ARCHIVED_READ_ONLY', 'archived'),
        'answer',
      ),
    ).toMatch(/archivado/i);
    expect(
      mapQuestionActionError(
        new ApiError(403, 'FORBIDDEN', 'denied'),
        'dismiss',
      ),
    ).toMatch(/ARCHITECT/i);
    expect(
      mapQuestionActionError(
        new ApiError(404, 'QUESTION_NOT_FOUND', 'gone'),
        'answer',
      ),
    ).toMatch(/ya no existe/i);
  });
});
