import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  type LucideIcon,
} from 'lucide-react';
import {
  OpenSpecVersionStatus,
  Project,
  ProjectRepository,
  ProjectsSummaryResponse,
  RepositoryOpenSpecVersionStatus,
} from '../../types';

const VALID_OPENSPEC_VERSION_STATUSES: ReadonlySet<OpenSpecVersionStatus> = new Set([
  'UP_TO_DATE',
  'OUTDATED',
  'PARTIAL',
  'UNKNOWN',
]);

const VALID_REPOSITORY_OPENSPEC_VERSION_STATUSES: ReadonlySet<RepositoryOpenSpecVersionStatus> =
  new Set(['UP_TO_DATE', 'OUTDATED', 'UNKNOWN']);

export interface OpenSpecStatusMeta {
  status: OpenSpecVersionStatus;
  label: string;
  badgeClass: string;
  icon: LucideIcon;
}

const OPENSPEC_STATUS_META: Record<OpenSpecVersionStatus, OpenSpecStatusMeta> = {
  UP_TO_DATE: {
    status: 'UP_TO_DATE',
    label: 'Al día',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: CheckCircle2,
  },
  OUTDATED: {
    status: 'OUTDATED',
    label: 'Desactualizado',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: AlertTriangle,
  },
  PARTIAL: {
    status: 'PARTIAL',
    label: 'Parcial',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    icon: AlertCircle,
  },
  UNKNOWN: {
    status: 'UNKNOWN',
    label: 'Sin verificar',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    icon: HelpCircle,
  },
};

function parseSemVerCore(version?: string | null): [number, number, number] | null {
  if (!version) return null;
  const trimmed = version.trim();
  if (!trimmed) return null;
  const withoutPrefix = trimmed.replace(/^v/i, '');
  const core = withoutPrefix.split('-', 1)[0].split('+', 1)[0];
  const parts = core.split('.');
  if (parts.length !== 3) return null;
  if (!parts.every((part) => /^\d+$/.test(part))) return null;
  return [Number(parts[0]), Number(parts[1]), Number(parts[2])];
}

export function formatOpenSpecVersion(version?: string | null): string | null {
  if (!version) return null;
  const trimmed = version.trim();
  if (!trimmed) return null;
  return trimmed.startsWith('v') ? trimmed : `v${trimmed}`;
}

export function resolveProjectOpenSpecStatus(
  project: Pick<Project, 'openspec_version_status' | 'is_openspec_outdated' | 'openspec_version'>,
): OpenSpecVersionStatus {
  if (
    project.openspec_version_status &&
    VALID_OPENSPEC_VERSION_STATUSES.has(project.openspec_version_status)
  ) {
    return project.openspec_version_status;
  }
  if (project.is_openspec_outdated) {
    return 'OUTDATED';
  }
  if (project.openspec_version && project.openspec_version.trim() !== '') {
    return 'UP_TO_DATE';
  }
  return 'UNKNOWN';
}

export function resolveSummaryOpenSpecStatus(
  summary: Pick<
    ProjectsSummaryResponse,
    | 'openspec_version_status'
    | 'target_openspec_version'
    | 'total_projects_count'
    | 'outdated_projects_count'
    | 'partial_projects_count'
    | 'up_to_date_projects_count'
    | 'unknown_projects_count'
  >,
): OpenSpecVersionStatus {
  if (
    summary.openspec_version_status &&
    VALID_OPENSPEC_VERSION_STATUSES.has(summary.openspec_version_status)
  ) {
    return summary.openspec_version_status;
  }
  if (
    !summary.target_openspec_version?.trim() ||
    !parseSemVerCore(summary.target_openspec_version) ||
    summary.total_projects_count <= 0
  ) {
    return 'UNKNOWN';
  }
  if (summary.outdated_projects_count > 0) {
    return 'OUTDATED';
  }
  const partialCount = summary.partial_projects_count ?? 0;
  const upToDateCount = summary.up_to_date_projects_count ?? 0;
  const unknownCount = summary.unknown_projects_count ?? 0;
  if (partialCount > 0 || (upToDateCount > 0 && unknownCount > 0)) {
    return 'PARTIAL';
  }
  if (upToDateCount > 0) {
    return 'UP_TO_DATE';
  }
  return 'UNKNOWN';
}

export function resolveRepositoryOpenSpecStatus(
  repo: Pick<ProjectRepository, 'openspec_version_status'>,
): RepositoryOpenSpecVersionStatus {
  if (
    repo.openspec_version_status &&
    VALID_REPOSITORY_OPENSPEC_VERSION_STATUSES.has(repo.openspec_version_status)
  ) {
    return repo.openspec_version_status;
  }
  return 'UNKNOWN';
}

export function getOpenSpecStatusMeta(status: OpenSpecVersionStatus): OpenSpecStatusMeta {
  return OPENSPEC_STATUS_META[status] ?? OPENSPEC_STATUS_META.UNKNOWN;
}

export interface OpenSpecCountsTooltipParams {
  upToDate?: number | null;
  outdated?: number | null;
  unknown?: number | null;
  targetVersion?: string | null;
}

export function formatOpenSpecCountsTooltip({
  upToDate,
  outdated,
  unknown,
  targetVersion,
}: OpenSpecCountsTooltipParams): string {
  const parts: string[] = [];
  const hasCounts =
    typeof upToDate === 'number' ||
    typeof outdated === 'number' ||
    typeof unknown === 'number';
  if (hasCounts) {
    parts.push(`${upToDate ?? 0} al día`);
    parts.push(`${outdated ?? 0} desact.`);
    parts.push(`${unknown ?? 0} sin verif.`);
  }
  const formattedTarget = formatOpenSpecVersion(targetVersion);
  const summary = parts.length > 0 ? `Repositorios OpenSpec: ${parts.join(' · ')}` : 'Estado OpenSpec';
  return formattedTarget ? `${summary} (objetivo: ${formattedTarget})` : summary;
}
