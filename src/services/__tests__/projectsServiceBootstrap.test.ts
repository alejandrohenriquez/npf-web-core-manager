import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isSafeExternalHttpUrl,
  isValidProjectKey,
  PROJECT_KEY_REGEX,
  STITCH_PROJECT_URL_MAX_LENGTH,
  validateStitchProjectUrl,
} from '../../modules/projects/projectValidation';
import { authStorage } from '../authStorage';
import { projectsService } from '../projectsService';
import {
  AuthTokenResponse,
  ConstitutionTemplateResponse,
  Project,
  ProjectBootstrapRequest,
  ProjectBootstrapResponse,
} from '../../types';

function makeTokens(): AuthTokenResponse {
  return {
    access_token: 'access-bootstrap',
    refresh_token: 'refresh-bootstrap',
    token_type: 'bearer',
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    refresh_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    user: {
      id: 'user-1',
      username: 'admin',
      email: 'admin@example.com',
      full_name: 'Admin User',
      primary_role: 'ADMIN',
      timezone: 'America/Santiago',
      is_active: true,
      is_system_admin: true,
    },
  };
}

const SAMPLE_TEMPLATES: ConstitutionTemplateResponse[] = [
  {
    id: 'api-first-openspec',
    name: 'API-First OpenSpec',
    description: 'Plantilla recomendada por defecto.',
    is_default: true,
    recommended_repo_types: ['DOC', 'SERVICE', 'BFF', 'WEB'],
    default_rules: [
      {
        id: 'D1',
        category: 'D',
        title: 'Claridad de dominio',
        description: 'Sin ambigüedades.',
      },
    ],
    default_policies: {
      default_branch: 'main',
      openapi_ci_validation_mode: 'strict',
      webhook_retry_policy: 'exponential',
      block_applying_on_open_questions: true,
      verify_test_coverage_before_verifying: false,
      min_openspec_coverage_pct: 80,
      block_merge_on_open_questions: true,
    },
    markdown_template: '# Constitución',
  },
];

describe('projectValidation', () => {
  it('validates project keys against ^[A-Z][A-Z0-9]{1,9}$', () => {
    expect(PROJECT_KEY_REGEX.source).toBe('^[A-Z][A-Z0-9]{1,9}$');
    expect(isValidProjectKey('PBC')).toBe(true);
    expect(isValidProjectKey('pbc')).toBe(true);
    expect(isValidProjectKey('A1')).toBe(true);
    expect(isValidProjectKey('A123456789')).toBe(true);
    expect(isValidProjectKey('A')).toBe(false);
    expect(isValidProjectKey('1AB')).toBe(false);
    expect(isValidProjectKey('AB-C')).toBe(false);
    expect(isValidProjectKey('A1234567890')).toBe(false);
  });

  it('mirrors npf-svc-core-manager validate_stitch_project_url edge cases', () => {
    expect(STITCH_PROJECT_URL_MAX_LENGTH).toBe(500);
    expect(validateStitchProjectUrl(null)).toEqual({ value: null, error: null });
    expect(validateStitchProjectUrl(undefined)).toEqual({ value: null, error: null });
    expect(validateStitchProjectUrl('')).toEqual({ value: null, error: null });
    expect(validateStitchProjectUrl('   \t  ')).toEqual({ value: null, error: null });

    expect(
      validateStitchProjectUrl('  https://stitch.withgoogle.com/projects/17060361252442863318  '),
    ).toEqual({
      value: 'https://stitch.withgoogle.com/projects/17060361252442863318',
      error: null,
    });
    expect(validateStitchProjectUrl('http://localhost:3000/stitch/p1')).toEqual({
      value: 'http://localhost:3000/stitch/p1',
      error: null,
    });

    const exact500 = `https://stitch.example.com/${'a'.repeat(500 - 'https://stitch.example.com/'.length)}`;
    expect(exact500.length).toBe(500);
    expect(validateStitchProjectUrl(exact500)).toEqual({ value: exact500, error: null });

    const over500 = `${exact500}a`;
    expect(validateStitchProjectUrl(over500).error).toMatch(/500/);

    expect(validateStitchProjectUrl('https://stitch.example.com/my project').error).toMatch(/espacios/i);
    expect(validateStitchProjectUrl('ftp://stitch.example.com/p').error).toMatch(/http/i);
    expect(validateStitchProjectUrl('javascript:alert(1)').error).toMatch(/http/i);
    expect(validateStitchProjectUrl('https://').error).toMatch(/host/i);
    expect(validateStitchProjectUrl('https://user:pass@stitch.example.com/p').error).toMatch(
      /credenciales/i,
    );
    expect(validateStitchProjectUrl('https://user@stitch.example.com/p').error).toMatch(
      /credenciales/i,
    );
    expect(validateStitchProjectUrl('https://:pass@stitch.example.com/p').error).toMatch(
      /credenciales/i,
    );
    expect(validateStitchProjectUrl('https://@stitch.example.com/p').error).toMatch(
      /credenciales/i,
    );
  });

  it('guards external links with isSafeExternalHttpUrl', () => {
    expect(isSafeExternalHttpUrl('https://stitch.withgoogle.com/projects/123')).toBe(true);
    expect(isSafeExternalHttpUrl('http://internal.local/stitch/123')).toBe(true);
    expect(isSafeExternalHttpUrl('')).toBe(false);
    expect(isSafeExternalHttpUrl(null)).toBe(false);
    expect(isSafeExternalHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeExternalHttpUrl('ftp://example.com/file')).toBe(false);
    expect(isSafeExternalHttpUrl('https://user:pass@example.com/p')).toBe(false);
  });
});

