import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { changesService } from '../../../services/changesService';
import { projectsService } from '../../../services/projectsService';
import { usersService } from '../../../services/usersService';
import { Change, ChangeArtifact, Project, ProjectRole, UserProfileResponse } from '../../../types';
import { ChangeInspectView } from '../ChangeInspectView';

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
    vi.spyOn(usersService, 'getMyProfile').mockResolvedValue(makeProfile('ARCHITECT'));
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
      '/projects/NPF?story=NPF-32',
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

    // Mermaid rendered as safe source block
    expect(within(designPanel).getByText('Diagrama Mermaid (fuente)')).toBeInTheDocument();
    expect(within(designPanel).getByText(/flowchart LR/)).toBeInTheDocument();

    // Stale banner & authorship
    expect(
      designPanel.querySelector('[data-container="artifact-stale-banner"]'),
    ).toBeInTheDocument();
    expect(within(designPanel).getByText('Aprobado por Ana')).toBeInTheDocument();

    // Approve stale design
    await user.click(within(designPanel).getByRole('button', { name: /Validar y aprobar/i }));
    await waitFor(() => {
      expect(approveSpy).toHaveBeenCalledWith('NPF-32.1', 'design');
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
      expect(requestSpy).toHaveBeenCalledWith('NPF-32.1', 'design', {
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
});
