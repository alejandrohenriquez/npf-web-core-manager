import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ApiError } from '../../../services/apiClient';
import { changesService } from '../../../services/changesService';
import { projectsService } from '../../../services/projectsService';
import { usersService } from '../../../services/usersService';
import { Change, ChangeArtifact, Project, ProjectRole, UserProfileResponse } from '../../../types';
import { renderMermaidSvg } from '../../openspec/mermaidRenderer';
import { ChangeInspectView } from '../ChangeInspectView';

vi.mock('../../openspec/mermaidRenderer', () => ({
  renderMermaidSvg: vi.fn(),
}));

const mockedRenderMermaid = vi.mocked(renderMermaidSvg);

function makeProject(status: Project['status'] = 'ACTIVE'): Project {
  return {
    id: 'proj-1',
    key: 'NPF',
    name: 'NP Factory',
    status,
    story_sequence: 32,
    epic_sequence: 2,
    progress_pct: 50,
    ungrouped_changes_count: 0,
    open_questions_count: 0,
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
  };
}

function makeProfile(role: ProjectRole): UserProfileResponse {
  return {
    id: 'u-1',
    username: 'arch',
    email: 'arch@example.com',
    full_name: 'Ana Arquitecta',
    primary_role: role,
    timezone: 'UTC',
    is_active: true,
    is_system_admin: false,
    notify_blocking_questions: true,
    confirm_on_design_approval: true,
    project_memberships: [
      {
        project_id: 'proj-1',
        project_key: 'NPF',
        project_name: 'NP Factory',
        project_status: 'ACTIVE',
        role,
      },
    ],
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
  };
}

function makeArtifact(overrides: Partial<ChangeArtifact>): ChangeArtifact {
  return {
    id: 'art-1',
    change_id: 'chg-1',
    artifact_id: 'proposal',
    rel_path: 'proposal.md',
    content: '# Proposal\n\nTexto base.',
    source_sha256: 'abcdef1234567890',
    review_status: 'APPROVED',
    is_approval_stale: false,
    approved_by: {
      id: 'u-1',
      username: 'ana',
      full_name: 'Ana Arquitecta',
      name: 'Ana',
      primary_role: 'ARCHITECT',
      role: 'ARCHITECT',
    },
    approved_at: '2026-12-24T03:00:00Z',
    synced_at: '2026-12-24T03:00:00Z',
    ...overrides,
  };
}

function makeCompleteChange(): Change {
  return {
    id: 'chg-1',
    project_id: 'proj-1',
    story_id: 'st-32',
    story_key: 'NPF-32',
    story_title: 'Catálogo e inspección',
    epic_key: 'NPF-E2',
    epic_title: 'Cockpit & Catálogo',
    repository_id: 'repo-1',
    repository_name: 'npf-web-core-manager',
    key: 'NPF-32.1',
    name: 'npf-web-core-manager-npf-32-1',
    change_slug: 'npf-web-core-manager-npf-32-1',
    phase: 'APPLYING',
    sync_state: 'SYNCED',
    origin: 'NATIVE',
    is_planning_complete: true,
    skip_specs: false,
    openspec_version: '1.3.0',
    cited_principles: ['[A4]', '[S1]', '[S2]'],
    specs_count: 2,
    last_agent_name: 'npf-implementer-agent',
    last_pulse_at: new Date().toISOString(),
    artifact_status: { proposal: 'done', design: 'done', specs: 'done', tasks: 'done' },
    tasks_total: 3,
    tasks_completed: 1,
    open_questions_count: 0,
    artifacts: [
      makeArtifact({ artifact_id: 'proposal', rel_path: 'proposal.md', content: '# Propuesta' }),
      makeArtifact({
        id: 'art-2',
        artifact_id: 'design',
        rel_path: 'design.md',
        review_status: 'APPROVED',
        is_approval_stale: true,
        content: '# Diseño\n\n```mermaid\nflowchart LR\n  A --> B\n```',
      }),
      makeArtifact({
        id: 'art-3',
        artifact_id: 'spec-a',
        rel_path: 'specs/catalog/spec.md',
        content: '# Catalog Spec',
      }),
      makeArtifact({
        id: 'art-4',
        artifact_id: 'spec-b',
        rel_path: 'specs/inspect/spec.md',
        content: '# Inspect Spec',
      }),
    ],
    tasks: [
      {
        id: 't-1',
        change_id: 'chg-1',
        task_code: '1.1',
        section: '1. Base',
        title: 'Tarea lista',
        is_completed: true,
        status: 'DONE',
        position: 1,
        synced_at: '2026-12-24T03:00:00Z',
      },
      {
        id: 't-2',
        change_id: 'chg-1',
        task_code: '1.2',
        section: '1. Base',
        title: 'Tarea en ejecución',
        is_completed: false,
        status: 'APPLYING',
        position: 2,
        synced_at: '2026-12-24T03:00:00Z',
      },
      {
        id: 't-3',
        change_id: 'chg-1',
        task_code: '1.3',
        section: '1. Base',
        title: 'Tarea preparada',
        is_completed: false,
        status: 'READY',
        position: 3,
        synced_at: '2026-12-24T03:00:00Z',
      },
    ],
  };
}

