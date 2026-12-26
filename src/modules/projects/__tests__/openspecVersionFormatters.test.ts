import { describe, expect, it } from 'vitest';
import {
  formatOpenSpecCountsTooltip,
  formatOpenSpecVersion,
  getOpenSpecStatusMeta,
  resolveProjectOpenSpecStatus,
  resolveRepositoryOpenSpecStatus,
  resolveSummaryOpenSpecStatus,
} from '../openspecVersionFormatters';

describe('openspecVersionFormatters', () => {
  it('formats OpenSpec versions with v prefix and handles empty/null', () => {
    expect(formatOpenSpecVersion('2.4.2')).toBe('v2.4.2');
    expect(formatOpenSpecVersion('v2.4.2')).toBe('v2.4.2');
    expect(formatOpenSpecVersion('  2.4.1  ')).toBe('v2.4.1');
    expect(formatOpenSpecVersion('')).toBeNull();
    expect(formatOpenSpecVersion('   ')).toBeNull();
    expect(formatOpenSpecVersion(null)).toBeNull();
    expect(formatOpenSpecVersion(undefined)).toBeNull();
  });

  it('resolves all 4 explicit project statuses and safe legacy fallbacks', () => {
    expect(
      resolveProjectOpenSpecStatus({ openspec_version_status: 'UP_TO_DATE', is_openspec_outdated: true }),
    ).toBe('UP_TO_DATE');
    expect(resolveProjectOpenSpecStatus({ openspec_version_status: 'OUTDATED' })).toBe('OUTDATED');
    expect(resolveProjectOpenSpecStatus({ openspec_version_status: 'PARTIAL' })).toBe('PARTIAL');
    expect(resolveProjectOpenSpecStatus({ openspec_version_status: 'UNKNOWN' })).toBe('UNKNOWN');

    // Legacy fallbacks when openspec_version_status is omitted
    expect(
      resolveProjectOpenSpecStatus({ is_openspec_outdated: true, openspec_version: '2.3.0' }),
    ).toBe('OUTDATED');
    expect(
      resolveProjectOpenSpecStatus({ is_openspec_outdated: false, openspec_version: '2.4.2' }),
    ).toBe('UP_TO_DATE');
    expect(
      resolveProjectOpenSpecStatus({ is_openspec_outdated: false, openspec_version: null }),
    ).toBe('UNKNOWN');
    expect(
      resolveProjectOpenSpecStatus({ is_openspec_outdated: false, openspec_version: '   ' }),
    ).toBe('UNKNOWN');
  });

  it('resolves summary OpenSpec status in strict parity with backend domain.py', () => {
    // Explicit status takes precedence
    expect(
      resolveSummaryOpenSpecStatus({
        openspec_version_status: 'PARTIAL',
        target_openspec_version: null,
        total_projects_count: 0,
        outdated_projects_count: 0,
      }),
    ).toBe('PARTIAL');

    // Missing/empty/invalid target_openspec_version or total_projects_count <= 0 -> UNKNOWN
    expect(
      resolveSummaryOpenSpecStatus({
        target_openspec_version: null,
        total_projects_count: 2,
        outdated_projects_count: 1,
        up_to_date_projects_count: 1,
      }),
    ).toBe('UNKNOWN');
    expect(
      resolveSummaryOpenSpecStatus({
        target_openspec_version: '   ',
        total_projects_count: 2,
        outdated_projects_count: 0,
        up_to_date_projects_count: 2,
      }),
    ).toBe('UNKNOWN');
    expect(
      resolveSummaryOpenSpecStatus({
        target_openspec_version: '2.4',
        total_projects_count: 2,
        outdated_projects_count: 0,
        up_to_date_projects_count: 2,
      }),
    ).toBe('UNKNOWN');
    expect(
      resolveSummaryOpenSpecStatus({
        target_openspec_version: '2.4.2',
        total_projects_count: 0,
        outdated_projects_count: 0,
        up_to_date_projects_count: 1,
      }),
    ).toBe('UNKNOWN');

    // OUTDATED > PARTIAL > UP_TO_DATE > UNKNOWN
    expect(
      resolveSummaryOpenSpecStatus({
        target_openspec_version: '2.4.2',
        total_projects_count: 3,
        outdated_projects_count: 1,
        partial_projects_count: 1,
        up_to_date_projects_count: 1,
      }),
    ).toBe('OUTDATED');
    expect(
      resolveSummaryOpenSpecStatus({
        target_openspec_version: '2.4.2',
        total_projects_count: 2,
        outdated_projects_count: 0,
        partial_projects_count: 1,
        up_to_date_projects_count: 1,
        unknown_projects_count: 0,
      }),
    ).toBe('PARTIAL');
    expect(
      resolveSummaryOpenSpecStatus({
        target_openspec_version: '2.4.2',
        total_projects_count: 2,
        outdated_projects_count: 0,
        partial_projects_count: 0,
        up_to_date_projects_count: 1,
        unknown_projects_count: 1,
      }),
    ).toBe('PARTIAL');
    expect(
      resolveSummaryOpenSpecStatus({
        target_openspec_version: '2.4.2',
        total_projects_count: 2,
        outdated_projects_count: 0,
        partial_projects_count: 0,
        up_to_date_projects_count: 2,
        unknown_projects_count: 0,
      }),
    ).toBe('UP_TO_DATE');
    expect(
      resolveSummaryOpenSpecStatus({
        target_openspec_version: '2.4.2',
        total_projects_count: 2,
        outdated_projects_count: 0,
        partial_projects_count: 0,
        up_to_date_projects_count: 0,
        unknown_projects_count: 2,
      }),
    ).toBe('UNKNOWN');
  });

  it('resolves repository statuses strictly and defaults fail-safe to UNKNOWN', () => {
    expect(resolveRepositoryOpenSpecStatus({ openspec_version_status: 'UP_TO_DATE' })).toBe(
      'UP_TO_DATE',
    );
    expect(resolveRepositoryOpenSpecStatus({ openspec_version_status: 'OUTDATED' })).toBe(
      'OUTDATED',
    );
    expect(resolveRepositoryOpenSpecStatus({ openspec_version_status: 'UNKNOWN' })).toBe('UNKNOWN');
    expect(resolveRepositoryOpenSpecStatus({})).toBe('UNKNOWN');
    expect(
      resolveRepositoryOpenSpecStatus({
        openspec_version_status: 'PARTIAL' as unknown as 'UNKNOWN',
      }),
    ).toBe('UNKNOWN');
  });

  it('returns distinct status metadata and Spanish count tooltips', () => {
    expect(getOpenSpecStatusMeta('UP_TO_DATE').label).toBe('Al día');
    expect(getOpenSpecStatusMeta('UP_TO_DATE').badgeClass).toContain('emerald');
    expect(getOpenSpecStatusMeta('OUTDATED').label).toBe('Desactualizado');
    expect(getOpenSpecStatusMeta('OUTDATED').badgeClass).toContain('amber');
    expect(getOpenSpecStatusMeta('PARTIAL').label).toBe('Parcial');
    expect(getOpenSpecStatusMeta('PARTIAL').badgeClass).toContain('sky');
    expect(getOpenSpecStatusMeta('UNKNOWN').label).toBe('Sin verificar');
    expect(getOpenSpecStatusMeta('UNKNOWN').badgeClass).toContain('slate');

    expect(
      formatOpenSpecCountsTooltip({
        upToDate: 4,
        outdated: 1,
        unknown: 2,
        targetVersion: '2.4.2',
      }),
    ).toBe('Repositorios OpenSpec: 4 al día · 1 desact. · 2 sin verif. (objetivo: v2.4.2)');
    expect(formatOpenSpecCountsTooltip({ targetVersion: '2.4.2' })).toBe(
      'Estado OpenSpec (objetivo: v2.4.2)',
    );
    expect(formatOpenSpecCountsTooltip({})).toBe('Estado OpenSpec');
  });
});
