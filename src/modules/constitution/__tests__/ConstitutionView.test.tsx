import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../services/apiClient';
import { projectsService } from '../../../services/projectsService';
import { usersService } from '../../../services/usersService';
import {
  ConstitutionAmendmentResponse,
  Project,
  ProjectConstitutionResponse,
  UserProfileResponse,
} from '../../../types';
import { ConstitutionView } from '../ConstitutionView';

function makeProject(overrides?: Partial<Project>): Project {
  return {
    id: 'proj-1',
    key: 'NPF',
    name: 'NP Factory',
    status: 'ACTIVE',
    story_sequence: 29,
    epic_sequence: 2,
    progress_pct: 70,
    ungrouped_changes_count: 0,
    open_questions_count: 0,
    constitution_repository_id: 'repo-doc',
    constitution_repository_name: 'npf-doc-constitution',
    has_constitution: true,
    constitution_sha256: '0a66674ac4e611223344556677889900',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-24T05:00:00Z',
    ...overrides,
  };
}

function makeProfile(
  role: 'OWNER' | 'ARCHITECT' | 'DEVELOPER' | 'VIEWER' = 'ARCHITECT',
  isSystemAdmin = false,
): UserProfileResponse {
  return {
    id: 'u-1',
    username: 'architect',
    email: 'architect@example.com',
    full_name: 'Ana Arquitecta',
    primary_role: role,
    timezone: 'America/Santiago',
    is_active: true,
    is_system_admin: isSystemAdmin,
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
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-24T05:00:00Z',
  };
}

function makeConstitution(
  overrides?: Partial<ProjectConstitutionResponse>,
): ProjectConstitutionResponse {
  return {
    project_key: 'NPF',
    has_constitution: true,
    repository_id: 'repo-doc',
    repository_name: 'npf-doc-constitution',
    rel_path: 'CONSTITUTION.md',
    source_sha256: '0a66674ac4e611223344556677889900',
    synced_at: '2026-12-24T05:10:00Z',
    sections: [
      '1. Principios de Producto y Dominio',
      '2. Principios de Arquitectura',
      '5. Prohibiciones Explícitas',
      '6. Gobernanza',
    ],
    content: [
      '# Constitución del Proyecto NPF',
      '',
      '## 1. Principios de Producto y Dominio',
      '- **[D3] Separación Disco vs BD.** Fuente de verdad local.',
      '',
      '## 2. Principios de Arquitectura',
      '- **[A4] Interfaces en Google Stitch.** Proyecto canónico.',
      '',
      '## 5. Prohibiciones Explícitas',
      '1. No commitear secretos en Git [S1].',
      '',
      '## 6. Gobernanza',
      '- **Autoridad**: Revisión por ARCHITECT u OWNER en `npf-doc-constitution`.',
    ].join('\n'),
    metadata: {
      version: '1.1.0',
      status: 'ACTIVE',
      effective_date: '2026-12-21',
      precedence_hierarchy: ['Diseño Técnico', 'Constitución', 'openspec/config.yaml'],
      language_convention: 'Español para negocio y UI; inglés para código y APIs.',
    },
    principles: [
      {
        id: 'D3',
        category: 'D',
        title: 'Separación Disco vs BD',
        description: 'Los archivos en `<repo>/openspec/` son la única fuente de verdad.',
        section: '1. Principios de Producto y Dominio',
        status: 'ACTIVE',
        raw_markdown: '- **[D3] Separación Disco vs BD.**',
      },
      {
        id: 'A4',
        category: 'A',
        title: 'Interfaces en Google Stitch',
        description: 'Toda vista reside en el proyecto Stitch canónico.',
        section: '2. Principios de Arquitectura',
        status: 'ACTIVE',
        raw_markdown: '- **[A4] Interfaces en Google Stitch.**',
      },
    ],
    prohibitions: [
      {
        id: 'P1',
        index: 1,
        text: 'No commitear secretos ni exponer tokens en claro.',
        references: ['S1', 'D3'],
        raw_markdown: '1. No commitear secretos [S1] [D3].',
      },
    ],
    active_principles_count: 11,
    prohibitions_count: 6,
    counts_by_category: {
      D: 3,
      A: 4,
      S: 2,
      Q: 2,
      PROHIBITIONS: 6,
    },
    ...overrides,
  };
}

