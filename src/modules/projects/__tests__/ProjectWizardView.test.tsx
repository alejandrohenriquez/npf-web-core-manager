import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../auth/AuthContext';
import { authStorage } from '../../../services/authStorage';
import {
  AuthTokenResponse,
  ConstitutionTemplateResponse,
  ProjectBootstrapResponse,
  WatcherSyncStatus,
} from '../../../types';
import { ProjectWizardView } from '../ProjectWizardView';

function makeAuthResponse(isSystemAdmin = true): AuthTokenResponse {
  return {
    access_token: 'access-wizard',
    refresh_token: 'refresh-wizard',
    token_type: 'bearer',
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    refresh_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    user: {
      id: 'user-1',
      username: 'atorres',
      email: 'atorres@example.com',
      full_name: 'Andrea Torres',
      primary_role: isSystemAdmin ? 'ADMIN' : 'DEVELOPER',
      timezone: 'America/Santiago',
      is_active: true,
      is_system_admin: isSystemAdmin,
    },
  };
}

const TEMPLATES: ConstitutionTemplateResponse[] = [
  {
    id: 'microservices-event-driven',
    name: 'Microservicios Event-Driven',
    description: 'Arquitectura distribuida orientada a eventos.',
    is_default: false,
    recommended_repo_types: ['DOC', 'INFRA', 'SERVICE', 'BFF', 'WEB', 'LIB'],
    default_rules: [
      {
        id: 'A1',
        category: 'A',
        title: 'Servicios autónomos',
        description: 'Sin compartir tablas.',
      },
    ],
    default_policies: {
      default_branch: 'main',
      openapi_ci_validation_mode: 'strict',
      webhook_retry_policy: 'dlq',
      block_applying_on_open_questions: true,
      verify_test_coverage_before_verifying: true,
      min_openspec_coverage_pct: 85,
      block_merge_on_open_questions: true,
    },
    markdown_template: '# Microservicios',
  },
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
        description: 'Glosario compartido.',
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
    markdown_template: '# API-First',
  },
  {
    id: 'monorepo-full-stack',
    name: 'Monorepo Full-Stack',
    description: 'Configuración ágil para equipos full-stack.',
    is_default: false,
    recommended_repo_types: ['DOC', 'INFRA', 'SERVICE', 'WEB'],
    default_rules: [],
    default_policies: {
      default_branch: 'main',
      openapi_ci_validation_mode: 'contract_only',
      webhook_retry_policy: 'exponential',
      block_applying_on_open_questions: true,
      verify_test_coverage_before_verifying: false,
      min_openspec_coverage_pct: 75,
      block_merge_on_open_questions: false,
    },
    markdown_template: '# Monorepo',
  },
];

function makeBootstrapResponse(
  status: WatcherSyncStatus = 'SYNCED',
  key = 'PBC',
  message = 'Estado reportado por watcher',
): ProjectBootstrapResponse {
  return {
    project: {
      id: 'proj-pbc',
      key,
      name: 'Plataforma Billing Core',
      workspace_path: '/workspace/billing-core',
      stitch_project_url: 'https://stitch.withgoogle.com/projects/12345',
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
      project_key: key,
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
      status,
      watcher_url_configured: status !== 'NOT_CONFIGURED',
      project_registered: status === 'SYNCED',
      repositories_synced: status === 'SYNCED' ? 1 : null,
      message,
      checked_at: '2026-12-24T00:00:00Z',
    },
  };
}

function renderWizard(isSystemAdmin = true) {
  authStorage.saveTokenResponse(makeAuthResponse(isSystemAdmin), true);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/projects/new']}>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<div>Dashboard Home</div>} />
            <Route path="/projects/new" element={<ProjectWizardView />} />
            <Route path="/projects/:projectKey" element={<div>Cockpit Route</div>} />
            <Route path="/projects/:projectKey/settings" element={<div>Settings Route</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );

  return { ...view, queryClient, invalidateSpy };
}

