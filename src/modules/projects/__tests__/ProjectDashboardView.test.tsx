import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../auth/AuthContext';
import { authStorage } from '../../../services/authStorage';
import { AuthTokenResponse, PaginatedResponse, Project, ProjectsSummaryResponse } from '../../../types';
import { ProjectDashboardView } from '../ProjectDashboardView';

function makeAuthResponse(isSystemAdmin = true): AuthTokenResponse {
  return {
    access_token: 'access-dash',
    refresh_token: 'refresh-dash',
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

function makeSummary(overrides?: Partial<ProjectsSummaryResponse>): ProjectsSummaryResponse {
  return {
    total_projects_count: 3,
    active_projects_count: 2,
    connected_repositories_count: 7,
    synced_repositories_count: 6,
    open_questions_count: 4,
    blocking_questions_count: 2,
    stories_completed_count: 10,
    stories_total_count: 16,
    outdated_projects_count: 1,
    target_openspec_version: '2.4.1',
    last_sync_at: new Date(Date.now() - 30_000).toISOString(),
    watcher_status: 'ONLINE',
    watcher_last_heartbeat_at: new Date(Date.now() - 10_000).toISOString(),
    watcher_version: '0.1.0',
    ...overrides,
  };
}

function makeProject(overrides?: Partial<Project>): Project {
  return {
    id: 'proj-od',
    key: 'OD',
    name: 'OpenData',
    workspace_path: '/workspace/opendata',
    status: 'ACTIVE',
    story_sequence: 16,
    epic_sequence: 3,
    progress_pct: 75,
    ungrouped_changes_count: 2,
    open_questions_count: 1,
    repositories_count: 4,
    synced_repositories_count: 4,
    stories_completed_count: 12,
    stories_total_count: 16,
    openspec_version: '2.4.1',
    is_openspec_outdated: false,
    last_synced_at: new Date().toISOString(),
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  };
}

function makePage(items: Project[], overrides?: Partial<PaginatedResponse<Project>>): PaginatedResponse<Project> {
  return {
    items,
    total: items.length,
    limit: 50,
    offset: 0,
    ...overrides,
  };
}

function renderDashboard(isSystemAdmin = true) {
  authStorage.saveTokenResponse(makeAuthResponse(isSystemAdmin), true);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<ProjectDashboardView />} />
            <Route path="/questions" element={<div>Questions Page</div>} />
            <Route path="/projects/new" element={<div>Wizard Page</div>} />
            <Route path="/projects/:projectKey" element={<div>Cockpit Page</div>} />
            <Route path="/projects/:projectKey/kanban" element={<div>Kanban Page</div>} />
            <Route path="/projects/:projectKey/changes" element={<div>Changes Page</div>} />
            <Route path="/projects/:projectKey/settings" element={<div>Settings Page</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );

  return { ...view, queryClient };
}

describe('ProjectDashboardView', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('renders 4 KPIs from /projects/summary without calling /questions and exposes all 10 canonical data-containers', async () => {
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/projects/summary')) {
        return new Response(JSON.stringify(makeSummary()), { status: 200 });
      }
      if (url.includes('/projects')) {
        return new Response(JSON.stringify(makePage([makeProject()])), { status: 200 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { container } = renderDashboard(true);

    await waitFor(() => {
      expect(container.querySelector('[data-container="dashboard-kpi-questions"]')).not.toBeNull();
    });
    expect(container.querySelector('[data-container="project-card"]')).not.toBeNull();

    const expectedContainers = [
      'dashboard-view',
      'dashboard-header',
      'dashboard-kpis',
      'dashboard-kpi-questions',
      'dashboard-kpi-projects',
      'dashboard-kpi-openspec',
      'dashboard-kpi-sync',
      'dashboard-projects-section',
      'dashboard-projects-grid',
      'project-card',
    ];
    for (const name of expectedContainers) {
      expect(container.querySelector(`[data-container="${name}"]`)).not.toBeNull();
    }

    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/questions'))).toBe(false);

    const headerEl = container.querySelector('[data-container="dashboard-header"]') as HTMLElement;
    expect(within(headerEl).getByText(/7 REPOSITORIOS/)).toBeInTheDocument();
    expect(within(headerEl).getByRole('link', { name: /Ver 4 Preguntas/ })).toHaveAttribute('href', '/questions');

    const kpiQuestions = container.querySelector('[data-container="dashboard-kpi-questions"]') as HTMLElement;
    expect(within(kpiQuestions).getByText('4')).toBeInTheDocument();
    expect(within(kpiQuestions).getByText('2 bloqueantes')).toBeInTheDocument();
    expect(within(kpiQuestions).getByRole('link', { name: /Responder/ })).toHaveAttribute('href', '/questions');

    const kpiProjects = container.querySelector('[data-container="dashboard-kpi-projects"]') as HTMLElement;
    expect(within(kpiProjects).getByText(/de 3 · 7 repos/)).toBeInTheDocument();
    expect(within(kpiProjects).getByText(/10 \/ 16 historias/)).toBeInTheDocument();
    expect(within(kpiProjects).getByText(/6 en curso\/pendientes/)).toBeInTheDocument();

    const kpiOpenspec = container.querySelector('[data-container="dashboard-kpi-openspec"]') as HTMLElement;
    expect(within(kpiOpenspec).getByText('6 / 7')).toBeInTheDocument();
    expect(within(kpiOpenspec).getByText('1 desact.')).toBeInTheDocument();
    expect(within(kpiOpenspec).getByText(/v2\.4\.1/)).toBeInTheDocument();

    const kpiSync = container.querySelector('[data-container="dashboard-kpi-sync"]') as HTMLElement;
    expect(within(kpiSync).getByText('En línea')).toBeInTheDocument();
    expect(within(kpiSync).getByText(/watcher v0\.1\.0/)).toBeInTheDocument();
    expect(within(kpiSync).getByText(/CLI v2\.4\.1/)).toBeInTheDocument();
  });

  it('hides Responder CTA and Ver N Preguntas when open_questions_count is 0', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input).includes('/projects/summary')) {
        return new Response(
          JSON.stringify(
            makeSummary({
              open_questions_count: 0,
              blocking_questions_count: 0,
              outdated_projects_count: 0,
              openspec_version_status: 'UP_TO_DATE',
              up_to_date_projects_count: 3,
              partial_projects_count: 0,
              unknown_projects_count: 0,
            }),
          ),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify(makePage([])), { status: 200 });
    }) as typeof fetch;

    const { container } = renderDashboard(true);

    await waitFor(() => {
      expect(container.querySelector('[data-container="dashboard-kpi-questions"]')).not.toBeNull();
    });
    expect(screen.queryByRole('link', { name: /Responder/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Ver \d+ Pregunta/ })).not.toBeInTheDocument();
    expect(
      within(container.querySelector('[data-container="dashboard-kpi-openspec"]') as HTMLElement).getByText(
        'Al día',
      ),
    ).toBeInTheDocument();
  });

  it('renders PARTIAL and UNKNOWN openspec_version_status on summary KPI and all 4 project card states without unsupported query params', async () => {
    const projectUrls: string[] = [];
    const cards: Project[] = [
      makeProject({
        id: 'p-ok',
        key: 'UP',
        name: 'Up To Date',
        openspec_version: '2.4.2',
        openspec_version_status: 'UP_TO_DATE',
        openspec_up_to_date_repositories_count: 3,
        openspec_outdated_repositories_count: 0,
        openspec_unknown_repositories_count: 0,
      }),
      makeProject({
        id: 'p-out',
        key: 'OUT',
        name: 'Outdated Project',
        openspec_version: '2.3.0',
        is_openspec_outdated: true,
        openspec_version_status: 'OUTDATED',
        openspec_up_to_date_repositories_count: 1,
        openspec_outdated_repositories_count: 1,
        openspec_unknown_repositories_count: 0,
      }),
      makeProject({
        id: 'p-part',
        key: 'PART',
        name: 'Partial Project',
        openspec_version: '2.4.2',
        is_openspec_outdated: false,
        openspec_version_status: 'PARTIAL',
        openspec_up_to_date_repositories_count: 2,
        openspec_outdated_repositories_count: 0,
        openspec_unknown_repositories_count: 1,
      }),
      makeProject({
        id: 'p-unk',
        key: 'UNK',
        name: 'Unknown Project',
        openspec_version: null,
        is_openspec_outdated: false,
        openspec_version_status: 'UNKNOWN',
        openspec_up_to_date_repositories_count: 0,
        openspec_outdated_repositories_count: 0,
        openspec_unknown_repositories_count: 2,
      }),
    ];

    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/projects/summary')) {
        return new Response(
          JSON.stringify(
            makeSummary({
              target_openspec_version: '2.4.2',
              outdated_projects_count: 0,
              partial_projects_count: 1,
              unknown_projects_count: 2,
              up_to_date_projects_count: 1,
              openspec_version_status: 'PARTIAL',
              openspec_up_to_date_repositories_count: 6,
              openspec_outdated_repositories_count: 0,
              openspec_unknown_repositories_count: 3,
            }),
          ),
          { status: 200 },
        );
      }
      projectUrls.push(url);
      return new Response(JSON.stringify(makePage(cards)), { status: 200 });
    }) as typeof fetch;

    const { container } = renderDashboard(false);

    await waitFor(() => {
      expect(container.querySelectorAll('[data-container="project-card"]')).toHaveLength(4);
    });

    const kpiOpenspec = container.querySelector('[data-container="dashboard-kpi-openspec"]') as HTMLElement;
    const summaryBadge = kpiOpenspec.querySelector(
      '[data-container="openspec-version-status-badge"]',
    ) as HTMLElement;
    expect(summaryBadge).toHaveTextContent('Parcial');
    expect(summaryBadge.className).toContain('sky');
    expect(within(kpiOpenspec).getByText('1 parcial')).toBeInTheDocument();
    expect(within(kpiOpenspec).getByText('2 sin verif.')).toBeInTheDocument();
    expect(within(kpiOpenspec).queryByText('Al día')).not.toBeInTheDocument();

    const cardEls = Array.from(container.querySelectorAll('[data-container="project-card"]')) as HTMLElement[];
    const badges = cardEls.map(
      (el) => el.querySelector('[data-container="openspec-version-status-badge"]') as HTMLElement,
    );

    expect(badges[0]).toHaveTextContent('v2.4.2 · Al día');
    expect(badges[0].className).toContain('emerald');
    expect(badges[1]).toHaveTextContent('v2.3.0 · Desactualizado');
    expect(badges[1].className).toContain('amber');
    expect(badges[2]).toHaveTextContent('v2.4.2 · Parcial · 1 sin verif.');
    expect(badges[2].className).toContain('sky');
    expect(badges[2].getAttribute('title')).toMatch(/2 al día · 0 desact\. · 1 sin verif\. \(objetivo: v2\.4\.2\)/);
    expect(badges[3]).toHaveTextContent('Sin verificar');
    expect(badges[3].className).toContain('slate');

    // Never send unsupported openspec_version_status param to GET /api/v1/projects
    for (const url of projectUrls) {
      expect(new URL(url).searchParams.has('openspec_version_status')).toBe(false);
    }
  });

  it.each([
    ['ONLINE', 'En línea'],
    ['STALE', 'Sin pulso reciente'],
    ['OFFLINE', 'Desconectado'],
  ] as const)('renders watcher status %s as "%s" and tolerates null versions', async (status, label) => {
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input).includes('/projects/summary')) {
        return new Response(
          JSON.stringify(
            makeSummary({
              watcher_status: status,
              watcher_version: null,
              target_openspec_version: null,
              last_sync_at: null,
              watcher_last_heartbeat_at: null,
            }),
          ),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify(makePage([])), { status: 200 });
    }) as typeof fetch;

    const { container } = renderDashboard(true);

    await waitFor(() => {
      expect(container.querySelector('[data-container="dashboard-kpi-sync"]')).not.toBeNull();
    });
    const kpiSync = container.querySelector('[data-container="dashboard-kpi-sync"]') as HTMLElement;
    expect(within(kpiSync).getByText(label)).toBeInTheDocument();
    expect(within(kpiSync).getByText(/watcher — · CLI —/)).toBeInTheDocument();
    expect(within(kpiSync).getByText(/Sin sincronización/)).toBeInTheDocument();
  });

  it('renders ACTIVE, outdated, null-version, Organizar Historias, unestimated, and ARCHIVED cards without mock GitHub/Stitch links', async () => {
    const cards: Project[] = [
      makeProject({
        id: 'p1',
        key: 'OD',
        name: 'OpenData',
        workspace_path: '/workspace/opendata',
        status: 'ACTIVE',
        repositories_count: 4,
        synced_repositories_count: 4,
        stories_completed_count: 12,
        stories_total_count: 16,
        progress_pct: 75,
        openspec_version: '2.4.1',
        is_openspec_outdated: false,
        ungrouped_changes_count: 2,
        open_questions_count: 1,
      }),
      makeProject({
        id: 'p2',
        key: 'OLD',
        name: 'Legacy Outdated',
        repositories_count: 3,
        synced_repositories_count: 2,
        stories_completed_count: 0,
        stories_total_count: 3,
        progress_pct: null,
        openspec_version: '2.3.0',
        is_openspec_outdated: true,
        open_questions_count: 0,
        ungrouped_changes_count: 0,
      }),
      makeProject({
        id: 'p3',
        key: 'NEW',
        name: 'Fresh Import',
        stories_completed_count: 0,
        stories_total_count: 0,
        progress_pct: null,
        openspec_version: null,
        is_openspec_outdated: false,
        ungrouped_changes_count: 14,
        open_questions_count: 0,
      }),
      makeProject({
        id: 'p4',
        key: 'ARC',
        name: 'Archived Project',
        status: 'ARCHIVED',
        workspace_path: null,
        stories_completed_count: 2,
        stories_total_count: 2,
        progress_pct: 100,
        openspec_version: '2.4.1',
        is_openspec_outdated: false,
        open_questions_count: 0,
        ungrouped_changes_count: 0,
      }),
    ];

    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input).includes('/projects/summary')) {
        return new Response(JSON.stringify(makeSummary()), { status: 200 });
      }
      return new Response(JSON.stringify(makePage(cards)), { status: 200 });
    }) as typeof fetch;

    const { container } = renderDashboard(true);

    await waitFor(() => {
      expect(container.querySelectorAll('[data-container="project-card"]')).toHaveLength(4);
    });
    const cardEls = Array.from(container.querySelectorAll('[data-container="project-card"]')) as HTMLElement[];

    // ACTIVE card
    expect(within(cardEls[0]).getByText('ACTIVE')).toBeInTheDocument();
    expect(within(cardEls[0]).getByText('4 repositorios')).toBeInTheDocument();
    expect(within(cardEls[0]).getByText('12 / 16 (75%)')).toBeInTheDocument();
    expect(within(cardEls[0]).getByText('12 completadas · 4 en curso/pendientes')).toBeInTheDocument();
    expect(within(cardEls[0]).getByText('v2.4.1 · Al día')).toBeInTheDocument();
    expect(within(cardEls[0]).getByRole('link', { name: /1 pregunta pendiente/ })).toHaveAttribute(
      'href',
      '/questions?project=OD',
    );
    expect(within(cardEls[0]).getByRole('link', { name: 'Configurar OpenData' })).toHaveAttribute(
      'href',
      '/projects/OD/settings',
    );
    expect(within(cardEls[0]).getByRole('link', { name: 'Cockpit' })).toHaveAttribute('href', '/projects/OD');
    expect(within(cardEls[0]).getByRole('link', { name: 'Kanban' })).toHaveAttribute('href', '/projects/OD/kanban');
    expect(within(cardEls[0]).getByRole('link', { name: 'Changes' })).toHaveAttribute('href', '/projects/OD/changes');

    // Outdated + unestimated stories card
    expect(within(cardEls[1]).getByText('3 repositorios (2 sinc.)')).toBeInTheDocument();
    expect(within(cardEls[1]).getByText('0 / 3')).toBeInTheDocument();
    expect(within(cardEls[1]).getByText('Sin tareas estimadas')).toBeInTheDocument();
    expect(within(cardEls[1]).queryByText('Organizar Historias')).not.toBeInTheDocument();
    expect(within(cardEls[1]).getByText('v2.3.0 · Desactualizado')).toBeInTheDocument();

    // stories_total_count === 0 + null version card
    expect(within(cardEls[2]).getByText('Sin historias definidas')).toBeInTheDocument();
    expect(within(cardEls[2]).getByText(/14 changes en historial/)).toBeInTheDocument();
    expect(within(cardEls[2]).getByRole('link', { name: 'Organizar Historias' })).toHaveAttribute(
      'href',
      '/projects/NEW/changes',
    );
    expect(within(cardEls[2]).getByText('Sin verificar')).toBeInTheDocument();

    // ARCHIVED read-only card
    expect(within(cardEls[3]).getByText('ARCHIVED · Solo lectura')).toBeInTheDocument();
    expect(within(cardEls[3]).getByText('Workspace desvinculado')).toBeInTheDocument();
    expect(within(cardEls[3]).getByRole('link', { name: 'Cockpit' })).toHaveAttribute('href', '/projects/ARC');
    expect(within(cardEls[3]).getByRole('link', { name: 'Kanban' })).toHaveAttribute('href', '/projects/ARC/kanban');
    expect(within(cardEls[3]).getByRole('link', { name: 'Changes' })).toHaveAttribute('href', '/projects/ARC/changes');
    expect(within(cardEls[3]).getByRole('link', { name: 'Configurar Archived Project' })).toHaveAttribute(
      'href',
      '/projects/ARC/settings',
    );

    // No simulated external GitHub/Stitch links
    const links = Array.from(container.querySelectorAll('a'));
    expect(links.some((a) => /github\.com|stitch\.withgoogle\.com/i.test(a.getAttribute('href') || ''))).toBe(false);
  });

  it('supports debounced search, filter pills, and pagination over GET /api/v1/projects', async () => {
    const user = userEvent.setup();
    const projectUrls: string[] = [];

    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/projects/summary')) {
        return new Response(JSON.stringify(makeSummary()), { status: 200 });
      }
      projectUrls.push(url);
      const parsed = new URL(url);
      const offset = Number(parsed.searchParams.get('offset') || '0');
      return new Response(
        JSON.stringify(makePage([makeProject()], { total: 65, limit: 50, offset })),
        { status: 200 },
      );
    }) as typeof fetch;

    renderDashboard(false);

    await waitFor(() => {
      expect(screen.getByText('Mostrando 1–1 de 65 proyectos')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText('Buscar por clave, nombre o ruta...');
    expect(searchInput.getAttribute('placeholder')).not.toMatch(/stitch/i);

    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => {
      expect(projectUrls.some((u) => new URL(u).searchParams.get('offset') === '50')).toBe(true);
    });

    await user.click(screen.getByRole('button', { name: /OpenSpec desactualizado/ }));
    await waitFor(() => {
      expect(
        projectUrls.some((u) => {
          const s = new URL(u).searchParams;
          return s.get('openspec_outdated') === 'true' && s.get('offset') === '0';
        }),
      ).toBe(true);
    });

    await user.click(screen.getByRole('button', { name: 'Archivados' }));
    await waitFor(() => {
      expect(
        projectUrls.some((u) => {
          const s = new URL(u).searchParams;
          return s.get('status') === 'ARCHIVED' && s.get('offset') === '0';
        }),
      ).toBe(true);
    });

    await user.type(searchInput, 'npf');
    await waitFor(() => {
      expect(
        projectUrls.some((u) => {
          const s = new URL(u).searchParams;
          return s.get('q') === 'npf' && s.get('offset') === '0';
        }),
      ).toBe(true);
    });
  });

  it('enforces RBAC for is_system_admin and navigates Nuevo Proyecto / Registrar Nuevo Proyecto to /projects/new replacing new-project-dialog', async () => {
    const user = userEvent.setup();

    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/projects/summary')) {
        return new Response(JSON.stringify(makeSummary()), { status: 200 });
      }
      return new Response(JSON.stringify(makePage([makeProject()])), { status: 200 });
    }) as typeof fetch;

    // Non-admin user sees neither creation link nor dashed card
    const nonAdmin = renderDashboard(false);
    await waitFor(() => {
      expect(nonAdmin.container.querySelector('[data-container="project-card"]')).not.toBeNull();
    });
    expect(screen.queryByRole('link', { name: /Nuevo Proyecto/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Registrar Nuevo Proyecto/ })).not.toBeInTheDocument();
    expect(nonAdmin.container.querySelector('[data-container="new-project-dialog"]')).toBeNull();
    nonAdmin.unmount();

    // Admin user sees links to /projects/new and navigates there without opening new-project-dialog
    const admin = renderDashboard(true);
    await waitFor(() => {
      expect(admin.container.querySelector('[data-container="project-card"]')).not.toBeNull();
    });

    const newProjectLink = screen.getByRole('link', { name: 'Nuevo Proyecto' });
    expect(newProjectLink).toHaveAttribute('href', '/projects/new');
    const cardLink = screen.getByRole('link', { name: /Registrar Nuevo Proyecto/ });
    expect(cardLink).toHaveAttribute('href', '/projects/new');

    await user.click(newProjectLink);
    await waitFor(() => {
      expect(screen.getByText('Wizard Page')).toBeInTheDocument();
    });
    expect(admin.container.querySelector('[data-container="new-project-dialog"]')).toBeNull();
    admin.unmount();

    // Dashed card link also navigates to /projects/new
    renderDashboard(true);
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /Registrar Nuevo Proyecto/ })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('link', { name: /Registrar Nuevo Proyecto/ }));
    await waitFor(() => {
      expect(screen.getByText('Wizard Page')).toBeInTheDocument();
    });
  });

  it('shows loading skeletons preserving dashboard-header, distinguishes empty states, and handles independent errors with Reintentar', async () => {
    const user = userEvent.setup();

    // 1) Loading state
    globalThis.fetch = vi.fn().mockImplementation(() => new Promise(() => {})) as typeof fetch;
    const loadingView = renderDashboard(true);
    expect(loadingView.container.querySelector('[data-container="dashboard-header"]')).not.toBeNull();
    expect(loadingView.container.querySelector('[data-container="dashboard-kpis"][aria-busy="true"]')).not.toBeNull();
    expect(loadingView.container.querySelector('[data-container="dashboard-projects-grid"][aria-busy="true"]')).not.toBeNull();
    loadingView.unmount();

    // 2) Global empty state vs filtered empty state with Limpiar filtros
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input).includes('/projects/summary')) {
        return new Response(JSON.stringify(makeSummary({ total_projects_count: 0, active_projects_count: 0 })), {
          status: 200,
        });
      }
      return new Response(JSON.stringify(makePage([], { total: 0 })), { status: 200 });
    }) as typeof fetch;
    const emptyView = renderDashboard(true);
    await waitFor(() => {
      expect(screen.getByText('No tienes proyectos registrados aún.')).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: 'Archivados' }));
    await waitFor(() => {
      expect(screen.getByText('Ningún proyecto coincide con los filtros actuales')).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    await waitFor(() => {
      expect(screen.getByText('No tienes proyectos registrados aún.')).toBeInTheDocument();
    });
    emptyView.unmount();

    // 3) Independent error on summary while projects succeed, and retry works
    let failSummary = true;
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input).includes('/projects/summary')) {
        if (failSummary) {
          return new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: 'boom' }), { status: 500 });
        }
        return new Response(JSON.stringify(makeSummary()), { status: 200 });
      }
      return new Response(JSON.stringify(makePage([makeProject()])), { status: 200 });
    }) as typeof fetch;

    const summaryErrView = renderDashboard(true);
    await waitFor(() => {
      expect(summaryErrView.container.querySelector('[data-container="dashboard-kpis"] [role="alert"]') || summaryErrView.container.querySelector('[data-container="dashboard-kpis"][role="alert"]')).not.toBeNull();
    });
    expect(summaryErrView.container.querySelector('[data-container="project-card"]')).not.toBeNull();

    failSummary = false;
    await user.click(within(summaryErrView.container.querySelector('[data-container="dashboard-kpis"]') as HTMLElement).getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => {
      expect(summaryErrView.container.querySelector('[data-container="dashboard-kpi-sync"]')).not.toBeNull();
    });
    summaryErrView.unmount();

    // 4) Independent error on projects while summary succeeds, and retry works
    let failProjects = true;
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input).includes('/projects/summary')) {
        return new Response(JSON.stringify(makeSummary()), { status: 200 });
      }
      if (failProjects) {
        return new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: 'boom' }), { status: 500 });
      }
      return new Response(JSON.stringify(makePage([makeProject()])), { status: 200 });
    }) as typeof fetch;

    const projErrView = renderDashboard(true);
    await waitFor(() => {
      expect(projErrView.container.querySelector('[data-container="dashboard-kpi-sync"]')).not.toBeNull();
      expect(projErrView.container.querySelector('[data-container="dashboard-projects-section"] [role="alert"]')).not.toBeNull();
    });

    failProjects = false;
    await user.click(
      within(projErrView.container.querySelector('[data-container="dashboard-projects-section"]') as HTMLElement).getByRole(
        'button',
        { name: 'Reintentar' },
      ),
    );
    await waitFor(() => {
      expect(projErrView.container.querySelector('[data-container="project-card"]')).not.toBeNull();
    });
  });

  it('renders Stitch chips strictly from stitch_repositories, ignores legacy stitch_project_url, and rejects unsafe or credentialed URLs', async () => {
    const projects: Project[] = [
      makeProject({
        id: 'p-multi',
        key: 'P12NT',
        name: 'Proyecto 12NT',
        stitch_project_url: 'https://stitch.withgoogle.com/projects/legacy-should-not-render',
        stitch_repositories: [
          {
            repository_id: 'r1',
            repository_name: 'p12nt-web-admin',
            repo_type: 'WEB',
            stitch_project_id: '3433082274676256234',
            stitch_project_url: 'https://stitch.withgoogle.com/projects/3433082274676256234',
          },
          {
            repository_id: 'r2',
            repository_name: 'p12nt-web-portal',
            repo_type: 'WEB',
            stitch_project_id: '8842109351742091102',
            stitch_project_url: 'https://stitch.withgoogle.com/projects/8842109351742091102',
          },
          {
            repository_id: 'r3',
            repository_name: 'p12nt-web-js',
            repo_type: 'WEB',
            stitch_project_id: '123',
            stitch_project_url: 'javascript:alert(1)',
          },
          {
            repository_id: 'r4',
            repository_name: 'p12nt-web-cred',
            repo_type: 'WEB',
            stitch_project_id: '123',
            stitch_project_url: 'https://user:pass@stitch.withgoogle.com/projects/123',
          },
          {
            repository_id: 'r5',
            repository_name: 'p12nt-web-empty-userinfo',
            repo_type: 'WEB',
            stitch_project_id: '123',
            stitch_project_url: 'https://@stitch.withgoogle.com/projects/123',
          },
        ],
      }),
      makeProject({
        id: 'p-legacy-only',
        key: 'LEG',
        name: 'Legacy Only',
        stitch_project_url: 'https://stitch.withgoogle.com/projects/999999999',
        stitch_repositories: [],
      }),
    ];

    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input).includes('/projects/summary')) {
        return new Response(JSON.stringify(makeSummary()), { status: 200 });
      }
      return new Response(JSON.stringify(makePage(projects)), { status: 200 });
    }) as typeof fetch;

    const { container } = renderDashboard(false);
    await waitFor(() => {
      expect(container.querySelectorAll('[data-container="project-card"]')).toHaveLength(2);
    });
    const cardEls = Array.from(container.querySelectorAll('[data-container="project-card"]')) as HTMLElement[];

    // Multi-web card renders ONLY valid canonical chips
    const adminLink = within(cardEls[0]).getByRole('link', { name: 'Abrir p12nt-web-admin en Stitch' });
    expect(adminLink).toHaveAttribute('href', 'https://stitch.withgoogle.com/projects/3433082274676256234');
    expect(adminLink).toHaveAttribute('target', '_blank');
    expect(adminLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(adminLink).toHaveAttribute('title', 'p12nt-web-admin');

    const portalLink = within(cardEls[0]).getByRole('link', { name: 'Abrir p12nt-web-portal en Stitch' });
    expect(portalLink).toHaveAttribute('href', 'https://stitch.withgoogle.com/projects/8842109351742091102');
    expect(portalLink).toHaveAttribute('rel', 'noopener noreferrer');

    expect(cardEls[0].querySelectorAll('a[href^="javascript:"]')).toHaveLength(0);
    expect(cardEls[0].querySelectorAll('a[href*="user:pass@"]')).toHaveLength(0);
    expect(cardEls[0].querySelectorAll('a[href*="https://@"]')).toHaveLength(0);
    expect(cardEls[0].querySelectorAll('a[href*="legacy-should-not-render"]')).toHaveLength(0);
    expect(within(cardEls[0]).queryByRole('link', { name: /p12nt-web-js/i })).not.toBeInTheDocument();
    expect(within(cardEls[0]).queryByRole('link', { name: /p12nt-web-cred/i })).not.toBeInTheDocument();
    expect(
      within(cardEls[0]).queryByRole('link', { name: /p12nt-web-empty-userinfo/i }),
    ).not.toBeInTheDocument();

    // Card with empty stitch_repositories renders NO Stitch row even if legacy URL exists
    expect(within(cardEls[1]).queryByText('Stitch:')).not.toBeInTheDocument();
    expect(cardEls[1].querySelectorAll('a[href*="stitch.withgoogle.com"]')).toHaveLength(0);
  });
});
