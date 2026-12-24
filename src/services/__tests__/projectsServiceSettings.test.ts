import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authStorage } from '../authStorage';
import { projectsService } from '../projectsService';
import {
  AuthTokenResponse,
  Project,
  ProjectSettingsResponse,
  TelegramTestResponse,
} from '../../types';

function makeTokens(): AuthTokenResponse {
  return {
    access_token: 'access-settings',
    refresh_token: 'refresh-settings',
    token_type: 'bearer',
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    refresh_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    user: {
      id: 'user-1',
      username: 'atorres',
      email: 'atorres@example.com',
      full_name: 'Andrea Torres',
      primary_role: 'Arquitecta',
      timezone: 'America/Santiago',
      is_active: true,
      is_system_admin: true,
    },
  };
}

function makeSettingsResponse(): ProjectSettingsResponse {
  return {
    project_id: 'proj-1',
    project_key: 'NPF',
    github_org: 'np-factory',
    default_branch: 'main',
    has_github_pat: true,
    github_pat_masked: 'ghp_••••9a1f',
    sync_prs_realtime: true,
    auto_tag_releases: false,
    openapi_ci_validation_mode: 'contract_only',
    webhook_retry_policy: 'exponential',
    block_applying_on_open_questions: true,
    verify_test_coverage_before_verifying: true,
    min_openspec_coverage_pct: 80,
    block_merge_on_open_questions: true,
    approval_mode: 'REVIEWER_AGENT',
    constitution_template: 'base-template',
    webhook_target_url: 'https://hooks.example.com/npf',
    has_webhook_hmac_secret: true,
    webhook_hmac_secret_masked: 'whse••••8b2c',
    alert_human_blockers: true,
    telegram_chat_id: '@npf_ops',
    has_telegram_bot_token: true,
    telegram_bot_token_masked: '7194••••mX2p',
    telegram_notify_human_approvals: true,
    telegram_notify_blocking_questions: true,
    telegram_notify_pr_and_archive_summary: false,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-20T10:00:00Z',
  };
}

describe('projectsService settings & telegram endpoints', () => {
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

  it('calls GET /api/v1/projects/{ref}/settings with bearer token and encodes ref', async () => {
    const settings = makeSettingsResponse();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(settings), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await projectsService.getProjectSettings('NPF/test');
    expect(result).toEqual(settings);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/v1\/projects\/NPF%2Ftest\/settings$/);
    const headers = new Headers(fetchMock.mock.calls[0][1]?.headers);
    expect(headers.get('Authorization')).toBe('Bearer access-settings');
  });

  it('calls PATCH /api/v1/projects/{ref}/settings preserving explicit nulls and omitted secrets', async () => {
    const updated = {
      ...makeSettingsResponse(),
      telegram_chat_id: null,
      telegram_notify_pr_and_archive_summary: true,
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(updated), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const payload = {
      telegram_chat_id: null,
      telegram_notify_pr_and_archive_summary: true,
      approval_mode: 'AUTO_POLICY' as const,
    };
    const result = await projectsService.updateProjectSettings('NPF', payload);

    expect(result).toEqual(updated);
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PATCH');
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/v1\/projects\/NPF\/settings$/);
    const sentBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(sentBody).toEqual({
      telegram_chat_id: null,
      telegram_notify_pr_and_archive_summary: true,
      approval_mode: 'AUTO_POLICY',
    });
    expect(sentBody).not.toHaveProperty('telegram_bot_token');
    expect(sentBody).not.toHaveProperty('github_pat');
    expect(sentBody).not.toHaveProperty('webhook_hmac_secret');
  });

  it('calls POST /api/v1/projects/{ref}/settings/test-telegram', async () => {
    const testRes: TelegramTestResponse = {
      delivered: true,
      chat_id: '@npf_ops',
      sent_at: '2026-12-21T12:00:00Z',
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(testRes), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await projectsService.testProjectTelegram('NPF');
    expect(result).toEqual(testRes);
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST');
    expect(String(fetchMock.mock.calls[0][0])).toMatch(
      /\/api\/v1\/projects\/NPF\/settings\/test-telegram$/,
    );
  });

  it('calls PATCH /api/v1/projects/{ref} allowing workspace_path null', async () => {
    const project: Project = {
      id: 'proj-1',
      key: 'NPF',
      name: 'NP Factory',
      status: 'ACTIVE',
      story_sequence: 1,
      epic_sequence: 1,
      progress_pct: 50,
      ungrouped_changes_count: 0,
      open_questions_count: 0,
      created_at: '2026-12-01T10:00:00Z',
      updated_at: '2026-12-20T10:00:00Z',
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(project), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await projectsService.updateProject('NPF', { workspace_path: null });
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PATCH');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ workspace_path: null });
  });
});