describe('ProjectWizardView', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('denies access to non-admin users navigating directly to /projects/new without fetching templates or posting', async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as typeof fetch;

    const { container } = renderWizard(false);

    expect(container.querySelector('[data-container="wizard-view"]')).not.toBeNull();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/acceso restringido/i);
    expect(within(alert).getByRole('link', { name: /volver al dashboard/i })).toHaveAttribute(
      'href',
      '/',
    );
    expect(container.querySelector('[data-container="wizard-step-identity"]')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('validates all 4 steps, enforces client-only pre-bootstrap repo verification, submits exact bootstrap payload without empty telegram_chat_id, and exposes all data-containers', async () => {
    const user = userEvent.setup();
    let resolveBootstrap: ((res: Response) => void) | null = null;
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/constitution-templates')) {
        return new Response(JSON.stringify(TEMPLATES), { status: 200 });
      }
      if (url.endsWith('/projects/bootstrap') && init?.method === 'POST') {
        return new Promise<Response>((resolve) => {
          resolveBootstrap = resolve;
        });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { container, invalidateSpy } = renderWizard(true);

    // Verify Step 1 containers
    expect(container.querySelector('[data-container="wizard-view"]')).not.toBeNull();
    expect(container.querySelector('[data-container="wizard-header"]')).not.toBeNull();
    expect(container.querySelector('[data-container="wizard-stepper"]')).not.toBeNull();
    expect(container.querySelector('[data-container="wizard-step-identity"]')).not.toBeNull();
    expect(container.querySelector('[data-container="wizard-footer"]')).not.toBeNull();
    expect(screen.getByText('Paso 1 de 4')).toBeInTheDocument();

    // Invalid Step 1 attempt
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(container.querySelector('[data-container="wizard-error-banner"]')).not.toBeNull();
    expect(screen.getByText(/El nombre del proyecto es obligatorio/)).toBeInTheDocument();
    expect(screen.getByText(/La clave del proyecto es obligatoria/)).toBeInTheDocument();

    // Invalid key and Stitch URL
    fireEvent.change(screen.getByLabelText('Nombre del Proyecto'), {
      target: { value: 'Plataforma Billing Core' },
    });
    fireEvent.change(screen.getByLabelText('Prefijo (Clave)'), { target: { value: '1BAD' } });
    fireEvent.change(screen.getByLabelText(/URL de proyecto Stitch/i), {
      target: { value: 'https://user:pass@stitch.example/p' },
    });
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(screen.getByText(/iniciar con letra mayúscula/)).toBeInTheDocument();
    expect(screen.getByText(/credenciales embebidas/i)).toBeInTheDocument();
    expect(container.querySelector('[data-container="wizard-step-identity"]')).not.toBeNull();

    // Fix Step 1 (keep telegram blank to verify null rather than "")
    fireEvent.change(screen.getByLabelText('Prefijo (Clave)'), { target: { value: 'pbc' } });
    expect(container.querySelector('#proj-code-preview')).toHaveTextContent('PBC');
    fireEvent.change(screen.getByLabelText(/Ruta de Workspace/i), {
      target: { value: '/workspace/billing-core' },
    });
    fireEvent.change(screen.getByLabelText(/URL de proyecto Stitch/i), {
      target: { value: '  https://stitch.withgoogle.com/projects/12345  ' },
    });
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));

    // Step 2: Repositories
    expect(container.querySelector('[data-container="wizard-step-repositories"]')).not.toBeNull();
    expect(screen.getByText('Paso 2 de 4')).toBeInTheDocument();
    expect(screen.getByText(/\/projects\/PBC\/settings/)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/Token de repositorio activo/i);
    expect(container.textContent).not.toMatch(/\bVerificado\b/);

    fireEvent.change(screen.getByLabelText(/Organización de GitHub/i), {
      target: { value: 'od-org' },
    });

    // Add valid repository
    fireEvent.change(screen.getByLabelText('Repositorio'), {
      target: { value: 'od-org/pbc-api-gateway' },
    });
    await user.selectOptions(screen.getByLabelText('Tipo de repositorio'), 'SERVICE');
    await user.click(screen.getByRole('button', { name: 'Agregar' }));
    const repoList = container.querySelector('#repo-list') as HTMLElement;
    expect(within(repoList).getByText('od-org/pbc-api-gateway')).toBeInTheDocument();
    expect(within(repoList).getByText('Pendiente de verificación')).toBeInTheDocument();

    // Reject case-insensitive duplicate
    fireEvent.change(screen.getByLabelText('Repositorio'), {
      target: { value: 'OD-ORG/PBC-API-GATEWAY' },
    });
    await user.click(screen.getByRole('button', { name: 'Agregar' }));
    expect(screen.getByText(/sin distinguir mayúsculas\/minúsculas/i)).toBeInTheDocument();

    // Verify no fake HTTP verify-repository call was triggered
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('verify-repository'))).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Siguiente' }));

    // Step 3: OpenSpec templates
    expect(container.querySelector('[data-container="wizard-step-openspec"]')).not.toBeNull();
    await waitFor(() => {
      expect(screen.getByText('API-First OpenSpec')).toBeInTheDocument();
    });
    expect(container.querySelector('#coverage-val')).toHaveTextContent('80%');

    // Switch to microservices-event-driven -> 85%
    await user.click(screen.getByText('Microservicios Event-Driven'));
    expect(container.querySelector('#coverage-val')).toHaveTextContent('85%');

    // Switch to monorepo-full-stack -> 75% and block_merge false
    await user.click(screen.getByText('Monorepo Full-Stack'));
    expect(container.querySelector('#coverage-val')).toHaveTextContent('75%');
    expect(screen.getByLabelText(/Bloquear merge con preguntas abiertas/i)).not.toBeChecked();

    // Switch back to api-first-openspec and customize coverage to 82
    await user.click(screen.getByText('API-First OpenSpec'));
    expect(container.querySelector('#coverage-val')).toHaveTextContent('80%');
    fireEvent.change(container.querySelector('#coverage-range') as HTMLInputElement, {
      target: { value: '82' },
    });
    expect(container.querySelector('#coverage-val')).toHaveTextContent('82%');

    await user.click(screen.getByRole('button', { name: 'Siguiente' }));

    // Step 4: Review & Atomic Bootstrap
    expect(container.querySelector('[data-container="wizard-step-review"]')).not.toBeNull();
    expect(container.querySelector('#review-code')).toHaveTextContent('PBC');
    expect(container.querySelector('#review-name')).toHaveTextContent('Plataforma Billing Core');
    expect(container.querySelector('#review-path')).toHaveTextContent('/workspace/billing-core');
    expect(container.querySelector('#review-stitch')).toHaveTextContent(
      'https://stitch.withgoogle.com/projects/12345',
    );
    expect(container.querySelector('#review-telegram')).toHaveTextContent('Sin configurar');
    expect(container.querySelector('#review-repo-count')).toHaveTextContent('1');
    expect(container.querySelector('#review-gh-org')).toHaveTextContent('od-org');
    expect(container.querySelector('#review-coverage')).toHaveTextContent('82%');

    // Submit & verify double-submit prevention
    const submitBtn = screen.getByRole('button', { name: 'Crear Proyecto' });
    await user.click(submitBtn);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Creando/i })).toBeDisabled();
    });

    const bootstrapCalls = fetchMock.mock.calls.filter(([u]) =>
      String(u).endsWith('/projects/bootstrap'),
    );
    expect(bootstrapCalls).toHaveLength(1);
    expect(JSON.parse(String(bootstrapCalls[0][1]?.body))).toEqual({
      key: 'PBC',
      name: 'Plataforma Billing Core',
      description: null,
      workspace_path: '/workspace/billing-core',
      stitch_project_url: 'https://stitch.withgoogle.com/projects/12345',
      repositories: [
        {
          name: 'od-org/pbc-api-gateway',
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
        min_openspec_coverage_pct: 82,
        block_merge_on_open_questions: true,
      },
      trigger_watcher_sync: true,
    });

    resolveBootstrap!(
      new Response(JSON.stringify(makeBootstrapResponse('SYNCED', 'PBC', 'Sincronizado OK')), {
        status: 201,
      }),
    );

    const successBanner = await waitFor(() => {
      const el = container.querySelector('[data-container="wizard-success-banner"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(within(successBanner).getByText(/workspace sincronizado con npf-watcher/i)).toBeInTheDocument();
    expect(within(successBanner).getByRole('link', { name: /Abrir Cockpit/i })).toHaveAttribute(
      'href',
      '/projects/PBC',
    );
    expect(
      within(successBanner).getByRole('link', { name: /Configurar PAT y verificar repositorios/i }),
    ).toHaveAttribute('href', '/projects/PBC/settings');
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['projects'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['projects_summary'] });
  });

  it('allows advancing with 0 repositories and recovering when constitution-templates fails (Reintentar or continue with null)', async () => {
    const user = userEvent.setup();
    let failTemplates = true;
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/constitution-templates')) {
        if (failTemplates) {
          return new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: 'fail' }), {
            status: 500,
          });
        }
        return new Response(JSON.stringify(TEMPLATES), { status: 200 });
      }
      if (url.endsWith('/projects/bootstrap') && init?.method === 'POST') {
        return new Response(JSON.stringify(makeBootstrapResponse('SKIPPED', 'ZERO')), {
          status: 201,
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { container } = renderWizard(true);

    await user.type(screen.getByLabelText('Nombre del Proyecto'), 'Zero Repos Project');
    await user.type(screen.getByLabelText('Prefijo (Clave)'), 'ZERO');
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));

    // Advance with 0 repositories
    expect(container.querySelector('[data-container="wizard-step-repositories"]')).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));

    // Step 3 error banner with Reintentar and continuing with null template
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/no se pudieron cargar las plantillas/i);
    expect(screen.queryByText('API-First OpenSpec')).not.toBeInTheDocument();

    // Advance even when templates failed -> sends constitution_template: null
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(container.querySelector('[data-container="wizard-step-review"]')).not.toBeNull();
    expect(screen.getByText('Sin plantilla base')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Crear Proyecto' }));
    await waitFor(() => {
      expect(container.querySelector('[data-container="wizard-success-banner"]')).not.toBeNull();
    });
    const call = fetchMock.mock.calls.find(([u]) => String(u).endsWith('/projects/bootstrap'));
    expect(JSON.parse(String(call![1]?.body)).repositories).toEqual([]);
    expect(JSON.parse(String(call![1]?.body)).settings.constitution_template).toBeNull();

    // Verify retry also works cleanly on a fresh mount
    failTemplates = false;
    const retryView = renderWizard(true);
    await user.type(
      within(retryView.container).getByLabelText('Nombre del Proyecto'),
      'Retry Project',
    );
    await user.type(within(retryView.container).getByLabelText('Prefijo (Clave)'), 'RTRY');
    await user.click(within(retryView.container).getByRole('button', { name: 'Siguiente' }));
    await user.click(within(retryView.container).getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => {
      expect(within(retryView.container).getByText('API-First OpenSpec')).toBeInTheDocument();
    });
  });

  it.each([
    ['SYNCED', /workspace sincronizado con npf-watcher/i, 'status'],
    ['QUEUED', /sincronización en cola en npf-watcher/i, 'status'],
    ['SKIPPED', /sincronización inicial omitida/i, 'status'],
    ['NOT_CONFIGURED', /requiere revisión/i, 'alert'],
    ['WORKSPACE_NOT_FOUND', /requiere revisión/i, 'alert'],
    ['UNREACHABLE', /requiere revisión/i, 'alert'],
  ] as const)(
    'renders real watcher_sync status %s honestly without fabricating synced state',
    async (status, expectedRegex, expectedRole) => {
      const user = userEvent.setup();
      globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        if (String(input).endsWith('/constitution-templates')) {
          return new Response(JSON.stringify(TEMPLATES), { status: 200 });
        }
        return new Response(
          JSON.stringify(makeBootstrapResponse(status, 'SYNC', `Detalle ${status}`)),
          { status: 201 },
        );
      }) as typeof fetch;

      const { container } = renderWizard(true);

      await user.type(screen.getByLabelText('Nombre del Proyecto'), 'Sync Test');
      await user.type(screen.getByLabelText('Prefijo (Clave)'), 'SYNC');
      await user.click(screen.getByRole('button', { name: 'Siguiente' }));
      await user.click(screen.getByRole('button', { name: 'Siguiente' }));
      await waitFor(() => expect(screen.getByText('API-First OpenSpec')).toBeInTheDocument());
      await user.click(screen.getByRole('button', { name: 'Siguiente' }));
      await user.click(screen.getByRole('button', { name: 'Crear Proyecto' }));

      const banner = await waitFor(() => {
        const el = container.querySelector('[data-container="wizard-success-banner"]');
        expect(el).not.toBeNull();
        return el as HTMLElement;
      });
      expect(banner.getAttribute('role')).toBe(expectedRole);
      expect(banner).toHaveTextContent(expectedRegex);
      expect(banner).toHaveTextContent(`Detalle ${status}`);
      if (status !== 'SYNCED') {
        expect(banner.textContent).not.toMatch(/ya está sincronizado/i);
      }
    },
  );

  it('shows sanitized wizard-error-banner for 409, 422, 403, 503, and network errors while preserving entered values', async () => {
    const user = userEvent.setup();
    let attempt = 0;
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/constitution-templates')) {
        return new Response(JSON.stringify(TEMPLATES), { status: 200 });
      }
      attempt += 1;
      if (attempt === 1) {
        return new Response(
          JSON.stringify({ code: 'PROJECT_ALREADY_EXISTS', message: 'secret trace xyz' }),
          { status: 409 },
        );
      }
      if (attempt === 2) {
        return new Response(JSON.stringify({ code: 'VALIDATION_ERROR', message: 'bad payload' }), {
          status: 422,
        });
      }
      if (attempt === 3) {
        return new Response(JSON.stringify({ code: 'FORBIDDEN', message: 'no admin' }), {
          status: 403,
        });
      }
      if (attempt === 4) {
        return new Response(
          JSON.stringify({
            code: 'SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED',
            message: 'missing key secret',
          }),
          { status: 503 },
        );
      }
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;

    const { container } = renderWizard(true);

    await user.type(screen.getByLabelText('Nombre del Proyecto'), 'Error Case');
    await user.type(screen.getByLabelText('Prefijo (Clave)'), 'ERRC');
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => expect(screen.getByText('API-First OpenSpec')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));

    const submit = () => user.click(screen.getByRole('button', { name: 'Crear Proyecto' }));

    // 409
    await submit();
    await waitFor(() => {
      expect(container.querySelector('[data-container="wizard-error-banner"]')).toHaveTextContent(
        /Ya existe un proyecto registrado con la clave ERRC/i,
      );
    });
    expect(container.querySelector('[data-container="wizard-error-banner"]')).not.toHaveTextContent(
      /secret trace/i,
    );
    expect(container.querySelector('#review-name')).toHaveTextContent('Error Case');

    // 422
    await submit();
    await waitFor(() => {
      expect(container.querySelector('[data-container="wizard-error-banner"]')).toHaveTextContent(
        /Verifica los datos ingresados/i,
      );
    });

    // 403
    await submit();
    await waitFor(() => {
      expect(container.querySelector('[data-container="wizard-error-banner"]')).toHaveTextContent(
        /Administrador del Sistema/i,
      );
    });

    // 503
    await submit();
    await waitFor(() => {
      expect(container.querySelector('[data-container="wizard-error-banner"]')).toHaveTextContent(
        /NPF_SETTINGS_ENCRYPTION_KEY/i,
      );
    });

    // Network error
    await submit();
    await waitFor(() => {
      expect(container.querySelector('[data-container="wizard-error-banner"]')).toHaveTextContent(
        /No se pudo conectar con el servidor/i,
      );
    });
  });

  it('supports multiple WEB repositories with normalized stitch_project_id, preview links, draft clearing on type switch, and exact bootstrap payload', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/constitution-templates')) {
        return new Response(JSON.stringify(TEMPLATES), { status: 200 });
      }
      if (url.endsWith('/projects/bootstrap') && init?.method === 'POST') {
        return new Response(JSON.stringify(makeBootstrapResponse('SYNCED', 'MWP')), {
          status: 201,
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { container } = renderWizard(true);

    await user.type(screen.getByLabelText('Nombre del Proyecto'), 'Multi Web Project');
    await user.type(screen.getByLabelText('Prefijo (Clave)'), 'MWP');
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));

    // Selecting WEB reveals optional #new-repo-stitch-id
    expect(container.querySelector('#new-repo-stitch-id')).toBeNull();
    await user.selectOptions(screen.getByLabelText('Tipo de repositorio'), 'WEB');
    const stitchInput = container.querySelector('#new-repo-stitch-id') as HTMLInputElement;
    expect(stitchInput).not.toBeNull();

    // Invalid Stitch URL shows inline error and blocks Add
    fireEvent.change(screen.getByLabelText('Repositorio'), {
      target: { value: 'app-web-admin' },
    });
    fireEvent.change(stitchInput, {
      target: { value: 'https://stitch.withgoogle.com:443/projects/3433082274676256234' },
    });
    expect(container.querySelector('#new-repo-stitch-error')).toHaveTextContent(/puerto explícito/i);
    expect(screen.getByRole('button', { name: 'Agregar' })).toBeDisabled();

    // Switching WEB -> SERVICE clears Stitch draft and hides field
    await user.selectOptions(screen.getByLabelText('Tipo de repositorio'), 'SERVICE');
    expect(container.querySelector('#new-repo-stitch-id')).toBeNull();
    await user.selectOptions(screen.getByLabelText('Tipo de repositorio'), 'WEB');
    expect((container.querySelector('#new-repo-stitch-id') as HTMLInputElement).value).toBe('');

    // Add first WEB repo with full canonical URL
    fireEvent.change(container.querySelector('#new-repo-stitch-id') as HTMLInputElement, {
      target: { value: 'https://stitch.withgoogle.com/projects/3433082274676256234' },
    });
    expect(
      screen.getByRole('link', { name: 'https://stitch.withgoogle.com/projects/3433082274676256234' }),
    ).toHaveAttribute('rel', 'noopener noreferrer');
    await user.click(screen.getByRole('button', { name: 'Agregar' }));

    // Add second WEB repo with projects/<id>
    fireEvent.change(screen.getByLabelText('Repositorio'), {
      target: { value: 'app-web-portal' },
    });
    await user.selectOptions(screen.getByLabelText('Tipo de repositorio'), 'WEB');
    fireEvent.change(container.querySelector('#new-repo-stitch-id') as HTMLInputElement, {
      target: { value: 'projects/8842109351742091102' },
    });
    await user.click(screen.getByRole('button', { name: 'Agregar' }));

    // Add SERVICE repo without Stitch
    fireEvent.change(screen.getByLabelText('Repositorio'), {
      target: { value: 'app-svc-core' },
    });
    await user.click(screen.getByRole('button', { name: 'Agregar' }));

    const repoList = container.querySelector('#repo-list') as HTMLElement;
    expect(within(repoList).getByRole('link', { name: 'Abrir app-web-admin en Stitch' })).toHaveAttribute(
      'href',
      'https://stitch.withgoogle.com/projects/3433082274676256234',
    );
    expect(within(repoList).getByRole('link', { name: 'Abrir app-web-portal en Stitch' })).toHaveAttribute(
      'href',
      'https://stitch.withgoogle.com/projects/8842109351742091102',
    );
    expect(within(repoList).getByText('Sin Stitch')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => expect(screen.getByText('API-First OpenSpec')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));

    // Step 4 previews both safe Stitch links
    expect(screen.getByRole('link', { name: 'Vista previa Stitch de app-web-admin' })).toHaveAttribute(
      'href',
      'https://stitch.withgoogle.com/projects/3433082274676256234',
    );
    expect(screen.getByRole('link', { name: 'Vista previa Stitch de app-web-portal' })).toHaveAttribute(
      'href',
      'https://stitch.withgoogle.com/projects/8842109351742091102',
    );

    await user.click(screen.getByRole('button', { name: 'Crear Proyecto' }));
    await waitFor(() => {
      expect(container.querySelector('[data-container="wizard-success-banner"]')).not.toBeNull();
    });

    const bootstrapCall = fetchMock.mock.calls.find(([u]) =>
      String(u).endsWith('/projects/bootstrap'),
    );
    const body = JSON.parse(String(bootstrapCall![1]?.body)) as {
      repositories: Array<Record<string, unknown>>;
    };
    expect(body.repositories).toEqual([
      {
        name: 'app-web-admin',
        repo_type: 'WEB',
        repo_path: null,
        stitch_project_id: '3433082274676256234',
        specs_count: 0,
        specs_inventory: [],
      },
      {
        name: 'app-web-portal',
        repo_type: 'WEB',
        repo_path: null,
        stitch_project_id: '8842109351742091102',
        specs_count: 0,
        specs_inventory: [],
      },
      {
        name: 'app-svc-core',
        repo_type: 'SERVICE',
        repo_path: null,
        specs_count: 0,
        specs_inventory: [],
      },
    ]);
    expect(body.repositories[2]).not.toHaveProperty('stitch_project_id');
  });
});