function renderInspectRoute(routePath = '/projects/NPF/changes/NPF-32.1') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[routePath]}>
        <Routes>
          <Route path="/projects/:projectKey/changes/:ref" element={<ChangeInspectView />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ChangeInspectView', () => {
  beforeEach(() => {
    vi.spyOn(projectsService, 'getProject').mockResolvedValue(makeProject('ACTIVE'));
    vi.spyOn(projectsService, 'getProjectConstitution').mockResolvedValue({
      project_key: 'NPF',
      has_constitution: false,
      sections: [],
    });
    vi.spyOn(usersService, 'getMyProfile').mockResolvedValue(makeProfile('ARCHITECT'));
    mockedRenderMermaid.mockReset();
    mockedRenderMermaid.mockResolvedValue({
      ok: true,
      svg: '<svg data-testid="change-mermaid-svg"><text>A -&gt; B</text></svg>',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders complete OD-14.1 variant with mermaid source, stale warning, authorship, tasks filter, approve, and request-changes', async () => {
    const change = makeCompleteChange();
    vi.spyOn(changesService, 'getChange').mockResolvedValue(change);
    const approveSpy = vi
      .spyOn(changesService, 'approveArtifact')
      .mockResolvedValue(makeArtifact({ artifact_id: 'design', is_approval_stale: false }));
    const requestSpy = vi
      .spyOn(changesService, 'requestArtifactChanges')
      .mockResolvedValue(
        makeArtifact({
          artifact_id: 'design',
          review_status: 'NEEDS_CHANGES',
          requested_changes_reason: 'Falta manejo de 409',
        }),
      );

    const user = userEvent.setup();
    renderInspectRoute();

    await waitFor(() => {
      expect(screen.getByText('npf-implementer-agent')).toBeInTheDocument();
    });

    // Context, principles & story link
    expect(screen.getByText('[A4]')).toBeInTheDocument();
    expect(screen.getByText('[S1]')).toBeInTheDocument();
    expect(screen.getByText('[S2]')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Detalle Historia NPF-32/i })[0]).toHaveAttribute(
      'href',
      '/projects/NPF/stories/NPF-32',
    );

    // All 4 panels present
    expect(document.querySelector('[data-container="openspec-proposal-panel"]')).toBeInTheDocument();
    const designPanel = document.querySelector(
      '[data-container="openspec-design-panel"]',
    ) as HTMLElement;
    const specPanel = document.querySelector('[data-container="openspec-spec-panel"]') as HTMLElement;
    expect(designPanel).toBeInTheDocument();
    expect(specPanel).toBeInTheDocument();
    expect(within(specPanel).getByText('2 Specs')).toBeInTheDocument();
    expect(document.querySelector('[data-container="story-task-list"]')).toBeInTheDocument();

    // Mermaid rendered as safe SVG block with source toggle and copy button
    const diagramBlock = (await within(designPanel).findByTestId('change-mermaid-svg')).closest(
      '[data-container="mermaid-diagram-block"]',
    ) as HTMLElement;
    expect(diagramBlock).toBeInTheDocument();
    await user.click(within(diagramBlock).getByRole('button', { name: 'Copiar' }));
    expect(await within(diagramBlock).findByText('Copiado')).toBeInTheDocument();
    await user.click(within(diagramBlock).getByRole('button', { name: 'Código' }));
    expect(
      diagramBlock.querySelector('[data-container="mermaid-source-block"]'),
    ).toBeInTheDocument();
    expect(within(diagramBlock).getByText(/flowchart LR/)).toBeInTheDocument();

    // Stale banner & authorship
    expect(
      designPanel.querySelector('[data-container="artifact-stale-banner"]'),
    ).toBeInTheDocument();
    expect(within(designPanel).getByText('Aprobado por Ana')).toBeInTheDocument();

    // Approve stale design (rel_path-first per NPF-35.1)
    await user.click(within(designPanel).getByRole('button', { name: /Validar y aprobar/i }));
    await waitFor(() => {
      expect(approveSpy).toHaveBeenCalledWith('NPF-32.1', 'design.md');
    });

    // Request changes with empty validation then valid reason
    await user.click(within(designPanel).getByRole('button', { name: /Solicitar cambios/i }));
    const dialog = document.querySelector('[data-container="request-changes-dialog"]') as HTMLElement;
    await user.type(within(dialog).getByLabelText(/Motivo/i), '   ');
    await user.click(within(dialog).getByRole('button', { name: 'Solicitar cambios' }));
    expect(within(dialog).getByRole('alert')).toBeInTheDocument();
    expect(requestSpy).not.toHaveBeenCalled();

    await user.clear(within(dialog).getByLabelText(/Motivo/i));
    await user.type(within(dialog).getByLabelText(/Motivo/i), 'Falta manejo de 409');
    await user.click(within(dialog).getByRole('button', { name: 'Solicitar cambios' }));
    await waitFor(() => {
      expect(requestSpy).toHaveBeenCalledWith('NPF-32.1', 'design.md', {
        reason: 'Falta manejo de 409',
      });
    });

    // Task status filtering
    await user.click(screen.getByRole('button', { name: /APPLYING \(1\)/i }));
    expect(screen.getByText('Tarea en ejecución')).toBeInTheDocument();
    expect(screen.queryByText('Tarea preparada')).not.toBeInTheDocument();
  });

  it('renders OD-14.2 pending design variant with 1 Spec and amber banner', async () => {
    const change = makeCompleteChange();
    change.key = 'NPF-32.2';
    change.specs_count = 1;
    change.artifact_status = { proposal: 'done', specs: 'done', design: 'pending', tasks: 'pending' };
    change.artifacts = [
      makeArtifact({ artifact_id: 'proposal', rel_path: 'proposal.md', review_status: 'APPROVED' }),
      makeArtifact({
        id: 'art-3',
        artifact_id: 'spec',
        rel_path: 'specs/ui/spec.md',
        review_status: 'APPROVED',
      }),
    ];
    vi.spyOn(changesService, 'getChange').mockResolvedValue(change);

    renderInspectRoute('/projects/NPF/changes/NPF-32.2');

    await waitFor(() => {
      expect(screen.getByText('1 Spec')).toBeInTheDocument();
    });

    const designNode = document.querySelector('[data-stage="design"]');
    expect(designNode).toHaveAttribute('data-stage-state', 'pending');
    const designPanel = document.querySelector(
      '[data-container="openspec-design-panel"]',
    ) as HTMLElement;
    expect(within(designPanel).getByText(/Pendiente de sincronización/i)).toBeInTheDocument();
  });

  it('locks review controls for DEVELOPER, VIEWER, and ARCHIVED projects', async () => {
    vi.spyOn(changesService, 'getChange').mockResolvedValue(makeCompleteChange());
    vi.spyOn(usersService, 'getMyProfile').mockResolvedValue(makeProfile('DEVELOPER'));
    vi.spyOn(projectsService, 'getProject').mockResolvedValue(makeProject('ARCHIVED'));

    renderInspectRoute();

    await waitFor(() => {
      expect(
        document.querySelector('[data-container="change-inspect-readonly-banner"]'),
      ).toBeInTheDocument();
    });

    const designPanel = document.querySelector(
      '[data-container="openspec-design-panel"]',
    ) as HTMLElement;
    expect(
      within(designPanel).getByRole('button', { name: /Validar y aprobar/i }),
    ).toBeDisabled();
    expect(
      within(designPanel).getByRole('button', { name: /Solicitar cambios/i }),
    ).toBeDisabled();
  });

  it('renders artifact-approval-source-badge for all 4 origins including actor=null and stale, and hides on UNREVIEWED or pre-022 null', async () => {
    const change = makeCompleteChange();
    change.artifacts = [
      makeArtifact({
        id: 'art-prop',
        artifact_id: 'proposal',
        rel_path: 'proposal.md',
        review_status: 'APPROVED',
        approved_by: null,
        approval_source: 'REVIEWER_AGENT',
        is_approval_stale: false,
      }),
      makeArtifact({
        id: 'art-design',
        artifact_id: 'design',
        rel_path: 'design.md',
        review_status: 'APPROVED',
        approved_by: {
          id: 'u-1',
          username: 'ana',
          full_name: 'Ana Arquitecta',
          name: 'Ana',
          primary_role: 'ARCHITECT',
          role: 'ARCHITECT',
        },
        approval_source: 'HUMAN_WEB',
        is_approval_stale: true,
      }),
      makeArtifact({
        id: 'art-spec-needs',
        artifact_id: 'spec-needs',
        rel_path: 'specs/needs/spec.md',
        review_status: 'NEEDS_CHANGES',
        requested_changes_by: null,
        requested_changes_reason: 'Ajustar contrato',
        approval_source: 'HUMAN_WEB',
      }),
      makeArtifact({
        id: 'art-spec-auto',
        artifact_id: 'spec-auto',
        rel_path: 'specs/auto/spec.md',
        review_status: 'APPROVED',
        approved_by: null,
        approval_source: 'AUTO_POLICY',
      }),
      makeArtifact({
        id: 'art-spec-svc',
        artifact_id: 'spec-svc',
        rel_path: 'specs/svc/spec.md',
        review_status: 'APPROVED',
        approved_by: null,
        approval_source: 'SERVICE_TOKEN',
      }),
      makeArtifact({
        id: 'art-spec-legacy',
        artifact_id: 'spec-legacy',
        rel_path: 'specs/legacy/spec.md',
        review_status: 'APPROVED',
        approved_by: null,
        approval_source: null,
      }),
      makeArtifact({
        id: 'art-spec-unrev',
        artifact_id: 'spec-unrev',
        rel_path: 'specs/unrev/spec.md',
        review_status: 'UNREVIEWED',
        approved_by: null,
        approval_source: null,
      }),
    ];
    vi.spyOn(changesService, 'getChange').mockResolvedValue(change);
    const user = userEvent.setup();

    renderInspectRoute();

    const proposalPanel = await waitFor(() => {
      const el = document.querySelector('[data-container="openspec-proposal-panel"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    const designPanel = document.querySelector(
      '[data-container="openspec-design-panel"]',
    ) as HTMLElement;
    const specPanel = document.querySelector(
      '[data-container="openspec-spec-panel"]',
    ) as HTMLElement;

    // actor=null REVIEWER_AGENT badge visible
    const proposalBadge = proposalPanel.querySelector(
      '[data-container="artifact-approval-source-badge"]',
    );
    expect(proposalBadge).not.toBeNull();
    expect(proposalBadge).toHaveTextContent('Aprobado · Agente revisor (REVIEWER_AGENT)');

    // Stale APPROVED retains badge alongside stale banner
    expect(designPanel.querySelector('[data-container="artifact-stale-banner"]')).not.toBeNull();
    const designBadge = designPanel.querySelector(
      '[data-container="artifact-approval-source-badge"]',
    );
    expect(designBadge).toHaveTextContent('Aprobado · Web (HUMAN_WEB)');

    // Spec panel: AUTO_POLICY (sorted first)
    expect(
      specPanel.querySelector('[data-container="artifact-approval-source-badge"]'),
    ).toHaveTextContent('Aprobado · Política auto (AUTO_POLICY)');

    // Pre-022 APPROVED with null source hides badge
    await user.click(within(specPanel).getByRole('button', { name: 'specs/legacy/spec.md' }));
    expect(specPanel.querySelector('[data-container="artifact-approval-source-badge"]')).toBeNull();

    // NEEDS_CHANGES + HUMAN_WEB shows distinct red styling
    await user.click(within(specPanel).getByRole('button', { name: 'specs/needs/spec.md' }));
    const needsBadge = specPanel.querySelector('[data-container="artifact-approval-source-badge"]');
    expect(needsBadge).toHaveTextContent('Ajustes · Web (HUMAN_WEB)');
    expect(needsBadge?.className).toContain('bg-red-50');

    // SERVICE_TOKEN
    await user.click(within(specPanel).getByRole('button', { name: 'specs/svc/spec.md' }));
    expect(
      specPanel.querySelector('[data-container="artifact-approval-source-badge"]'),
    ).toHaveTextContent('Aprobado · Servicio (SERVICE_TOKEN)');

    // UNREVIEWED hides badge
    await user.click(within(specPanel).getByRole('button', { name: 'specs/unrev/spec.md' }));
    expect(specPanel.querySelector('[data-container="artifact-approval-source-badge"]')).toBeNull();
  });

  it('preselects spec from ?panel=specs&artifact=..., sends rel_path on approve, and sanitizes 409 AMBIGUOUS_ARTIFACT_ID', async () => {
    const change = makeCompleteChange();
    change.artifacts = [
      makeArtifact({
        id: 'art-spec-catalog',
        artifact_id: 'spec',
        rel_path: 'specs/catalog/spec.md',
        review_status: 'UNREVIEWED',
        content: '# Catalog Spec',
      }),
      makeArtifact({
        id: 'art-spec-inspect',
        artifact_id: 'spec',
        rel_path: 'specs/inspect/spec.md',
        review_status: 'UNREVIEWED',
        content: '# Inspect Spec Selected',
      }),
    ];
    vi.spyOn(changesService, 'getChange').mockResolvedValue(change);
    const approveSpy = vi
      .spyOn(changesService, 'approveArtifact')
      .mockRejectedValueOnce(
        new ApiError(409, 'AMBIGUOUS_ARTIFACT_ID', 'ambiguous raw detail 192.168.31.30'),
      );

    const user = userEvent.setup();
    renderInspectRoute(
      '/projects/NPF/changes/NPF-32.1?panel=specs&artifact=specs%2Finspect%2Fspec.md',
    );

    const specPanel = await waitFor(() => {
      const el = document.querySelector('[data-container="openspec-spec-panel"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });

    expect(within(specPanel).getByText('Inspect Spec Selected')).toBeInTheDocument();

    await user.click(within(specPanel).getByRole('button', { name: /Validar y aprobar/i }));
    await waitFor(() => {
      expect(approveSpy).toHaveBeenCalledWith('NPF-32.1', 'specs/inspect/spec.md');
    });

    await waitFor(() => {
      const feedback = document.querySelector('[data-container="change-inspect-review-feedback"]');
      expect(feedback).not.toBeNull();
      expect(feedback).toHaveTextContent(/Más de un artefacto/);
      expect(feedback).not.toHaveTextContent('192.168.31.30');
    });
  });

  it('renders read-only change-dependencies-panel for mixed, empty, legacy array, and URL-encoded refs', async () => {
    // 1. Mixed pending + closed structured dependencies + special ref URL encoding
    const mixedChange = makeCompleteChange();
    mixedChange.depends_on_changes = [
      {
        id: 'dep-1',
        key: 'NPF-38.1',
        change_slug: 'dependency-closure-mode',
        repository_name: 'npf-svc-core-manager',
        ref: 'NPF-38.1',
        phase: 'ARCHIVED',
        is_closed: true,
        is_pending: false,
      },
      {
        id: 'dep-2',
        key: 'NPF-43.1',
        change_slug: 'watcher-version-endpoint',
        repository_name: 'npf-watcher',
        ref: 'NPF-43.1',
        phase: 'PENDING',
        is_closed: false,
        is_pending: true,
      },
      {
        id: 'dep-3',
        key: null,
        change_slug: 'add-endpoint',
        repository_name: 'npf-svc-core-manager',
        ref: 'npf-svc-core-manager:add-endpoint',
        phase: 'APPLYING',
        is_closed: false,
        is_pending: true,
      },
    ];
    mixedChange.change_dependencies_total = 3;
    mixedChange.change_dependencies_closed_count = 1;
    mixedChange.pending_change_dependencies_count = 2;

    vi.spyOn(changesService, 'getChange').mockResolvedValueOnce(mixedChange);
    const view1 = renderInspectRoute();

    const depsPanel = await waitFor(() => {
      const el = document.querySelector('[data-container="change-dependencies-panel"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(depsPanel).toHaveTextContent('1/3 cerradas');
    expect(depsPanel).toHaveTextContent('2 pendientes');
    expect(within(depsPanel).getByRole('link', { name: 'NPF-38.1' })).toHaveAttribute(
      'href',
      '/projects/NPF/changes/NPF-38.1',
    );
    expect(within(depsPanel).getByRole('link', { name: 'NPF-43.1' })).toHaveAttribute(
      'href',
      '/projects/NPF/changes/NPF-43.1',
    );
    expect(
      within(depsPanel).getByRole('link', { name: 'npf-svc-core-manager:add-endpoint' }),
    ).toHaveAttribute(
      'href',
      '/projects/NPF/changes/npf-svc-core-manager%3Aadd-endpoint',
    );
    expect(within(depsPanel).getAllByText('Cerrada')).toHaveLength(1);
    expect(within(depsPanel).getAllByText('Pendiente')).toHaveLength(2);
    expect(within(depsPanel).getAllByText('npf-svc-core-manager')).toHaveLength(2);
    expect(within(depsPanel).getByText('ARCHIVED')).toBeInTheDocument();
    // Strictly read-only: zero buttons/inputs inside panel
    expect(within(depsPanel).queryAllByRole('button')).toHaveLength(0);
    view1.unmount();

    // 2. Empty fallback keeps panel visible
    const emptyChange = makeCompleteChange();
    emptyChange.depends_on_changes = [];
    emptyChange.change_dependencies_total = 0;
    emptyChange.pending_change_dependencies_count = 0;
    vi.spyOn(changesService, 'getChange').mockResolvedValueOnce(emptyChange);
    const view2 = renderInspectRoute();
    const emptyPanel = await waitFor(() => {
      const el = document.querySelector('[data-container="change-dependencies-panel"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(emptyPanel).toHaveTextContent('Sin dependencias de Change registradas.');
    view2.unmount();

    // 3. Transitional legacy string arrays fallback without inventing phase/repo
    const legacyChange = makeCompleteChange();
    legacyChange.depends_on_changes = [];
    legacyChange.pending_change_dependencies = ['NPF-43.1'];
    legacyChange.closed_change_dependencies = ['NPF-38.1'];
    vi.spyOn(changesService, 'getChange').mockResolvedValueOnce(legacyChange);
    renderInspectRoute();
    const legacyPanel = await waitFor(() => {
      const el = document.querySelector('[data-container="change-dependencies-panel"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(legacyPanel).toHaveTextContent('1/2 cerradas');
    expect(legacyPanel).toHaveTextContent('1 pendiente');
    expect(within(legacyPanel).getByRole('link', { name: 'NPF-43.1' })).toHaveAttribute(
      'href',
      '/projects/NPF/changes/NPF-43.1',
    );
    expect(within(legacyPanel).getByRole('link', { name: 'NPF-38.1' })).toHaveAttribute(
      'href',
      '/projects/NPF/changes/NPF-38.1',
    );
    expect(within(legacyPanel).queryByText('npf-svc-core-manager')).not.toBeInTheDocument();
  });
});
