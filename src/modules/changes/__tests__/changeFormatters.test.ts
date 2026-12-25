import { describe, expect, it } from 'vitest';
import { ApiError } from '../../../services/apiClient';
import { ChangeArtifact, ProjectRole, UserProfileResponse } from '../../../types';
import {
  canGroupChangesForProject,
  canReviewArtifactsForProject,
  classifyArtifactsByPanel,
  getArtifactActionId,
  getArtifactApprovalSourceMeta,
  getArtifactReviewMeta,
  getChangeInspectPath,
  getReviewSummaryMeta,
  getStoryDeepLinkPath,
  getStoryDetailPath,
  mapArtifactReviewError,
  mapChangeDetailError,
  mapChangesLoadError,
  mapGroupChangesError,
  resolveArtifactPanelStage,
  resolveTaskStatus,
} from '../changeFormatters';

function makeProfile(
  role: ProjectRole | null,
  isSystemAdmin = false,
): UserProfileResponse {
  return {
    id: 'u-1',
    username: 'user',
    email: 'user@example.com',
    full_name: 'Usuario Test',
    primary_role: role || 'VIEWER',
    timezone: 'UTC',
    is_active: true,
    is_system_admin: isSystemAdmin,
    notify_blocking_questions: true,
    confirm_on_design_approval: true,
    project_memberships: role
      ? [
          {
            project_id: 'p-1',
            project_key: 'NPF',
            project_name: 'NP Factory',
            project_status: 'ACTIVE',
            role,
          },
        ]
      : [],
    created_at: '2026-12-24T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
  };
}

function makeArtifact(overrides: Partial<ChangeArtifact>): ChangeArtifact {
  return {
    id: 'art-1',
    change_id: 'c-1',
    artifact_id: 'proposal',
    rel_path: 'proposal.md',
    content: '# Proposal',
    source_sha256: '1234567890abcdef',
    review_status: 'UNREVIEWED',
    synced_at: '2026-12-24T00:00:00Z',
    ...overrides,
  };
}

