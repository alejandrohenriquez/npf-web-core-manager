import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../auth/AuthContext';
import { RequireAuth } from '../../auth/RequireAuth';
import { ProjectOperationsDashboard } from '../../projects/ProjectOperationsDashboard';
import { authStorage } from '../../../services/authStorage';
import {
  AuthTokenResponse,
  Project,
  ProjectDashboardResponse,
  ProjectRepository,
  ProjectRole,
  ProjectSettingsResponse,
  UserProfileResponse,
} from '../../../types';
import {
  buildSettingsPatchPayload,
  ProjectSettingsView,
  SettingsFormState,
} from '../ProjectSettingsView';

function makeTokens(): AuthTokenResponse {
  return {
    access_token: 'access-valid',
    refresh_token: 'refresh-valid',
    token_type: 'bearer',
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    refresh_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    user: {
      id: 'user-1',
      username: 'atorres',
      email: 'atorres@example.com',
      full_name: 'Andrea Torres',
      primary_role: 'Owner',
      timezone: 'America/Santiago',
      is_active: true,
      is_system_admin: false,
    },
  };
}

function makeProfile(opts?: { isAdmin?: boolean; role?: ProjectRole; key?: string }): UserProfileResponse {
  const role = opts?.role ?? 'OWNER';
  const key = opts?.key ?? 'NPF';
  return {
    id: 'user-1',
    username: 'atorres',
    email: 'atorres@example.com',
    full_name: 'Andrea Torres',
    primary_role: role,
    timezone: 'America/Santiago',
    is_active: true,
    is_system_admin: opts?.isAdmin ?? false,
    notify_blocking_questions: true,
    confirm_on_design_approval: true,
    project_memberships: opts?.isAdmin
      ? []
      : [
          {
            project_id: 'proj-1',
            project_key: key,
            project_name: 'NP Factory',
            project_status: 'ACTIVE',
            role,
          },
        ],
    created_at: '2026-01-01T12:00:00Z',
    updated_at: '2026-12-01T12:00:00Z',
  };
}

function makeProject(overrides?: Partial<Project>): Project {
  return {
    id: 'proj-1',
    key: 'NPF',
    name: 'NP Factory',
    workspace_path: '/workspace/np-factory',
    status: 'ACTIVE',
    story_sequence: 25,
    epic_sequence: 6,
    progress_pct: 60,
    ungrouped_changes_count: 0,
    open_questions_count: 0,
    created_at: '2026-01-01T12:00:00Z',
    updated_at: '2026-12-20T12:00:00Z',
    ...overrides,
  };
}

function makeSettings(overrides?: Partial<ProjectSettingsResponse>): ProjectSettingsResponse {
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
    verify_test_coverage_before_verifying: false,
    min_openspec_coverage_pct: 80,
    block_merge_on_open_questions: true,
    approval_mode: 'REVIEWER_AGENT',
    constitution_template: 'CONSTITUTION-BASE',
    webhook_target_url: 'https://telemetry.npfactory.internal/hooks/openspec',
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
    ...overrides,
  };
}

function makeDashboard(): ProjectDashboardResponse {
  return {
    project_id: 'proj-1',
    project_key: 'NPF',
    project_name: 'NP Factory',
    pending_total: 0,
    backlog_count: 0,
    todo_count: 0,
    in_progress_count: 0,
    in_review_count: 0,
    open_questions_count: 0,
    blocking_questions_count: 0,
    pending_stories: [],
    last_completed_story: null,
    recent_completed_stories: [],
    last_completed_change: null,
    recent_completed_changes: [],
    review_items_count: 0,
    review_items: [],
    execution_queue: [],
  };
}

function renderSettingsRoute(initialEntry = '/projects/NPF/settings') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<h1>Login Screen</h1>} />
            <Route element={<RequireAuth />}>
              <Route
                path="/projects/:projectKey"
                element={<ProjectOperationsDashboard projectKey="NPF" />}
              />
              <Route path="/projects/:projectKey/settings" element={<ProjectSettingsView />} />
              <Route path="/projects/:projectKey/changes" element={<h1>Changes Route</h1>} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );

  return { ...result, queryClient, invalidateSpy };
}

function makeDefaultRepositories(): ProjectRepository[] {
  return [
    {
      id: 'repo-web-admin',
      project_id: 'proj-1',
      name: 'npf-web-admin',
      repo_type: 'WEB',
      stitch_project_id: '3433082274676256234',
      stitch_project_url: 'https://stitch.withgoogle.com/projects/3433082274676256234',
      specs_count: 2,
      specs_inventory: [],
      created_at: '2026-12-01T10:00:00Z',
    },
    {
      id: 'repo-web-portal',
      project_id: 'proj-1',
      name: 'npf-web-portal',
      repo_type: 'WEB',
      stitch_project_id: null,
      stitch_project_url: null,
      specs_count: 1,
      specs_inventory: [],
      created_at: '2026-12-01T10:00:00Z',
    },
    {
      id: 'repo-svc-core',
      project_id: 'proj-1',
      name: 'npf-svc-core-manager',
      repo_type: 'SERVICE',
      stitch_project_id: null,
      stitch_project_url: null,
      specs_count: 5,
      specs_inventory: [],
      created_at: '2026-12-01T10:00:00Z',
    },
  ];
}