function renderView(projectKey = 'NPF') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/projects/${projectKey}/constitution`]}>
        <ConstitutionView projectKey={projectKey} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...utils, queryClient, invalidateSpy };
}

describe('ConstitutionView', () => {
  beforeEach(() => {
    vi.spyOn(projectsService, 'getProject').mockResolvedValue(makeProject());
    vi.spyOn(projectsService, 'getProjectConstitution').mockResolvedValue(makeConstitution());
    vi.spyOn(usersService, 'getMyProfile').mockResolvedValue(makeProfile('ARCHITECT'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders header, metadata strip, status card, SHA-256 (12 chars), principles, prohibitions and governance without mockup leftovers', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    renderView('NPF');

    const statusCard = await screen.findByText('Principios activos');
    expect(statusCard).toBeInTheDocument();

    const header = document.querySelector('[data-container="constitution-header"]') as HTMLElement;
    expect(header).toHaveTextContent('Constitución del Proyecto');
    expect(header).toHaveTextContent('v1.1.0');
    expect(header).toHaveTextContent('Vigente');
    expect(header).toHaveTextContent('npf-doc-constitution/CONSTITUTION.md');
    expect(header).toHaveTextContent('0a66674ac4e6');

    const cardEl = document.querySelector(
      '[data-container="constitution-status-card"]',
    ) as HTMLElement;
    expect(cardEl).toHaveTextContent('11');
    expect(cardEl).toHaveTextContent('6');
    expect(cardEl).toHaveTextContent('2026-12-21');
    expect(cardEl).toHaveTextContent('npf-doc-constitution');
    expect(cardEl).toHaveTextContent('0a66674ac4e6');

    fireEvent.click(within(cardEl).getByRole('button', { name: /Copiar SHA-256 completo/i }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('0a66674ac4e611223344556677889900');
    });

    const strip = document.querySelector(
      '[data-container="constitution-metadata-strip"]',
    ) as HTMLElement;
    expect(strip).toHaveTextContent('Diseño Técnico');
    expect(strip).toHaveTextContent('Constitución');
    expect(strip).toHaveTextContent('Español para negocio y UI; inglés para código y APIs.');
    expect(document.body).not.toHaveTextContent(/proyecto-12nt|SRS-12NT|p12nt-doc-constitution/i);

    const principleCards = document.querySelectorAll('[data-container="constitution-principle-card"]');
    expect(principleCards).toHaveLength(2);
    expect(principleCards[0]).toHaveTextContent('[D3]');
    expect(principleCards[1]).toHaveTextContent('[A4]');

    const prohibitionsSection = document.querySelector(
      '[data-container="constitution-prohibitions-section"]',
    ) as HTMLElement;
    expect(prohibitionsSection).toHaveTextContent('P1');
    expect(prohibitionsSection).toHaveTextContent('[S1]');
    expect(prohibitionsSection).toHaveTextContent('[D3]');

    const nav = document.querySelector('[data-container="constitution-sections-nav"]') as HTMLElement;
    expect(within(nav).getByRole('link', { name: /1\. Principios de Producto y Dominio/i })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: /6\. Gobernanza/i })).toBeInTheDocument();

    expect(screen.getByText(/Revisión por ARCHITECT u OWNER/i)).toBeInTheDocument();
  });

  it('filters server-side by category and debounced search q while preserving global counters', async () => {
    const getSpy = vi
      .mocked(projectsService.getProjectConstitution)
      .mockImplementation(async (_ref, params) => {
        const p = typeof params === 'string' ? {} : params;
        if (p?.category === 'A' && p?.q === 'Stitch') {
          return makeConstitution({
            principles: [
              {
                id: 'A4',
                category: 'A',
                title: 'Interfaces en Google Stitch',
                description: 'Toda vista reside en Stitch.',
                section: '2. Principios de Arquitectura',
                status: 'ACTIVE',
                raw_markdown: '',
              },
            ],
            prohibitions: [],
          });
        }
        return makeConstitution();
      });

    renderView('NPF');
    await screen.findByText('Separación Disco vs BD');

    const toolbar = document.querySelector(
      '[data-container="constitution-filter-toolbar"]',
    ) as HTMLElement;

    fireEvent.click(within(toolbar).getByRole('button', { name: /Arquitectura \[A\]/i }));
    fireEvent.change(within(toolbar).getByLabelText(/Buscar principios o prohibiciones/i), {
      target: { value: 'Stitch' },
    });

    // Debounce prevents immediate query with q='Stitch'
    expect(getSpy).not.toHaveBeenCalledWith('NPF', {
      category: 'A',
      q: 'Stitch',
    });

    await waitFor(() => {
      expect(getSpy).toHaveBeenLastCalledWith('NPF', {
        category: 'A',
        q: 'Stitch',
      });
    });

    await waitFor(() => {
      expect(
        document.querySelectorAll('[data-container="constitution-principle-card"]'),
      ).toHaveLength(1);
    });
    expect(screen.queryByText('Separación Disco vs BD')).not.toBeInTheDocument();

    // Global counters remain unchanged
    const statusCard = document.querySelector(
      '[data-container="constitution-status-card"]',
    ) as HTMLElement;
    expect(statusCard).toHaveTextContent('11');
    expect(statusCard).toHaveTextContent('6');
    expect(within(toolbar).getByRole('button', { name: /Dominio \[D\].*3/i })).toBeInTheDocument();
  });

  it('toggles between structured and raw Markdown views with copy while preserving active filters', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    renderView('NPF');
    await screen.findByText('Separación Disco vs BD');

    fireEvent.click(screen.getByRole('button', { name: /Arquitectura \[A\]/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Markdown' }));

    const rawContainer = await screen.findByText(/Markdown raw/i);
    expect(rawContainer).toBeInTheDocument();
    const rawBox = document.querySelector(
      '[data-container="constitution-raw-markdown"]',
    ) as HTMLElement;
    expect(within(rawBox).getByText(/# Constitución del Proyecto NPF/)).toBeInTheDocument();

    fireEvent.click(within(rawBox).getByRole('button', { name: /Copiar/i }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('# Constitución del Proyecto NPF'));
    });

    fireEvent.click(screen.getByRole('button', { name: 'Estructurada' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Arquitectura \[A\]/i })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
  });

  it('renders SafeMarkdownContent fallback when has_constitution is true with no parsed entries', async () => {
    vi.mocked(projectsService.getProjectConstitution).mockResolvedValueOnce(
      makeConstitution({
        principles: [],
        prohibitions: [],
        active_principles_count: 0,
        prohibitions_count: 0,
        counts_by_category: { D: 0, A: 0, S: 0, Q: 0, PROHIBITIONS: 0 },
        content: '## Norma Libre\n\nTexto normativo personalizado para este proyecto.',
      }),
    );

    renderView('NPF');
    expect(
      await screen.findByText(/no se detectaron principios ni prohibiciones/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Texto normativo personalizado para este proyecto.'),
    ).toBeInTheDocument();
  });

  it('allows ARCHITECT to propose an amendment, displays feedback with OpenSpec command and link, and invalidates caches', async () => {
    const amendment: ConstitutionAmendmentResponse = {
      change_id: 'ch-2',
      change_key: 'NPF-29.2',
      change_slug: 'amend-ui-token',
      change_ref: 'NPF-29.2',
      story_id: 'st-29',
      story_key: 'NPF-29',
      repository_id: 'repo-doc',
      repository_name: 'npf-doc-constitution',
      phase: 'PENDING',
      sync_state: 'NOT_CREATED',
      origin: 'NATIVE',
      proposal_draft_markdown: '# Draft amendment',
      openspec_command: 'openspec new change "amend-ui-token"',
      created_at: '2026-12-24T05:30:00Z',
    };
    const createSpy = vi
      .spyOn(projectsService, 'createConstitutionAmendment')
      .mockResolvedValueOnce(amendment);

    const { invalidateSpy } = renderView('NPF');
    const proposeBtn = await screen.findByRole('button', { name: /Proponer enmienda/i });
    await waitFor(() => expect(proposeBtn).toBeEnabled());

    fireEvent.click(proposeBtn);
    expect(
      document.querySelector('[data-container="propose-amendment-dialog"]'),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Título de la enmienda/i), {
      target: { value: 'Alinear tokens de UI' },
    });
    fireEvent.change(screen.getByLabelText(/Justificación/i), {
      target: { value: 'Mantener consistencia entre DESIGN_V2 y Tailwind.' },
    });
    fireEvent.change(screen.getByLabelText(/Cambio propuesto/i), {
      target: { value: 'Actualizar inciso [A4](c) para reflejar mapeo de tokens.' },
    });
    fireEvent.change(screen.getByLabelText(/Historia vinculada/i), {
      target: { value: 'NPF-29' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Crear borrador de enmienda/i }));

    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));

    const feedback = await waitFor(() => {
      const el = document.querySelector(
        '[data-container="constitution-amendment-feedback"]',
      ) as HTMLElement | null;
      expect(el).toBeInTheDocument();
      return el!;
    });
    expect(feedback).toHaveTextContent('NPF-29.2');
    expect(feedback).toHaveTextContent('PENDING / NOT_CREATED');
    expect(feedback).toHaveTextContent('openspec new change "amend-ui-token"');
    expect(within(feedback).getByRole('link', { name: /Inspeccionar Change/i })).toHaveAttribute(
      'href',
      '/projects/NPF/changes/NPF-29.2',
    );

    const invalidatedKeys = invalidateSpy.mock.calls.map((c) => JSON.stringify(c[0]?.queryKey));
    expect(invalidatedKeys).toEqual(
      expect.arrayContaining([
        '["changes","NPF"]',
        '["project_dashboard","NPF"]',
        '["projects"]',
        '["projects_summary"]',
        '["stories","NPF"]',
        '["story"]',
      ]),
    );
  });

  it('enforces fail-closed RBAC: hides button for VIEWER/DEVELOPER/profile error, enables for OWNER/admin, disables on ARCHIVED or missing repo', async () => {
    // 1. VIEWER -> hidden
    vi.mocked(usersService.getMyProfile).mockResolvedValueOnce(makeProfile('VIEWER'));
    const v1 = renderView('NPF');
    expect(
      await screen.findByText(/se requiere rol ARCHITECT, OWNER o administrador/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Proponer enmienda/i })).not.toBeInTheDocument();
    v1.unmount();

    // 2. DEVELOPER -> hidden
    vi.mocked(usersService.getMyProfile).mockResolvedValueOnce(makeProfile('DEVELOPER'));
    const v2 = renderView('NPF');
    expect(
      await screen.findByText(/se requiere rol ARCHITECT, OWNER o administrador/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Proponer enmienda/i })).not.toBeInTheDocument();
    v2.unmount();

    // 3. Profile error -> hidden
    vi.mocked(usersService.getMyProfile).mockRejectedValueOnce(new Error('auth failed'));
    const v3 = renderView('NPF');
    expect(
      await screen.findByText(/No se pudieron verificar tus permisos/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Proponer enmienda/i })).not.toBeInTheDocument();
    v3.unmount();

    // 4. OWNER -> enabled
    vi.mocked(usersService.getMyProfile).mockResolvedValueOnce(makeProfile('OWNER'));
    const v4 = renderView('NPF');
    const ownerBtn = await screen.findByRole('button', { name: /Proponer enmienda/i });
    await waitFor(() => expect(ownerBtn).toBeEnabled());
    v4.unmount();

    // 5. System admin without membership -> enabled
    vi.mocked(usersService.getMyProfile).mockResolvedValueOnce({
      ...makeProfile('VIEWER', true),
      project_memberships: [],
    });
    const v5 = renderView('NPF');
    const adminBtn = await screen.findByRole('button', { name: /Proponer enmienda/i });
    await waitFor(() => expect(adminBtn).toBeEnabled());
    v5.unmount();

    // 6. ARCHIVED project -> disabled + banner
    vi.mocked(usersService.getMyProfile).mockResolvedValueOnce(makeProfile('OWNER', true));
    vi.mocked(projectsService.getProject).mockResolvedValueOnce(makeProject({ status: 'ARCHIVED' }));
    const v6 = renderView('NPF');
    expect(
      await screen.findByText(/Proyecto archivado en modo solo lectura/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Proponer enmienda/i })).toBeDisabled();
    v6.unmount();

    // 7. Missing constitution repo -> disabled + link to repositories
    vi.mocked(usersService.getMyProfile).mockResolvedValueOnce(makeProfile('ARCHITECT'));
    vi.mocked(projectsService.getProject).mockResolvedValueOnce(
      makeProject({ constitution_repository_id: null }),
    );
    vi.mocked(projectsService.getProjectConstitution).mockResolvedValueOnce(
      makeConstitution({ repository_id: null, repository_name: null }),
    );
    const v7 = renderView('NPF');
    expect(
      await screen.findByText(/no tiene un repositorio de Constitución configurado/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Proponer enmienda/i })).toBeDisabled();
    expect(
      screen.getByRole('link', { name: /Configurar en Mapa de Repositorios/i }),
    ).toHaveAttribute('href', '/projects/NPF/repositories');
    v7.unmount();

    // 8. Project query error -> disabled + fail-closed banner
    vi.mocked(usersService.getMyProfile).mockResolvedValueOnce(makeProfile('ARCHITECT'));
    vi.mocked(projectsService.getProject).mockRejectedValueOnce(new Error('down'));
    renderView('NPF');
    expect(
      await screen.findByText(/No se pudo verificar si el proyecto está archivado/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Proponer enmienda/i })).toBeDisabled();
  });

  it('renders loading, global empty (with and without repo), filtered empty with clear, and error with retry', async () => {
    // 1. Loading state
    let resolveLoad!: (value: ProjectConstitutionResponse) => void;
    vi.mocked(projectsService.getProjectConstitution).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveLoad = resolve;
      }),
    );
    const vLoading = renderView('NPF');
    expect(
      document.querySelector('[data-container="constitution-header"]'),
    ).toBeInTheDocument();
    expect(
      document.querySelector('[data-container="constitution-loading-state"]'),
    ).toBeInTheDocument();
    resolveLoad(makeConstitution());
    await screen.findByText('Separación Disco vs BD');
    vLoading.unmount();

    // 2. Global empty WITHOUT repo
    vi.mocked(projectsService.getProjectConstitution).mockResolvedValueOnce(
      makeConstitution({
        has_constitution: false,
        repository_id: null,
        repository_name: null,
        content: null,
        sections: [],
        principles: [],
        prohibitions: [],
      }),
    );
    const vEmptyNoRepo = renderView('NPF');
    expect(await screen.findByText(/npf-doc-constitution/i)).toBeInTheDocument();
    expect(
      document.querySelector('[data-container="constitution-empty-state"]'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ir al Mapa de Repositorios/i })).toHaveAttribute(
      'href',
      '/projects/NPF/repositories',
    );
    vEmptyNoRepo.unmount();

    // 3. Global empty WITH repo linked
    vi.mocked(projectsService.getProjectConstitution).mockResolvedValueOnce(
      makeConstitution({
        has_constitution: false,
        repository_id: 'repo-doc',
        repository_name: 'npf-doc-constitution',
        content: null,
        sections: [],
        principles: [],
        prohibitions: [],
      }),
    );
    const vEmptyWithRepo = renderView('NPF');
    expect(
      await screen.findByText(/está vinculado como Constitución, pero todavía no contiene/i),
    ).toBeInTheDocument();
    vEmptyWithRepo.unmount();

    // 4. Filtered empty + clear filters (returning to ALL reuses cached constitution via staleTime)
    vi.mocked(projectsService.getProjectConstitution)
      .mockResolvedValueOnce(makeConstitution())
      .mockResolvedValueOnce(makeConstitution({ principles: [], prohibitions: [] }));
    const vFilteredEmpty = renderView('NPF');
    await screen.findByText('Separación Disco vs BD');
    fireEvent.click(screen.getByRole('button', { name: /Calidad \[Q\]/i }));
    const emptyFiltered = await waitFor(() => {
      const el = document.querySelector(
        '[data-container="constitution-filtered-empty-state"]',
      ) as HTMLElement | null;
      expect(el).toBeInTheDocument();
      return el!;
    });
    fireEvent.click(within(emptyFiltered).getByRole('button', { name: 'Limpiar filtros' }));
    expect(await screen.findByText('Separación Disco vs BD')).toBeInTheDocument();
    vFilteredEmpty.unmount();

    // 5. Error state + retry
    vi.mocked(projectsService.getProjectConstitution)
      .mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'boom'))
      .mockResolvedValueOnce(makeConstitution());
    renderView('NPF');
    const errorEl = await waitFor(() => {
      const el = document.querySelector(
        '[data-container="constitution-error-state"]',
      ) as HTMLElement | null;
      expect(el).toBeInTheDocument();
      return el!;
    });
    expect(errorEl).toHaveTextContent(/No se pudo cargar la Constitución/i);
    expect(errorEl).not.toHaveTextContent(/192\.168|boom/i);
    fireEvent.click(within(errorEl).getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Separación Disco vs BD')).toBeInTheDocument();
  });
});
