import { NotificationItem, RealtimeConnectionState } from '../../types';

export interface NotificationActionLink {
  label: string;
  to: string;
  variant: 'primary' | 'secondary';
}

export interface NotificationExternalLink {
  label: string;
  href: string;
}

export interface NotificationResolvedActions {
  primary: NotificationActionLink | null;
  external: NotificationExternalLink | null;
}

export interface NotificationDayGroup {
  key: string;
  label: string;
  dateLabel: string;
  items: NotificationItem[];
}

export interface SseStatusMeta {
  label: string;
  dotClass: string;
  badgeClass: string;
  textClass: string;
}

export function resolveSafeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\/[^/?#]*@/i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      Boolean(parsed.hostname) &&
      parsed.username === '' &&
      parsed.password === ''
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatShortSha(raw: unknown, length = 7): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, length);
}

export function getLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatTimeHHMM(date: Date): string {
  return new Intl.DateTimeFormat('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

function formatShortDayMonth(date: Date): string {
  const formatted = new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
  }).format(date);
  return formatted.replace(/\./g, '');
}

export function formatGroupDateLabel(date: Date): string {
  const formatted = new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
  return formatted.replace(/\./g, '');
}

export function formatRelativeNotificationTime(
  isoDate: string | null | undefined,
  now: Date = new Date(),
): string {
  if (!isoDate) return '—';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';

  const todayKey = getLocalDateKey(now);
  const yesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterdayDate);
  const itemKey = getLocalDateKey(date);

  if (itemKey === todayKey) {
    const diffSec = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000));
    if (diffSec < 60) return 'hace unos segundos';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `hace ${diffMin} min`;
    const diffHours = Math.floor(diffMin / 60);
    return `hace ${diffHours} h`;
  }

  if (itemKey === yesterdayKey) {
    return `Ayer · ${formatTimeHHMM(date)}`;
  }

  return `${formatShortDayMonth(date)} · ${formatTimeHHMM(date)}`;
}

export function groupNotificationsByDay(
  items: NotificationItem[],
  now: Date = new Date(),
): NotificationDayGroup[] {
  if (items.length === 0) return [];

  const todayKey = getLocalDateKey(now);
  const yesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterdayDate);

  const buckets = new Map<
    string,
    { sortKey: string; key: string; label: string; dateLabel: string; items: NotificationItem[] }
  >();

  for (const item of items) {
    const parsed = new Date(item.created_at);
    const validDate = !Number.isNaN(parsed.getTime()) ? parsed : now;
    const dayKey = getLocalDateKey(validDate);

    let groupKey = dayKey;
    let label = formatGroupDateLabel(validDate);
    let dateLabel = 'Anterior';

    if (dayKey === todayKey) {
      groupKey = 'today';
      label = 'Hoy';
      dateLabel = formatGroupDateLabel(validDate);
    } else if (dayKey === yesterdayKey) {
      groupKey = 'yesterday';
      label = 'Ayer';
      dateLabel = formatGroupDateLabel(validDate);
    }

    const existing = buckets.get(groupKey);
    if (existing) {
      existing.items.push(item);
    } else {
      buckets.set(groupKey, {
        sortKey: dayKey,
        key: groupKey,
        label,
        dateLabel,
        items: [item],
      });
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => b.sortKey.localeCompare(a.sortKey))
    .map(({ key, label, dateLabel, items: groupItems }) => ({
      key,
      label,
      dateLabel,
      items: groupItems.slice().sort((a, b) => {
        const aTime = new Date(a.created_at).getTime();
        const bTime = new Date(b.created_at).getTime();
        return (Number.isNaN(bTime) ? 0 : bTime) - (Number.isNaN(aTime) ? 0 : aTime);
      }),
    }));
}

export function resolveNotificationActions(
  item: NotificationItem,
  projectKey: string,
): NotificationResolvedActions {
  const encodedKey = encodeURIComponent(projectKey);
  const metadata = item.metadata ?? {};

  if (item.category === 'QUESTION' || item.event_type === 'BLOCKING_QUESTION_CREATED') {
    return {
      primary: {
        label: 'Responder en Preguntas',
        to: `/questions?project=${encodedKey}`,
        variant: 'primary',
      },
      external: null,
    };
  }

  if (item.category === 'GITHUB_PR') {
    if (item.event_type === 'CI_FAILED') {
      const checkUrl = resolveSafeExternalUrl(metadata.check_url);
      return {
        primary: {
          label: 'Ver en Changes & Repos',
          to: `/projects/${encodedKey}/changes`,
          variant: 'primary',
        },
        external: checkUrl ? { label: 'Ver check CI', href: checkUrl } : null,
      };
    }

    if (item.event_type === 'PR_READY') {
      const prUrl = resolveSafeExternalUrl(metadata.pr_url);
      const prNumber =
        typeof metadata.pr_number === 'number' || typeof metadata.pr_number === 'string'
          ? String(metadata.pr_number).trim()
          : '';
      return {
        primary: {
          label: 'Ver en Changes & Repos',
          to: `/projects/${encodedKey}/changes`,
          variant: 'secondary',
        },
        external: prUrl
          ? { label: prNumber ? `Ver PR #${prNumber}` : 'Ver PR', href: prUrl }
          : null,
      };
    }

    const fallbackUrl =
      resolveSafeExternalUrl(metadata.pr_url) ?? resolveSafeExternalUrl(metadata.check_url);
    return {
      primary: {
        label: 'Ver en Changes & Repos',
        to: `/projects/${encodedKey}/changes`,
        variant: 'secondary',
      },
      external: fallbackUrl ? { label: 'Ver en GitHub', href: fallbackUrl } : null,
    };
  }

  if (item.category === 'OPENSPEC_CHANGE') {
    if (item.event_type === 'STORY_STATUS_CHANGED') {
      return {
        primary: {
          label: 'Abrir en Kanban',
          to: `/projects/${encodedKey}/kanban`,
          variant: 'secondary',
        },
        external: null,
      };
    }
    const targetRef = item.change_key || item.change_slug || 'changes';
    return {
      primary: {
        label: `Inspeccionar ${targetRef}`,
        to: `/projects/${encodedKey}/changes`,
        variant: 'secondary',
      },
      external: null,
    };
  }

  if (item.change_key || item.change_slug) {
    return {
      primary: {
        label: 'Ver en Changes & Repos',
        to: `/projects/${encodedKey}/changes`,
        variant: 'secondary',
      },
      external: null,
    };
  }

  return {
    primary: {
      label: 'Ir al Cockpit',
      to: `/projects/${encodedKey}`,
      variant: 'secondary',
    },
    external: null,
  };
}

export function getSseStatusMeta(state: RealtimeConnectionState): SseStatusMeta {
  if (state === 'CONNECTED') {
    return {
      label: 'Live',
      dotClass: 'bg-emerald-500',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      textClass: 'text-emerald-700',
    };
  }
  if (state === 'CONNECTING' || state === 'RECONNECTING') {
    return {
      label: 'Reconectando',
      dotClass: 'bg-amber-500',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      textClass: 'text-amber-700',
    };
  }
  return {
    label: 'Polling',
    dotClass: 'bg-slate-400',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    textClass: 'text-slate-600',
  };
}