describe('changeFormatters', () => {
  it('enforces fail-closed RBAC for DEVELOPER+ grouping and ARCHITECT+ reviewing', () => {
    expect(canGroupChangesForProject(undefined, false, 'NPF')).toBe(false);
    expect(canGroupChangesForProject(makeProfile('OWNER'), true, 'NPF')).toBe(false);
    expect(canGroupChangesForProject(makeProfile(null), false, 'NPF')).toBe(false);
    expect(canGroupChangesForProject(makeProfile('VIEWER'), false, 'NPF')).toBe(false);
    expect(canGroupChangesForProject(makeProfile('DEVELOPER'), false, 'NPF')).toBe(true);
    expect(canGroupChangesForProject(makeProfile('ARCHITECT'), false, 'NPF')).toBe(true);
    expect(canGroupChangesForProject(makeProfile('OWNER'), false, 'NPF')).toBe(true);
    expect(canGroupChangesForProject(makeProfile(null, true), false, 'OTHER')).toBe(true);

    expect(canReviewArtifactsForProject(undefined, false, 'NPF')).toBe(false);
    expect(canReviewArtifactsForProject(makeProfile('OWNER'), true, 'NPF')).toBe(false);
    expect(canReviewArtifactsForProject(makeProfile('VIEWER'), false, 'NPF')).toBe(false);
    expect(canReviewArtifactsForProject(makeProfile('DEVELOPER'), false, 'NPF')).toBe(false);
    expect(canReviewArtifactsForProject(makeProfile('ARCHITECT'), false, 'NPF')).toBe(true);
    expect(canReviewArtifactsForProject(makeProfile('OWNER'), false, 'NPF')).toBe(true);
    expect(canReviewArtifactsForProject(makeProfile(null, true), false, 'OTHER')).toBe(true);
  });

  it('resolves Task.status with fallback from is_completed', () => {
    expect(resolveTaskStatus({ is_completed: true, status: 'READY' })).toBe('DONE');
    expect(resolveTaskStatus({ is_completed: false, status: 'DONE' })).toBe('DONE');
    expect(resolveTaskStatus({ is_completed: false, status: 'APPLYING' })).toBe('APPLYING');
    expect(resolveTaskStatus({ is_completed: false, status: 'READY' })).toBe('READY');
    expect(resolveTaskStatus({ is_completed: false })).toBe('READY');
    expect(resolveTaskStatus({ is_completed: true })).toBe('DONE');
  });

  it('encodes paths, supports inspect query options, and resolves rel_path-first artifact action id', () => {
    expect(getChangeInspectPath('NPF', { id: 'uuid-1', key: 'npf-web:add-foo' })).toBe(
      '/projects/NPF/changes/npf-web%3Aadd-foo',
    );
    expect(getChangeInspectPath('NPF', { id: 'uuid-1', key: null as unknown as undefined })).toBe(
      '/projects/NPF/changes/uuid-1',
    );
    expect(
      getChangeInspectPath('NPF', { id: 'uuid-1', key: 'NPF-32.1' }, {
        panel: 'specs',
        artifact: 'specs/ui/spec.md',
      }),
    ).toBe('/projects/NPF/changes/NPF-32.1?panel=specs&artifact=specs%2Fui%2Fspec.md');
    expect(resolveArtifactPanelStage('proposal.md')).toBe('proposal');
    expect(resolveArtifactPanelStage('design.md')).toBe('design');
    expect(resolveArtifactPanelStage('specs/ui/spec.md')).toBe('specs');
    expect(resolveArtifactPanelStage('tasks.md')).toBe('tasks');
    expect(resolveArtifactPanelStage('.openspec.yaml')).toBeUndefined();
    expect(getStoryDetailPath('NPF', 'NPF-32')).toBe('/projects/NPF/stories/NPF-32');
    expect(getStoryDeepLinkPath('NPF', 'NPF-32')).toBe('/projects/NPF/stories/NPF-32');
    expect(getArtifactActionId(makeArtifact({ artifact_id: 'design', rel_path: 'design.md' }))).toBe(
      'design.md',
    );
    expect(
      getArtifactActionId(makeArtifact({ artifact_id: 'spec', rel_path: 'specs/a/spec.md' })),
    ).toBe('specs/a/spec.md');
    expect(getArtifactActionId(makeArtifact({ artifact_id: 'fallback-id', rel_path: '   ' }))).toBe(
      'fallback-id',
    );
  });

  it('classifies artifacts into proposal, design, sorted specs, tasks, and extras', () => {
    const classified = classifyArtifactsByPanel([
      makeArtifact({ rel_path: 'specs/z/spec.md', artifact_id: 'spec' }),
      makeArtifact({ rel_path: '.openspec.yaml', artifact_id: 'meta' }),
      makeArtifact({ rel_path: 'tasks.md', artifact_id: 'tasks' }),
      makeArtifact({ rel_path: 'design.md', artifact_id: 'design' }),
      makeArtifact({ rel_path: 'specs/a/spec.md', artifact_id: 'spec' }),
      makeArtifact({ rel_path: 'proposal.md', artifact_id: 'proposal' }),
    ]);

    expect(classified.proposal?.rel_path).toBe('proposal.md');
    expect(classified.design?.rel_path).toBe('design.md');
    expect(classified.tasks?.rel_path).toBe('tasks.md');
    expect(classified.specs.map((s) => s.rel_path)).toEqual([
      'specs/a/spec.md',
      'specs/z/spec.md',
    ]);
    expect(classified.extras.map((e) => e.rel_path)).toEqual(['.openspec.yaml']);
  });

  it('computes artifact review metadata and summary precedence', () => {
    const staleMeta = getArtifactReviewMeta(
      makeArtifact({
        review_status: 'APPROVED',
        is_approval_stale: true,
        approved_by: {
          id: 'u-2',
          username: 'ana',
          full_name: 'Ana Arquitecta',
          name: 'Ana',
          primary_role: 'ARCHITECT',
          role: 'ARCHITECT',
        },
        approved_at: '2026-12-24T01:00:00Z',
      }),
    );
    expect(staleMeta.status).toBe('STALE');
    expect(staleMeta.isStale).toBe(true);
    expect(staleMeta.actorText).toBe('Aprobado por Ana');

    const needsMeta = getArtifactReviewMeta(
      makeArtifact({
        review_status: 'NEEDS_CHANGES',
        requested_changes_reason: 'Falta caso 409',
        requested_changes_by: {
          id: 'u-3',
          username: 'luis',
          full_name: 'Luis',
          name: 'Luis',
          primary_role: 'ARCHITECT',
          role: 'ARCHITECT',
        },
      }),
    );
    expect(needsMeta.status).toBe('NEEDS_CHANGES');
    expect(needsMeta.actorText).toBe('Cambios solicitados por Luis');
    expect(needsMeta.reason).toBe('Falta caso 409');

    expect(
      getReviewSummaryMeta({
        status: 'NEEDS_CHANGES',
        total_count: 3,
        approved_count: 1,
        unreviewed_count: 1,
        needs_changes_count: 1,
        stale_count: 1,
        key_artifacts_approved: false,
      }).status,
    ).toBe('NEEDS_CHANGES');
    expect(
      getReviewSummaryMeta({
        status: 'APPROVED',
        total_count: 3,
        approved_count: 3,
        unreviewed_count: 0,
        needs_changes_count: 0,
        stale_count: 0,
        key_artifacts_approved: true,
      }).label,
    ).toBe('Aprobado (3/3)');
  });

  it('sanitizes errors without exposing stack traces or IPs', () => {
    const rawDetail = 'Traceback http://192.168.31.30:8010 secret-token';
    expect(
      mapChangesLoadError(new ApiError(500, 'INTERNAL', rawDetail)),
    ).not.toContain('192.168.31.30');
    expect(
      mapChangesLoadError(new ApiError(403, 'FORBIDDEN', rawDetail)),
    ).toContain('No tienes permisos');
    expect(
      mapChangeDetailError(new ApiError(404, 'CHANGE_NOT_FOUND', rawDetail)),
    ).toContain('No se encontró');
    expect(
      mapGroupChangesError(new ApiError(409, 'CHANGE_ALREADY_GROUPED', rawDetail)),
    ).toContain('ya pertenecen a otra historia');
    expect(
      mapGroupChangesError(new ApiError(409, 'PROJECT_ARCHIVED_READ_ONLY', rawDetail)),
    ).toContain('archivado');
    expect(
      mapArtifactReviewError(new ApiError(403, 'FORBIDDEN', rawDetail)),
    ).toContain('ARCHITECT');
    const ambiguousMsg = mapArtifactReviewError(
      new ApiError(409, 'AMBIGUOUS_ARTIFACT_ID', rawDetail),
    );
    expect(ambiguousMsg).toContain('Más de un artefacto');
    expect(ambiguousMsg).not.toContain('192.168.31.30');
    expect(ambiguousMsg).not.toContain('secret-token');
    expect(mapArtifactReviewError(new Error('Network down'))).not.toContain('secret-token');
  });

  it('maps approval_source metadata contextually for APPROVED, NEEDS_CHANGES, stale, UNREVIEWED, and null', () => {
    expect(getArtifactApprovalSourceMeta('HUMAN_WEB', 'APPROVED', false)?.label).toBe(
      'Aprobado · Web (HUMAN_WEB)',
    );
    expect(getArtifactApprovalSourceMeta('HUMAN_WEB', 'APPROVED', true)?.label).toBe(
      'Aprobado · Web (HUMAN_WEB)',
    );
    expect(getArtifactApprovalSourceMeta('REVIEWER_AGENT', 'APPROVED')?.label).toBe(
      'Aprobado · Agente revisor (REVIEWER_AGENT)',
    );
    expect(getArtifactApprovalSourceMeta('AUTO_POLICY', 'APPROVED')?.label).toBe(
      'Aprobado · Política auto (AUTO_POLICY)',
    );
    expect(getArtifactApprovalSourceMeta('SERVICE_TOKEN', 'APPROVED')?.label).toBe(
      'Aprobado · Servicio (SERVICE_TOKEN)',
    );

    expect(getArtifactApprovalSourceMeta('HUMAN_WEB', 'NEEDS_CHANGES')?.label).toBe(
      'Ajustes · Web (HUMAN_WEB)',
    );
    expect(getArtifactApprovalSourceMeta('REVIEWER_AGENT', 'NEEDS_CHANGES')?.label).toBe(
      'Ajustes · Agente revisor (REVIEWER_AGENT)',
    );
    expect(getArtifactApprovalSourceMeta('AUTO_POLICY', 'NEEDS_CHANGES')?.label).toBe(
      'Ajustes · Política auto (AUTO_POLICY)',
    );
    expect(getArtifactApprovalSourceMeta('SERVICE_TOKEN', 'NEEDS_CHANGES')?.label).toBe(
      'Ajustes · Servicio (SERVICE_TOKEN)',
    );

    expect(getArtifactApprovalSourceMeta('HUMAN_WEB', 'APPROVED')?.badgeClass).toContain('emerald');
    expect(getArtifactApprovalSourceMeta('HUMAN_WEB', 'NEEDS_CHANGES')?.badgeClass).toContain('red');
    expect(getArtifactApprovalSourceMeta('REVIEWER_AGENT', 'APPROVED')?.badgeClass).toContain('indigo');
    expect(getArtifactApprovalSourceMeta('REVIEWER_AGENT', 'NEEDS_CHANGES')?.badgeClass).toContain('amber');

    expect(getArtifactApprovalSourceMeta(null, 'APPROVED')).toBeNull();
    expect(getArtifactApprovalSourceMeta(undefined, 'NEEDS_CHANGES')).toBeNull();
    expect(getArtifactApprovalSourceMeta('HUMAN_WEB', 'UNREVIEWED')).toBeNull();
    expect(getArtifactApprovalSourceMeta('UNKNOWN_SOURCE', 'APPROVED')).toBeNull();

    const meta = getArtifactReviewMeta(
      makeArtifact({
        review_status: 'APPROVED',
        approved_by: null,
        approval_source: 'REVIEWER_AGENT',
      }),
    );
    expect(meta.actorText).toBeNull();
    expect(meta.sourceMeta?.label).toBe('Aprobado · Agente revisor (REVIEWER_AGENT)');
  });
});