describe('projectsService bootstrap & stitch_project_url methods', () => {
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

  it('calls GET /api/v1/constitution-templates', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(SAMPLE_TEMPLATES), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await projectsService.getConstitutionTemplates();

    expect(result).toEqual(SAMPLE_TEMPLATES);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/v1\/constitution-templates$/);
  });

  it('calls POST /api/v1/projects/bootstrap with exact payload', async () => {
    const payload: ProjectBootstrapRequest = {
      key: 'PBC',
      name: 'Plataforma Billing Core',
      description: null,
      workspace_path: '/workspace/billing-core',
      stitch_project_url: 'https://stitch.withgoogle.com/projects/123',
      repositories: [
        {
          name: 'od-org/pbc-api',
          repo_type: 'SERVICE',
          repo_path: null,
          specs_count: 0,
          specs_inventory: [],
        },
      ],
      settings: {
        github_org: 'od-org',
        telegram_chat_id: null,
        constitution_template: 'api-first-openspec',
        min_openspec_coverage_pct: 80,
        block_merge_on_open_questions: true,
      },
      trigger_watcher_sync: true,
    };

    const mockResponse: ProjectBootstrapResponse = {
      project: {
        id: 'proj-pbc',
        key: 'PBC',
        name: 'Plataforma Billing Core',
        workspace_path: '/workspace/billing-core',
        stitch_project_url: 'https://stitch.withgoogle.com/projects/123',
        status: 'ACTIVE',
        story_sequence: 0,
        epic_sequence: 0,
        progress_pct: null,
        ungrouped_changes_count: 0,
        open_questions_count: 0,
        created_at: '2026-12-24T00:00:00Z',
        updated_at: '2026-12-24T00:00:00Z',
      },
      repositories: [],
      settings: {
        project_id: 'proj-pbc',
        project_key: 'PBC',
        github_org: 'od-org',
        default_branch: 'main',
        has_github_pat: false,
        github_pat_masked: null,
        sync_prs_realtime: false,
        auto_tag_releases: false,
        openapi_ci_validation_mode: 'strict',
        webhook_retry_policy: 'exponential',
        block_applying_on_open_questions: true,
        verify_test_coverage_before_verifying: false,
        min_openspec_coverage_pct: 80,
        block_merge_on_open_questions: true,
        approval_mode: 'REVIEWER_AGENT',
        constitution_template: 'api-first-openspec',
        webhook_target_url: null,
        has_webhook_hmac_secret: false,
        webhook_hmac_secret_masked: null,
        alert_human_blockers: true,
        telegram_chat_id: null,
        has_telegram_bot_token: false,
        telegram_bot_token_masked: null,
        telegram_notify_human_approvals: true,
        telegram_notify_blocking_questions: true,
        telegram_notify_pr_and_archive_summary: false,
        created_at: '2026-12-24T00:00:00Z',
        updated_at: '2026-12-24T00:00:00Z',
      },
      watcher_sync: {
        status: 'SYNCED',
        watcher_url_configured: true,
        project_registered: true,
        repositories_synced: 1,
        message: 'Workspace sincronizado.',
        checked_at: '2026-12-24T00:00:00Z',
      },
    };

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(mockResponse), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await projectsService.bootstrapProject(payload);

    expect(result).toEqual(mockResponse);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/v1\/projects\/bootstrap$/);
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual(payload);
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Authorization')).toBe(
      'Bearer access-bootstrap',
    );
  });

  it('supports stitch_project_url update and explicit null clearing in updateProject', async () => {
    const project: Project = {
      id: 'proj-1',
      key: 'NPF',
      name: 'NP Factory',
      stitch_project_url: null,
      status: 'ACTIVE',
      story_sequence: 1,
      epic_sequence: 1,
      progress_pct: 50,
      ungrouped_changes_count: 0,
      open_questions_count: 0,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-24T00:00:00Z',
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ...project, stitch_project_url: 'https://stitch.withgoogle.com/projects/1' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(project), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    globalThis.fetch = fetchMock as typeof fetch;

    await projectsService.updateProject('NPF', {
      stitch_project_url: 'https://stitch.withgoogle.com/projects/1',
    });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      stitch_project_url: 'https://stitch.withgoogle.com/projects/1',
    });

    await projectsService.updateProject('NPF', { stitch_project_url: null });
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      stitch_project_url: null,
    });
  });
});