function mockStandardRoutes(opts?: {
  profile?: UserProfileResponse;
  project?: Project;
  settings?: ProjectSettingsResponse;
  repositories?: ProjectRepository[];
  onPatchSettings?: (body: Record<string, unknown>) => Response | Promise<Response>;
  onPatchProject?: (body: Record<string, unknown>) => Response | Promise<Response>;
  onPatchRepository?: (repoRef: string, body: Record<string, unknown>) => Response | Promise<Response>;
  onGetRepositories?: () => Response | Promise<Response>;
  onTestTelegram?: () => Response | Promise<Response>;
}) {
  let currentProject = opts?.project ?? makeProject();
  let currentSettings = opts?.settings ?? makeSettings();
  let currentRepositories = opts?.repositories ?? makeDefaultRepositories();
  const profile = opts?.profile ?? makeProfile();

  return vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';

    if (url.endsWith('/users/me')) {
      return new Response(JSON.stringify(profile), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/projects/NPF/dashboard')) {
      return new Response(JSON.stringify(makeDashboard()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/projects/NPF/repositories/') && method === 'PATCH') {
      const repoRef = decodeURIComponent(url.split('/projects/NPF/repositories/')[1]);
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      if (opts?.onPatchRepository) {
        return opts.onPatchRepository(repoRef, body);
      }
      currentRepositories = currentRepositories.map((repo) => {
        if (repo.name !== repoRef && repo.id !== repoRef) return repo;
        const nextId =
          'stitch_project_id' in body
            ? (body.stitch_project_id as string | null)
            : repo.stitch_project_id;
        return {
          ...repo,
          stitch_project_id: nextId,
          stitch_project_url: nextId ? `https://stitch.withgoogle.com/projects/${nextId}` : null,
        };
      });
      const updated = currentRepositories.find((r) => r.name === repoRef || r.id === repoRef);
      return new Response(JSON.stringify(updated ?? {}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/projects/NPF/repositories')) {
      if (opts?.onGetRepositories) {
        return opts.onGetRepositories();
      }
      return new Response(JSON.stringify(currentRepositories), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/projects/NPF/settings/test-telegram') && method === 'POST') {
      if (opts?.onTestTelegram) {
        return opts.onTestTelegram();
      }
      return new Response(
        JSON.stringify({
          delivered: true,
          chat_id: currentSettings.telegram_chat_id ?? '@npf_ops',
          sent_at: '2026-12-21T12:00:00Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (url.endsWith('/projects/NPF/settings') && method === 'PATCH') {
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      if (opts?.onPatchSettings) {
        return opts.onPatchSettings(body);
      }
      currentSettings = {
        ...currentSettings,
        ...body,
      } as ProjectSettingsResponse;
      if ('telegram_bot_token' in body) {
        currentSettings.has_telegram_bot_token = body.telegram_bot_token !== null;
        currentSettings.telegram_bot_token_masked =
          body.telegram_bot_token === null ? null : '9999••••new1';
      }
      if ('github_pat' in body) {
        currentSettings.has_github_pat = body.github_pat !== null;
        currentSettings.github_pat_masked = body.github_pat === null ? null : 'ghp_••••rot1';
      }
      if ('webhook_hmac_secret' in body) {
        currentSettings.has_webhook_hmac_secret = body.webhook_hmac_secret !== null;
        currentSettings.webhook_hmac_secret_masked =
          body.webhook_hmac_secret === null ? null : 'whse••••rot2';
      }
      return new Response(JSON.stringify(currentSettings), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/projects/NPF/settings')) {
      return new Response(JSON.stringify(currentSettings), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/projects/NPF') && method === 'PATCH') {
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      if (opts?.onPatchProject) {
        return opts.onPatchProject(body);
      }
      currentProject = { ...currentProject, ...body } as Project;
      return new Response(JSON.stringify(currentProject), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/projects/NPF')) {
      return new Response(JSON.stringify(currentProject), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({}), { status: 200 });
  });
}

describe('buildSettingsPatchPayload validation & length limits', () => {
  it('enforces Pydantic max lengths for branch, org, webhook URL, chat ID, and secrets', () => {
    const initial = makeSettings();
    const baseForm: SettingsFormState = {
      github_org: 'a'.repeat(121),
      default_branch: 'b'.repeat(101),
      sync_prs_realtime: true,
      auto_tag_releases: false,
      openapi_ci_validation_mode: 'contract_only',
      webhook_retry_policy: 'exponential',
      block_applying_on_open_questions: true,
      verify_test_coverage_before_verifying: false,
      min_openspec_coverage_pct: '80',
      block_merge_on_open_questions: true,
      approval_mode: 'INVALID_MODE' as SettingsFormState['approval_mode'],
      dependency_closure_mode:
        'INVALID_CLOSURE' as SettingsFormState['dependency_closure_mode'],
      constitution_template: 'CONSTITUTION-BASE',
      webhook_target_url: `https://example.com/${'c'.repeat(500)}`,
      alert_human_blockers: true,
      telegram_chat_id: 'd'.repeat(121),
      telegram_notify_human_approvals: true,
      telegram_notify_blocking_questions: true,
      telegram_notify_pr_and_archive_summary: false,
    };
    const result = buildSettingsPatchPayload(initial, baseForm, {
      github_pat: 'p'.repeat(513),
      clear_github_pat: false,
      webhook_hmac_secret: 'h'.repeat(513),
      clear_webhook_hmac_secret: false,
      telegram_bot_token: 't'.repeat(513),
      clear_telegram_bot_token: false,
    });

    expect(result.errors.github_org).toMatch(/120/);
    expect(result.errors.default_branch).toMatch(/100/);
    expect(result.errors.webhook_target_url).toMatch(/500/);
    expect(result.errors.telegram_chat_id).toMatch(/120/);
    expect(result.errors.github_pat).toMatch(/512/);
    expect(result.errors.webhook_hmac_secret).toMatch(/512/);
    expect(result.errors.telegram_bot_token).toMatch(/512/);
    expect(result.errors.approval_mode).toMatch(/HUMAN, REVIEWER_AGENT o AUTO_POLICY/);
    expect(result.errors.dependency_closure_mode).toMatch(/DONE_ONLY o INCLUDE_IN_REVIEW/);
    expect(result.hasChanges).toBe(false);
  });
});

describe('ProjectSettingsView', () => {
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

  it('navigates from cockpit-header, renders required data-containers, omits dead links, and enforces GitHub PAT wording', async () => {
    const user = userEvent.setup();
    const fetchMock = mockStandardRoutes();
    globalThis.fetch = fetchMock as typeof fetch;

    const { container } = renderSettingsRoute('/projects/NPF');

    const cockpitHeader = await waitFor(() => {
      const el = container.querySelector('[data-container="cockpit-header"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });

    const settingsLink = within(cockpitHeader).getByRole('link', { name: /configuración/i });
    expect(settingsLink).toHaveAttribute('href', '/projects/NPF/settings');
    await user.click(settingsLink);

    await waitFor(() => {
      expect(container.querySelector('[data-container="settings-general-card"]')).not.toBeNull();
    });

    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith('/projects/NPF'))).toBe(true);
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith('/projects/NPF/settings'))).toBe(true);
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith('/users/me'))).toBe(true);

    for (const containerName of [
      'settings-view',
      'settings-header',
      'settings-nav',
      'settings-general-card',
      'settings-stitch-repositories-card',
      'settings-github-card',
      'settings-openspec-card',
      'settings-webhooks-card',
      'settings-telegram-card',
      'settings-danger-card',
    ]) {
      expect(container.querySelector(`[data-container="${containerName}"]`)).not.toBeNull();
    }

    expect(container.querySelector('a[href="#sec-backend"]')).toBeNull();
    expect(container.querySelector('#sec-backend')).toBeNull();
    expect(container.querySelector('a[href*="/notifications"]')).toBeNull();
    expect(container.querySelector('a[href*="/admin/users"]')).toBeNull();
    expect(screen.getByLabelText('Personal Access Token (GitHub PAT)')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/GitHub App/i);
    expect(screen.getByLabelText(/URL de proyecto Stitch/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /ver repositorios/i })).toHaveAttribute(
      'href',
      '/projects/NPF/changes',
    );
  });

  it('prefills, validates, renders safe external link, omits when unchanged, updates, and clears stitch_project_url to null', async () => {
    const user = userEvent.setup();
    const initialUrl = 'https://stitch.withgoogle.com/projects/17060361252442863318';
    const fetchMock = mockStandardRoutes({
      project: makeProject({ stitch_project_url: initialUrl }),
    });
    globalThis.fetch = fetchMock as typeof fetch;

    renderSettingsRoute();

    const stitchInput = (await screen.findByLabelText(/URL de proyecto Stitch/i)) as HTMLInputElement;
    expect(stitchInput.value).toBe(initialUrl);

    const extLink = screen.getByRole('link', { name: /Abrir en Stitch/i });
    expect(extLink).toHaveAttribute('href', initialUrl);
    expect(extLink).toHaveAttribute('target', '_blank');
    expect(extLink).toHaveAttribute('rel', 'noopener noreferrer');

    // Unchanged stitch_project_url is omitted when saving another project field
    const nameInput = screen.getByLabelText('Nombre del proyecto');
    await user.clear(nameInput);
    await user.type(nameInput, 'NP Factory Updated');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => {
      expect(screen.getByText('Cambios guardados')).toBeInTheDocument();
    });
    const firstProjectPatch = fetchMock.mock.calls.filter(
      ([url, init]) => String(url).endsWith('/projects/NPF') && init?.method === 'PATCH',
    )[0];
    expect(JSON.parse(String(firstProjectPatch[1]?.body))).toEqual({ name: 'NP Factory Updated' });

    // Invalid URL hides safe link and blocks PATCH
    fireEvent.change(stitchInput, { target: { value: 'https://user:pass@stitch.example/p' } });
    expect(screen.queryByRole('link', { name: /Abrir en Stitch/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText(/credenciales embebidas/i)).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.filter(
        ([url, init]) => String(url).endsWith('/projects/NPF') && init?.method === 'PATCH',
      ),
    ).toHaveLength(1);

    // Valid new URL updates stitch_project_url
    const updatedUrl = 'https://stitch.withgoogle.com/projects/999999999';
    fireEvent.change(stitchInput, { target: { value: updatedUrl } });
    expect(screen.getByRole('link', { name: /Abrir en Stitch/i })).toHaveAttribute('href', updatedUrl);
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(
          ([url, init]) => String(url).endsWith('/projects/NPF') && init?.method === 'PATCH',
        ),
      ).toHaveLength(2);
    });
    const secondProjectPatch = fetchMock.mock.calls.filter(
      ([url, init]) => String(url).endsWith('/projects/NPF') && init?.method === 'PATCH',
    )[1];
    expect(JSON.parse(String(secondProjectPatch[1]?.body))).toEqual({
      stitch_project_url: updatedUrl,
    });

    // Clearing field sends explicit null and hides link
    fireEvent.change(stitchInput, { target: { value: '' } });
    expect(screen.queryByRole('link', { name: /Abrir en Stitch/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(
          ([url, init]) => String(url).endsWith('/projects/NPF') && init?.method === 'PATCH',
        ),
      ).toHaveLength(3);
    });
    const thirdProjectPatch = fetchMock.mock.calls.filter(
      ([url, init]) => String(url).endsWith('/projects/NPF') && init?.method === 'PATCH',
    )[2];
    expect(JSON.parse(String(thirdProjectPatch[1]?.body))).toEqual({
      stitch_project_url: null,
    });
  });

  it('renders loading indicator and actionable error state with Reintentar', async () => {
    const user = userEvent.setup();
    let shouldFail = true;
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/users/me')) {
        return new Response(JSON.stringify(makeProfile()), { status: 200 });
      }
      if (url.endsWith('/projects/NPF/settings')) {
        if (shouldFail) {
          return new Response(
            JSON.stringify({ code: 'INTERNAL_ERROR', message: 'boom secret-token-leak' }),
            { status: 500, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify(makeSettings()), { status: 200 });
      }
      return new Response(JSON.stringify(makeProject()), { status: 200 });
    }) as typeof fetch;

    renderSettingsRoute();

    expect(screen.getByText(/cargando configuración de npf/i)).toBeInTheDocument();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/no se pudo cargar la configuración/i);
    expect(alert).not.toHaveTextContent(/secret-token-leak/i);

    shouldFail = false;
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(
      await screen.findByRole('heading', { name: 'Identidad y Workspace' }),
    ).toBeInTheDocument();
  });

  it('persists identity + OpenSpec fields, invalidates project_dashboard when name changes, and shows validation errors', async () => {
    const user = userEvent.setup();
    const fetchMock = mockStandardRoutes();
    globalThis.fetch = fetchMock as typeof fetch;

    const { invalidateSpy } = renderSettingsRoute();

    const nameInput = await screen.findByLabelText('Nombre del proyecto');
    const branchInput = screen.getByLabelText('Rama principal por defecto');
    const coverageInput = screen.getByLabelText('Cobertura mínima OpenSpec (%)');
    const blockMergeCheckbox = screen.getByLabelText(/bloquear merge si hay preguntas abiertas/i);
    const templateTextarea = screen.getByLabelText(/plantilla de constitución/i);
    const webhookUrlInput = screen.getByLabelText('URL de receptor de eventos');

    // Invalid coverage & URL first
    fireEvent.change(coverageInput, { target: { value: '150' } });
    await user.clear(webhookUrlInput);
    await user.type(webhookUrlInput, 'ftp://invalid.local/hook');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText(/número finito entre 0 y 100/i)).toBeInTheDocument();
    expect(screen.getByText(/debe comenzar con http:\/\/ o https:\/\//i)).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([, init]) => init?.method === 'PATCH'),
    ).toBe(false);

    // Fix values and save
    await user.clear(nameInput);
    await user.type(nameInput, 'NP Factory Core');
    await user.clear(branchInput);
    await user.type(branchInput, 'develop');
    fireEvent.change(coverageInput, { target: { value: '85' } });
    await user.click(blockMergeCheckbox);
    await user.clear(templateTextarea);
    await user.type(templateTextarea, 'NUEVA-PLANTILLA');
    await user.clear(webhookUrlInput);
    await user.type(webhookUrlInput, 'https://hooks.npfactory.dev/events');

    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => {
      expect(screen.getByText('Cambios guardados')).toBeInTheDocument();
    });

    const projectPatch = fetchMock.mock.calls.find(
      ([url, init]) => String(url).endsWith('/projects/NPF') && init?.method === 'PATCH',
    );
    expect(JSON.parse(String(projectPatch![1]?.body))).toEqual({ name: 'NP Factory Core' });

    const settingsPatch = fetchMock.mock.calls.find(
      ([url, init]) => String(url).endsWith('/projects/NPF/settings') && init?.method === 'PATCH',
    );
    expect(JSON.parse(String(settingsPatch![1]?.body))).toEqual({
      default_branch: 'develop',
      min_openspec_coverage_pct: 85,
      block_merge_on_open_questions: false,
      constitution_template: 'NUEVA-PLANTILLA',
      webhook_target_url: 'https://hooks.npfactory.dev/events',
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['project_dashboard', 'NPF'] });
  });

  it('archives project only after explicit confirmation and cancels without issuing PATCH', async () => {
    const user = userEvent.setup();
    const fetchMock = mockStandardRoutes();
    globalThis.fetch = fetchMock as typeof fetch;

    const { invalidateSpy } = renderSettingsRoute();
    const archiveBtn = await screen.findByRole('button', { name: 'Archivar proyecto NPF' });

    await user.click(archiveBtn);
    expect(screen.getByText(/confirmar archivado de npf/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);

    await user.click(archiveBtn);
    await user.click(screen.getByRole('button', { name: 'Confirmar archivado' }));

    await waitFor(() => {
      expect(screen.getByText('Archivado')).toBeInTheDocument();
    });
    const archivePatch = fetchMock.mock.calls.find(
      ([url, init]) => String(url).endsWith('/projects/NPF') && init?.method === 'PATCH',
    );
    expect(JSON.parse(String(archivePatch![1]?.body))).toEqual({ status: 'ARCHIVED' });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['project_dashboard', 'NPF'] });
  });

  it('displays masked secrets read-only, scopes Mostrar only to newly typed input, omits unchanged secrets, rotates, and clears secrets to null', async () => {
    const user = userEvent.setup();
    const fetchMock = mockStandardRoutes();
    globalThis.fetch = fetchMock as typeof fetch;

    const { container } = renderSettingsRoute();

    const tgCard = await waitFor(() => {
      const el = container.querySelector('[data-container="settings-telegram-card"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });

    expect(screen.getByText('Telegram conectado')).toBeInTheDocument();
    expect(screen.getByTestId('gh-token-masked-preview')).toHaveTextContent('ghp_••••9a1f');
    expect(screen.getByTestId('webhook-secret-masked-preview')).toHaveTextContent('whse••••8b2c');
    expect(screen.getByTestId('tg-bot-token-masked-preview')).toHaveTextContent('7194••••mX2p');

    const tgTokenInput = screen.getByLabelText('Bot Token (Telegram Bot API)') as HTMLInputElement;
    expect(tgTokenInput.value).toBe('');
    expect(tgTokenInput.type).toBe('password');

    const revealTgBtn = within(tgCard).getByRole('button', { name: /mostrar nuevo bot token/i });
    expect(revealTgBtn).toBeDisabled();

    // 1. Toggle 3rd notification & clear chat_id -> null while omitting all 3 secrets
    const chatIdInput = screen.getByLabelText('Canal o Chat ID de Telegram');
    await user.clear(chatIdInput);
    await user.click(screen.getByLabelText(/notificar validaciones humanas/i));
    await user.click(screen.getByLabelText(/notificar preguntas abiertas bloqueantes/i));
    await user.click(screen.getByLabelText(/resumen de prs listos/i));

    // Unsaved warning should appear for chat_id edit
    expect(
      within(tgCard).getByText(/tienes cambios de telegram sin guardar/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => {
      expect(screen.getByText('Cambios guardados')).toBeInTheDocument();
    });

    const firstPatch = fetchMock.mock.calls.filter(
      ([url, init]) => String(url).endsWith('/projects/NPF/settings') && init?.method === 'PATCH',
    )[0];
    const firstBody = JSON.parse(String(firstPatch[1]?.body)) as Record<string, unknown>;
    expect(firstBody).toEqual({
      telegram_chat_id: null,
      telegram_notify_human_approvals: false,
      telegram_notify_blocking_questions: false,
      telegram_notify_pr_and_archive_summary: true,
    });
    expect(firstBody).not.toHaveProperty('telegram_bot_token');
    expect(firstBody).not.toHaveProperty('github_pat');
    expect(firstBody).not.toHaveProperty('webhook_hmac_secret');
    expect(screen.getByText('Configuración incompleta')).toBeInTheDocument();

    // 2. Rotate Telegram token with Mostrar scoped strictly to newly typed text
    await user.type(tgTokenInput, '999999999:AAHnewSecretToken');
    expect(revealTgBtn).toBeEnabled();
    await user.click(revealTgBtn);
    expect(tgTokenInput.type).toBe('text');
    expect(screen.getByTestId('tg-bot-token-masked-preview')).toHaveTextContent('7194••••mX2p');

    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => {
      expect(tgTokenInput.value).toBe('');
      expect(tgTokenInput.type).toBe('password');
      expect(revealTgBtn).toBeDisabled();
    });

    const secondPatch = fetchMock.mock.calls.filter(
      ([url, init]) => String(url).endsWith('/projects/NPF/settings') && init?.method === 'PATCH',
    )[1];
    expect(JSON.parse(String(secondPatch[1]?.body))).toEqual({
      telegram_bot_token: '999999999:AAHnewSecretToken',
    });

    // 3. Explicit clear of telegram_bot_token, github_pat, webhook_hmac_secret -> null
    const ghCard = container.querySelector('[data-container="settings-github-card"]') as HTMLElement;
    const whCard = container.querySelector('[data-container="settings-webhooks-card"]') as HTMLElement;
    await user.click(within(ghCard).getByRole('button', { name: 'Limpiar token' }));
    await user.click(within(whCard).getByRole('button', { name: 'Limpiar secreto' }));
    await user.click(within(tgCard).getByRole('button', { name: 'Limpiar token' }));
    // Undo & re-apply once to verify toggle behavior
    await user.click(within(tgCard).getByRole('button', { name: 'Deshacer limpieza' }));
    await user.click(within(tgCard).getByRole('button', { name: 'Limpiar token' }));

    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => {
      expect(screen.getByText('Sin configurar')).toBeInTheDocument();
    });

    const thirdPatch = fetchMock.mock.calls.filter(
      ([url, init]) => String(url).endsWith('/projects/NPF/settings') && init?.method === 'PATCH',
    )[2];
    expect(JSON.parse(String(thirdPatch[1]?.body))).toEqual({
      github_pat: null,
      webhook_hmac_secret: null,
      telegram_bot_token: null,
    });
  });

  it('handles 503 SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED on PATCH without echoing entered secret', async () => {
    const user = userEvent.setup();
    const secretValue = '999888777:AAHneverLeakThisSecretValue';
    globalThis.fetch = mockStandardRoutes({
      onPatchSettings: () =>
        new Response(
          JSON.stringify({
            code: 'SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED',
            message: 'Missing Fernet key',
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        ),
    }) as typeof fetch;

    renderSettingsRoute();
    const tgTokenInput = await screen.findByLabelText('Bot Token (Telegram Bot API)');
    const orgInput = screen.getByLabelText(/organización de github/i) as HTMLInputElement;

    await user.clear(orgInput);
    await user.type(orgInput, 'otra-org');
    await user.type(tgTokenInput, secretValue);
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/NPF_SETTINGS_ENCRYPTION_KEY/i);
    expect(alert.textContent).not.toContain(secretValue);
    expect(orgInput.value).toBe('otra-org');
  });

  it('handles Probar envío loading, success, and mapped 422/502/503/403 errors with token redaction', async () => {
    const user = userEvent.setup();
    let resolveTest: ((res: Response) => void) | null = null;
    let nextResponse: Response | null = null;

    globalThis.fetch = mockStandardRoutes({
      onTestTelegram: () => {
        if (nextResponse) {
          const r = nextResponse;
          nextResponse = null;
          return r;
        }
        return new Promise<Response>((resolve) => {
          resolveTest = resolve;
        });
      },
    }) as typeof fetch;

    const { container } = renderSettingsRoute();
    const testBtn = await screen.findByRole('button', { name: 'Probar envío' });

    // Pending loading state + success
    await user.click(testBtn);
    expect(screen.getByRole('button', { name: /enviando/i })).toBeDisabled();
    resolveTest!(
      new Response(
        JSON.stringify({
          delivered: true,
          chat_id: '@npf_ops',
          sent_at: '2026-12-21T12:00:00Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const feedback = await waitFor(() => {
      const el = container.querySelector('[data-container="settings-telegram-feedback"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(feedback).toHaveTextContent(/@npf_ops/);

    // 422 TELEGRAM_NOT_CONFIGURED
    nextResponse = new Response(
      JSON.stringify({ code: 'TELEGRAM_NOT_CONFIGURED', message: 'Missing bot token' }),
      { status: 422, headers: { 'Content-Type': 'application/json' } },
    );
    await user.click(screen.getByRole('button', { name: 'Probar envío' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/aún no está completo/i);

    // 502 TELEGRAM_DELIVERY_FAILED (with sensitive URL redacted)
    nextResponse = new Response(
      JSON.stringify({
        code: 'TELEGRAM_DELIVERY_FAILED',
        message: 'Failed',
        detail: 'POST https://api.telegram.org/bot123456:AAHsecretXYZ1234567890/sendMessage timeout',
      }),
      { status: 502, headers: { 'Content-Type': 'application/json' } },
    );
    await user.click(screen.getByRole('button', { name: 'Probar envío' }));
    const err502 = await screen.findByRole('alert');
    expect(err502).toHaveTextContent(/no se pudo entregar el mensaje de prueba/i);
    expect(err502).toHaveTextContent(/timeout/i);
    expect(err502.textContent).not.toContain('AAHsecretXYZ1234567890');

    // 503 SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED
    nextResponse = new Response(
      JSON.stringify({
        code: 'SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED',
        message: 'Invalid Fernet key',
      }),
      { status: 503, headers: { 'Content-Type': 'application/json' } },
    );
    await user.click(screen.getByRole('button', { name: 'Probar envío' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/NPF_SETTINGS_ENCRYPTION_KEY/i);

    // 403 FORBIDDEN
    nextResponse = new Response(
      JSON.stringify({ code: 'FORBIDDEN', message: 'Owner role required' }),
      { status: 403, headers: { 'Content-Type': 'application/json' } },
    );
    await user.click(screen.getByRole('button', { name: 'Probar envío' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/permisos de propietario/i);
  });

  it.each<ProjectRole>(['ARCHITECT', 'DEVELOPER', 'VIEWER'])(
    'enforces read-only mode for %s role with readonly banner and disabled controls',
    async (role) => {
      globalThis.fetch = mockStandardRoutes({
        profile: makeProfile({ role, isAdmin: false }),
      }) as typeof fetch;

      const { container } = renderSettingsRoute();

      const banner = await waitFor(() => {
        const el = container.querySelector('[data-container="settings-readonly-banner"]');
        expect(el).not.toBeNull();
        return el as HTMLElement;
      });
      expect(banner).toHaveTextContent(/OWNER/);
      expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Probar envío' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Archivar proyecto NPF' })).toBeDisabled();
      expect(screen.getByLabelText('Nombre del proyecto')).toBeDisabled();
      expect(screen.getByLabelText(/URL de proyecto Stitch/i)).toBeDisabled();
      expect(screen.getByLabelText('Modo de aprobación de artefactos')).toBeDisabled();
      expect(screen.getByLabelText('Modo de cierre de dependencias entre Historias')).toBeDisabled();
      expect(screen.getByLabelText('Canal o Chat ID de Telegram')).toBeDisabled();
      expect(screen.getByLabelText('Bot Token (Telegram Bot API)')).toBeDisabled();
      expect(screen.getByTestId('tg-bot-token-masked-preview')).toHaveTextContent('7194••••mX2p');
    },
  );

  it('allows full editing for is_system_admin and case-insensitive OWNER membership', async () => {
    globalThis.fetch = mockStandardRoutes({
      profile: makeProfile({ isAdmin: true }),
    }) as typeof fetch;

    const { container, unmount } = renderSettingsRoute();
    await screen.findByLabelText('Nombre del proyecto');
    expect(container.querySelector('[data-container="settings-readonly-banner"]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Probar envío' })).toBeEnabled();
    unmount();

    globalThis.fetch = mockStandardRoutes({
      profile: makeProfile({ role: 'OWNER', key: 'npf', isAdmin: false }),
    }) as typeof fetch;
    const second = renderSettingsRoute();
    await screen.findByLabelText('Nombre del proyecto');
    expect(second.container.querySelector('[data-container="settings-readonly-banner"]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeEnabled();
  });

  it('fails closed while GET /users/me is loading or returns an error', async () => {
    let resolveProfile: ((res: Response) => void) | null = null;
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/users/me')) {
        return new Promise<Response>((resolve) => {
          resolveProfile = resolve;
        });
      }
      if (url.endsWith('/projects/NPF/settings')) {
        return new Response(JSON.stringify(makeSettings()), { status: 200 });
      }
      return new Response(JSON.stringify(makeProject()), { status: 200 });
    }) as typeof fetch;

    const { container, unmount } = renderSettingsRoute();
    await screen.findByLabelText('Nombre del proyecto');
    expect(container.querySelector('[data-container="settings-readonly-banner"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Probar envío' })).toBeDisabled();
    resolveProfile!(new Response(JSON.stringify(makeProfile()), { status: 200 }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeEnabled();
    });
    unmount();

    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/users/me')) {
        return new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: 'fail' }), {
          status: 500,
        });
      }
      if (url.endsWith('/projects/NPF/settings')) {
        return new Response(JSON.stringify(makeSettings()), { status: 200 });
      }
      return new Response(JSON.stringify(makeProject()), { status: 200 });
    }) as typeof fetch;

    const second = renderSettingsRoute();
    await screen.findByLabelText('Nombre del proyecto');
    expect(second.container.querySelector('[data-container="settings-readonly-banner"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Probar envío' })).toBeDisabled();
    expect(screen.getByLabelText('Modo de aprobación de artefactos')).toBeDisabled();
    expect(screen.getByLabelText('Modo de cierre de dependencias entre Historias')).toBeDisabled();
  });

  it('loads persisted dependency_closure_mode, omits when unchanged, updates DONE_ONLY/INCLUDE_IN_REVIEW without null, handles legacy fallback, and blocks ARCHIVED', async () => {
    const user = userEvent.setup();
    const fetchMock = mockStandardRoutes({
      settings: makeSettings({ dependency_closure_mode: 'INCLUDE_IN_REVIEW' }),
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { container, unmount } = renderSettingsRoute();
    const openspecCard = await waitFor(() => {
      const el = container.querySelector('[data-container="settings-openspec-card"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });

    const closureSelect = within(openspecCard).getByLabelText(
      'Modo de cierre de dependencias entre Historias',
    ) as HTMLSelectElement;
    expect(closureSelect.id).toBe('dependency-closure-mode');
    expect(closureSelect.name).toBe('dependency_closure_mode');
    expect(closureSelect.value).toBe('INCLUDE_IN_REVIEW');
    expect(within(openspecCard).getByText(/story_dependencies/i)).toBeInTheDocument();
    expect(within(openspecCard).getByText(/No afecta a change_dependencies/i)).toBeInTheDocument();

    // Unchanged field omitted when editing only default_branch
    const branchInput = screen.getByLabelText('Rama principal por defecto');
    await user.clear(branchInput);
    await user.type(branchInput, 'develop');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => {
      expect(screen.getByText('Cambios guardados')).toBeInTheDocument();
    });
    const firstPatch = fetchMock.mock.calls.filter(
      ([url, init]) => String(url).endsWith('/projects/NPF/settings') && init?.method === 'PATCH',
    )[0];
    const firstBody = JSON.parse(String(firstPatch[1]?.body)) as Record<string, unknown>;
    expect(firstBody).toEqual({ default_branch: 'develop' });
    expect(firstBody).not.toHaveProperty('dependency_closure_mode');

    // Update INCLUDE_IN_REVIEW -> DONE_ONLY (non-null)
    await user.selectOptions(closureSelect, 'DONE_ONLY');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(
          ([url, init]) => String(url).endsWith('/projects/NPF/settings') && init?.method === 'PATCH',
        ),
      ).toHaveLength(2);
    });
    const secondPatch = fetchMock.mock.calls.filter(
      ([url, init]) => String(url).endsWith('/projects/NPF/settings') && init?.method === 'PATCH',
    )[1];
    expect(JSON.parse(String(secondPatch[1]?.body))).toEqual({
      dependency_closure_mode: 'DONE_ONLY',
    });
    expect(closureSelect.value).toBe('DONE_ONLY');

    // Update DONE_ONLY -> INCLUDE_IN_REVIEW (non-null)
    await user.selectOptions(closureSelect, 'INCLUDE_IN_REVIEW');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(
          ([url, init]) => String(url).endsWith('/projects/NPF/settings') && init?.method === 'PATCH',
        ),
      ).toHaveLength(3);
    });
    const thirdPatch = fetchMock.mock.calls.filter(
      ([url, init]) => String(url).endsWith('/projects/NPF/settings') && init?.method === 'PATCH',
    )[2];
    expect(JSON.parse(String(thirdPatch[1]?.body))).toEqual({
      dependency_closure_mode: 'INCLUDE_IN_REVIEW',
    });
    unmount();

    // Legacy response omitting dependency_closure_mode defaults safely to DONE_ONLY
    const legacySettings = makeSettings() as unknown as Record<string, unknown>;
    delete legacySettings.dependency_closure_mode;
    globalThis.fetch = mockStandardRoutes({
      settings: legacySettings as unknown as ProjectSettingsResponse,
    }) as typeof fetch;
    const legacyView = renderSettingsRoute();
    const fallbackSelect = (await screen.findByLabelText(
      'Modo de cierre de dependencias entre Historias',
    )) as HTMLSelectElement;
    expect(fallbackSelect.value).toBe('DONE_ONLY');
    legacyView.unmount();

    // ARCHIVED project disables #dependency-closure-mode even for OWNER
    const archivedFetch = mockStandardRoutes({
      project: makeProject({ status: 'ARCHIVED' }),
      profile: makeProfile({ role: 'OWNER' }),
    });
    globalThis.fetch = archivedFetch as typeof fetch;
    renderSettingsRoute();
    const archivedSelect = (await screen.findByLabelText(
      'Modo de cierre de dependencias entre Historias',
    )) as HTMLSelectElement;
    expect(archivedSelect).toBeDisabled();
    expect(
      screen.getByText(/Proyecto archivado en modo solo lectura: esta política no puede modificarse/i),
    ).toBeInTheDocument();
    expect(archivedFetch.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
  });

  it('loads persisted approval_mode, omits when unchanged, updates HUMAN/REVIEWER_AGENT/AUTO_POLICY, and falls back when omitted', async () => {
    const user = userEvent.setup();
    const fetchMock = mockStandardRoutes({
      settings: makeSettings({ approval_mode: 'HUMAN' }),
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { container, unmount } = renderSettingsRoute();
    const openspecCard = await waitFor(() => {
      const el = container.querySelector('[data-container="settings-openspec-card"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });

    const approvalSelect = within(openspecCard).getByLabelText(
      'Modo de aprobación de artefactos',
    ) as HTMLSelectElement;
    expect(approvalSelect.id).toBe('approval-mode');
    expect(approvalSelect.name).toBe('approval_mode');
    expect(approvalSelect.value).toBe('HUMAN');
    expect(within(openspecCard).getByText(/revisión manual desde la consola web/i)).toBeInTheDocument();

    // Edit only default_branch -> approval_mode omitted from PATCH
    const branchInput = screen.getByLabelText('Rama principal por defecto');
    await user.clear(branchInput);
    await user.type(branchInput, 'release');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => {
      expect(screen.getByText('Cambios guardados')).toBeInTheDocument();
    });
    const firstPatch = fetchMock.mock.calls.filter(
      ([url, init]) => String(url).endsWith('/projects/NPF/settings') && init?.method === 'PATCH',
    )[0];
    const firstBody = JSON.parse(String(firstPatch[1]?.body)) as Record<string, unknown>;
    expect(firstBody).toEqual({ default_branch: 'release' });
    expect(firstBody).not.toHaveProperty('approval_mode');

    // Update HUMAN -> AUTO_POLICY
    await user.selectOptions(approvalSelect, 'AUTO_POLICY');
    expect(within(openspecCard).getByText(/políticas verificadas/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(
          ([url, init]) => String(url).endsWith('/projects/NPF/settings') && init?.method === 'PATCH',
        ),
      ).toHaveLength(2);
    });
    const secondPatch = fetchMock.mock.calls.filter(
      ([url, init]) => String(url).endsWith('/projects/NPF/settings') && init?.method === 'PATCH',
    )[1];
    expect(JSON.parse(String(secondPatch[1]?.body))).toEqual({ approval_mode: 'AUTO_POLICY' });
    expect(approvalSelect.value).toBe('AUTO_POLICY');

    // Update AUTO_POLICY -> REVIEWER_AGENT
    await user.selectOptions(approvalSelect, 'REVIEWER_AGENT');
    expect(
      within(openspecCard).getByText(/permite revisión automática trazable por agente revisor/i),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(
          ([url, init]) => String(url).endsWith('/projects/NPF/settings') && init?.method === 'PATCH',
        ),
      ).toHaveLength(3);
    });
    const thirdPatch = fetchMock.mock.calls.filter(
      ([url, init]) => String(url).endsWith('/projects/NPF/settings') && init?.method === 'PATCH',
    )[2];
    expect(JSON.parse(String(thirdPatch[1]?.body))).toEqual({ approval_mode: 'REVIEWER_AGENT' });
    expect(approvalSelect.value).toBe('REVIEWER_AGENT');
    unmount();

    // Legacy response omitting approval_mode defaults safely to REVIEWER_AGENT
    const legacySettings = makeSettings() as unknown as Record<string, unknown>;
    delete legacySettings.approval_mode;
    globalThis.fetch = mockStandardRoutes({
      settings: legacySettings as unknown as ProjectSettingsResponse,
    }) as typeof fetch;

    renderSettingsRoute();
    const fallbackSelect = (await screen.findByLabelText(
      'Modo de aprobación de artefactos',
    )) as HTMLSelectElement;
    expect(fallbackSelect.value).toBe('REVIEWER_AGENT');
  });

  it('manages per-repository Stitch links in settings-stitch-repositories-card preserving legacy #proj-stitch', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const fetchMock = mockStandardRoutes({
      project: makeProject({
        stitch_project_url: 'https://stitch.withgoogle.com/projects/17060361252442863318',
      }),
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { container } = renderSettingsRoute();
    const stitchCard = await waitFor(() => {
      const el = container.querySelector('[data-container="settings-stitch-repositories-card"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });

    // Shows linked/unlinked WEB repos, omits SERVICE without Stitch
    expect(await within(stitchCard).findByText('npf-web-admin')).toBeInTheDocument();
    expect(within(stitchCard).getByText('npf-web-portal')).toBeInTheDocument();
    expect(within(stitchCard).queryByText('npf-svc-core-manager')).not.toBeInTheDocument();
    expect(within(stitchCard).getByText('1 de 2 apps WEB vinculadas')).toBeInTheDocument();
    expect(within(stitchCard).getByText(/projects\.stitch_project_url/)).toBeInTheDocument();

    // Safe Abrir link does not collide with legacy "Abrir en Stitch" in settings-general-card
    const generalCard = container.querySelector('[data-container="settings-general-card"]') as HTMLElement;
    expect(within(generalCard).getByRole('link', { name: 'Abrir en Stitch' })).toHaveAttribute(
      'href',
      'https://stitch.withgoogle.com/projects/17060361252442863318',
    );
    expect(
      within(stitchCard).getByRole('link', { name: 'Abrir npf-web-admin en Stitch' }),
    ).toHaveAttribute('rel', 'noopener noreferrer');

    // Copy ID
    await user.click(within(stitchCard).getByRole('button', { name: 'Copiar Stitch ID de npf-web-admin' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('3433082274676256234'));

    // Link unlinked portal repo
    const portalInput = within(stitchCard).getByLabelText('Stitch Project ID de npf-web-portal');
    fireEvent.change(portalInput, { target: { value: 'projects/8842109351742091102' } });
    await user.click(within(stitchCard).getByRole('button', { name: 'Vincular' }));
    await waitFor(() => {
      expect(within(stitchCard).getByText('2 de 2 apps WEB vinculadas')).toBeInTheDocument();
    });
    const linkCall = fetchMock.mock.calls.find(
      ([u, i]) => String(u).endsWith('/projects/NPF/repositories/npf-web-portal') && i?.method === 'PATCH',
    );
    expect(JSON.parse(String(linkCall![1]?.body))).toEqual({
      stitch_project_id: '8842109351742091102',
    });

    // Unlink admin repo sends explicit null
    await user.click(within(stitchCard).getAllByRole('button', { name: 'Desvincular' })[0]);
    await waitFor(() => {
      expect(within(stitchCard).getByText('1 de 2 apps WEB vinculadas')).toBeInTheDocument();
    });
    const unlinkCall = fetchMock.mock.calls.find(
      ([u, i]) => String(u).endsWith('/projects/NPF/repositories/npf-web-admin') && i?.method === 'PATCH',
    );
    expect(JSON.parse(String(unlinkCall![1]?.body))).toEqual({
      stitch_project_id: null,
    });
  });

  it('blocks settings-stitch-repositories-card for ARCHIVED and non-OWNER and handles empty/error repository states', async () => {
    // 1. ARCHIVED project blocks Stitch editing even for OWNER (0 PATCH)
    const archivedFetch = mockStandardRoutes({
      project: makeProject({ status: 'ARCHIVED' }),
      profile: makeProfile({ role: 'OWNER' }),
    });
    globalThis.fetch = archivedFetch as typeof fetch;
    const v1 = renderSettingsRoute();
    const card1 = (await waitFor(() => {
      const el = v1.container.querySelector('[data-container="settings-stitch-repositories-card"]');
      expect(el).not.toBeNull();
      return el!;
    })) as HTMLElement;
    expect(await within(card1).findByLabelText('Stitch Project ID de npf-web-admin')).toBeDisabled();
    expect(within(card1).getByLabelText('Stitch Project ID de npf-web-portal')).toBeDisabled();
    expect(within(card1).getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(within(card1).getByRole('button', { name: 'Vincular' })).toBeDisabled();
    expect(within(card1).getByRole('button', { name: 'Desvincular' })).toBeDisabled();
    expect(within(card1).getByText(/Proyecto archivado en modo solo lectura/i)).toBeInTheDocument();
    expect(archivedFetch.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
    v1.unmount();

    // 1b. Non-OWNER role (DEVELOPER, non-admin) on ACTIVE project fails closed (0 PATCH)
    const nonOwnerFetch = mockStandardRoutes({
      project: makeProject({ status: 'ACTIVE' }),
      profile: makeProfile({ role: 'DEVELOPER', isAdmin: false }),
    });
    globalThis.fetch = nonOwnerFetch as typeof fetch;
    const vNonOwner = renderSettingsRoute();
    const cardNonOwner = (await waitFor(() => {
      const el = vNonOwner.container.querySelector(
        '[data-container="settings-stitch-repositories-card"]',
      );
      expect(el).not.toBeNull();
      return el!;
    })) as HTMLElement;
    expect(
      await within(cardNonOwner).findByLabelText('Stitch Project ID de npf-web-admin'),
    ).toBeDisabled();
    expect(within(cardNonOwner).getByLabelText('Stitch Project ID de npf-web-portal')).toBeDisabled();
    expect(within(cardNonOwner).getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(within(cardNonOwner).getByRole('button', { name: 'Vincular' })).toBeDisabled();
    expect(within(cardNonOwner).getByRole('button', { name: 'Desvincular' })).toBeDisabled();
    fireEvent.click(within(cardNonOwner).getByRole('button', { name: 'Guardar' }));
    fireEvent.click(within(cardNonOwner).getByRole('button', { name: 'Vincular' }));
    fireEvent.click(within(cardNonOwner).getByRole('button', { name: 'Desvincular' }));
    expect(nonOwnerFetch.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
    vNonOwner.unmount();

    // 1c. GET /api/v1/users/me failure fails closed (0 PATCH)
    const profileErrFetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/users/me')) {
        return new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: 'fail' }), {
          status: 500,
        });
      }
      if (url.endsWith('/projects/NPF/repositories')) {
        return new Response(JSON.stringify(makeDefaultRepositories()), { status: 200 });
      }
      if (url.endsWith('/projects/NPF/settings')) {
        return new Response(JSON.stringify(makeSettings()), { status: 200 });
      }
      return new Response(JSON.stringify(makeProject({ status: 'ACTIVE' })), { status: 200 });
    });
    globalThis.fetch = profileErrFetch as typeof fetch;
    const vProfileErr = renderSettingsRoute();
    const cardProfileErr = (await waitFor(() => {
      const el = vProfileErr.container.querySelector(
        '[data-container="settings-stitch-repositories-card"]',
      );
      expect(el).not.toBeNull();
      return el!;
    })) as HTMLElement;
    expect(
      await within(cardProfileErr).findByLabelText('Stitch Project ID de npf-web-admin'),
    ).toBeDisabled();
    expect(
      within(cardProfileErr).getByLabelText('Stitch Project ID de npf-web-portal'),
    ).toBeDisabled();
    expect(within(cardProfileErr).getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(within(cardProfileErr).getByRole('button', { name: 'Vincular' })).toBeDisabled();
    expect(within(cardProfileErr).getByRole('button', { name: 'Desvincular' })).toBeDisabled();
    fireEvent.click(within(cardProfileErr).getByRole('button', { name: 'Guardar' }));
    fireEvent.click(within(cardProfileErr).getByRole('button', { name: 'Vincular' }));
    fireEvent.click(within(cardProfileErr).getByRole('button', { name: 'Desvincular' }));
    expect(profileErrFetch.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
    vProfileErr.unmount();

    // 2. Empty state when 0 WEB/Stitch repos
    globalThis.fetch = mockStandardRoutes({
      repositories: [makeDefaultRepositories()[2]],
    }) as typeof fetch;
    const v2 = renderSettingsRoute();
    const card2 = (await waitFor(() => {
      const el = v2.container.querySelector('[data-container="settings-stitch-repositories-card"]');
      expect(el).not.toBeNull();
      return el!;
    })) as HTMLElement;
    expect(
      await within(card2).findByText(/No hay repositorios WEB ni con vínculo Stitch registrados/i),
    ).toBeInTheDocument();
    expect(within(card2).getByRole('link', { name: /Ir al Mapa de Repositorios/i })).toHaveAttribute(
      'href',
      '/projects/NPF/repositories',
    );
    v2.unmount();

    // 3. Error state with Reintentar
    let failRepos = true;
    globalThis.fetch = mockStandardRoutes({
      onGetRepositories: () =>
        failRepos
          ? new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: 'boom' }), { status: 500 })
          : new Response(JSON.stringify(makeDefaultRepositories()), { status: 200 }),
    }) as typeof fetch;
    const v3 = renderSettingsRoute();
    const card3 = (await waitFor(() => {
      const el = v3.container.querySelector('[data-container="settings-stitch-repositories-card"]');
      expect(el).not.toBeNull();
      return el!;
    })) as HTMLElement;
    expect(await within(card3).findByRole('alert')).toHaveTextContent(/No se pudo cargar/i);
    failRepos = false;
    fireEvent.click(within(card3).getByRole('button', { name: 'Reintentar' }));
    expect(await within(card3).findByText('npf-web-admin')).toBeInTheDocument();
  });
});
