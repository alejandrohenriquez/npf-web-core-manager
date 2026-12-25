import { describe, expect, it } from 'vitest';
import { ApiError } from '../../../services/apiClient';
import { OpenQuestion, UserProfileResponse } from '../../../types';
import {
  canAnswerQuestionForProject,
  computeSummaryFromQuestions,
  getQuestionAnswerSourceMeta,
  getQuestionStoryPath,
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
      mapQuestionsLoadError(new ApiError(422, 'VALIDATION_ERROR', 'invalid phase raw trace')),
      mapQuestionsLoadError(new ApiError(500, 'INTERNAL', 'SQL traceback')),
      mapQuestionsLoadError(new TypeError('Failed to fetch 192.168.31.30:8010')),
    ];
    for (const msg of loadCases) {
      expect(msg).not.toContain('192.168.31.30');
      expect(msg).not.toContain('traceback');
      expect(msg).not.toContain('raw trace');
    }
    expect(loadCases[2]).toBe(
      'Los filtros seleccionados no son válidos. Ajusta los criterios e intenta nuevamente.',
    );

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

  it('builds dedicated story detail route path from questions', () => {
    expect(getQuestionStoryPath('NPF', 'NPF-31')).toBe('/projects/NPF/stories/NPF-31');
  });

  it('maps answer_source badge metadata for ANSWERED/APPLIED/DISMISSED and hides on OPEN/null/unknown', () => {
    expect(getQuestionAnswerSourceMeta('HUMAN_WEB', 'ANSWERED')?.label).toBe(
      'Origen: Web (HUMAN_WEB)',
    );
    expect(getQuestionAnswerSourceMeta('AUTO_RECOMMENDED', 'APPLIED')?.label).toBe(
      'Origen: Recomendación auto (AUTO_RECOMMENDED)',
    );
    expect(getQuestionAnswerSourceMeta('SERVICE_TOKEN', 'ANSWERED')?.label).toBe(
      'Origen: Servicio (SERVICE_TOKEN)',
    );
    expect(getQuestionAnswerSourceMeta('HUMAN_WEB', 'ANSWERED')?.badgeClass).toContain('emerald');
    expect(getQuestionAnswerSourceMeta('AUTO_RECOMMENDED', 'APPLIED')?.badgeClass).toContain('amber');
    expect(getQuestionAnswerSourceMeta('SERVICE_TOKEN', 'APPLIED')?.badgeClass).toContain('slate');

    const dismissedMeta = getQuestionAnswerSourceMeta('SERVICE_TOKEN', 'DISMISSED');
    expect(dismissedMeta?.label).toBe('Origen: Servicio (SERVICE_TOKEN)');
    expect(dismissedMeta?.badgeClass).toContain('text-slate-600');

    expect(getQuestionAnswerSourceMeta('HUMAN_WEB', 'OPEN')).toBeNull();
    expect(getQuestionAnswerSourceMeta(null, 'APPLIED')).toBeNull();
    expect(getQuestionAnswerSourceMeta(undefined, 'ANSWERED')).toBeNull();
    expect(getQuestionAnswerSourceMeta('UNKNOWN_SOURCE', 'ANSWERED')).toBeNull();
  });
});
