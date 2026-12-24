import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authStorage } from '../authStorage';
import { projectsService } from '../projectsService';
import {
  AuthTokenResponse,
  ConstitutionAmendmentResponse,
  ProjectConstitutionResponse,
} from '../../types';

function makeTokens(): AuthTokenResponse {
  return {
    access_token: 'access-constitution',
    refresh_token: 'refresh-constitution',
    token_type: 'bearer',
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    refresh_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    user: {
      id: 'user-1',
      username: 'architect',
      email: 'architect@example.com',
      full_name: 'Ana Arquitecta',
      primary_role: 'ARCHITECT',
      timezone: 'America/Santiago',
      is_active: true,
      is_system_admin: false,
    },
  };
}

function makeConstitutionResponse(
  overrides?: Partial<ProjectConstitutionResponse>,
): ProjectConstitutionResponse {
  return {
    project_key: 'NPF',
    has_constitution: true,
    repository_id: 'repo-doc',
    repository_name: 'npf-doc-constitution',
    rel_path: 'CONSTITUTION.md',
    source_sha256: '0a66674ac4e699998888777766665555',
    synced_at: '2026-12-24T05:10:00Z',
    sections: ['1. Principios de Producto y Dominio'],
    content: '# Constitución',
    metadata: {
      version: '1.1.0',
      status: 'ACTIVE',
      effective_date: '2026-12-21',
      precedence_hierarchy: ['Diseño Técnico', 'Constitución'],
      language_convention: 'Español para UI; inglés para código.',
    },
    principles: [],
    prohibitions: [],
    active_principles_count: 10,
    prohibitions_count: 6,
    counts_by_category: { D: 3, A: 4, S: 2, Q: 1, PROHIBITIONS: 6 },
    ...overrides,
  };
}

describe('projectsService constitution methods', () => {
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

  it('calls getProjectConstitution without params, with legacy string section, and with filtered params', async () => {
    const payload = makeConstitutionResponse();
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    // 1. No params
    const res1 = await projectsService.getProjectConstitution('NPF/team');
    expect(res1).toEqual(payload);
    const url1 = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url1.pathname).toBe('/api/v1/projects/NPF%2Fteam/constitution');
    expect(url1.search).toBe('');

    // 2. Legacy string section
    await projectsService.getProjectConstitution('NPF', '2. Principios de Arquitectura');
    const url2 = new URL(String(fetchMock.mock.calls[1][0]));
    expect(url2.pathname).toBe('/api/v1/projects/NPF/constitution');
    expect(url2.searchParams.get('section')).toBe('2. Principios de Arquitectura');

    // 3. Omits category='ALL' and blank q/section
    await projectsService.getProjectConstitution('NPF', {
      category: 'ALL',
      q: '   ',
      section: '  ',
    });
    const url3 = new URL(String(fetchMock.mock.calls[2][0]));
    expect(url3.pathname).toBe('/api/v1/projects/NPF/constitution');
    expect(url3.search).toBe('');

    // 4. Sends valid category, trimmed q, and encodes projectRef
    await projectsService.getProjectConstitution('NPF / main', {
      category: 'A',
      q: '  Stitch  ',
    });
    const url4 = new URL(String(fetchMock.mock.calls[3][0]));
    expect(url4.pathname).toBe('/api/v1/projects/NPF%20%2F%20main/constitution');
    expect(url4.searchParams.get('category')).toBe('A');
    expect(url4.searchParams.get('q')).toBe('Stitch');
    expect(url4.searchParams.has('section')).toBe(false);
  });

  it('posts createConstitutionAmendment omitting empty optional fields and encoding projectRef', async () => {
    const responsePayload: ConstitutionAmendmentResponse = {
      change_id: 'ch-1',
      change_key: 'NPF-29.2',
      change_slug: 'amend-audit-retention',
      change_ref: 'NPF-29.2',
      story_id: 'st-1',
      story_key: 'NPF-29',
      repository_id: 'repo-doc',
      repository_name: 'npf-doc-constitution',
      phase: 'PENDING',
      sync_state: 'NOT_CREATED',
      origin: 'NATIVE',
      proposal_draft_markdown: '# Proposal Draft',
      openspec_command: 'openspec new change "amend-audit-retention"',
      created_at: '2026-12-24T05:15:00Z',
    };
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify(responsePayload), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result1 = await projectsService.createConstitutionAmendment('NPF/team', {
      title: '  Aclarar retención  ',
      rationale: '  Necesario para auditoría operativa.  ',
      proposed_change: '  Definir retención mínima de 365 días.  ',
      change_slug: '   ',
      target_section: '',
      target_principles: [],
      story_ref: '  ',
    });

    expect(result1).toEqual(responsePayload);
    const [url1, init1] = fetchMock.mock.calls[0];
    expect(new URL(String(url1)).pathname).toBe(
      '/api/v1/projects/NPF%2Fteam/constitution/amendments',
    );
    expect(init1?.method).toBe('POST');
    expect(JSON.parse(String(init1?.body))).toEqual({
      title: 'Aclarar retención',
      rationale: 'Necesario para auditoría operativa.',
      proposed_change: 'Definir retención mínima de 365 días.',
    });

    await projectsService.createConstitutionAmendment('NPF', {
      title: 'Enmienda Stitch',
      rationale: 'Refinar política de UI',
      proposed_change: 'Actualizar sección [A4]',
      change_slug: 'amend-stitch-policy',
      target_section: '2. Principios de Arquitectura',
      target_principles: ['A4', 'Q4'],
      story_ref: 'NPF-29',
    });

    const body2 = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(body2).toEqual({
      title: 'Enmienda Stitch',
      rationale: 'Refinar política de UI',
      proposed_change: 'Actualizar sección [A4]',
      change_slug: 'amend-stitch-policy',
      target_section: '2. Principios de Arquitectura',
      target_principles: ['A4', 'Q4'],
      story_ref: 'NPF-29',
    });
  });
});
