import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BellOff,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GitBranch,
  GitMerge,
  HelpCircle,
  History,
  Inbox,
  Kanban,
  Loader2,
  MailOpen,
  RefreshCw,
  Search,
  Send,
  Server,
  SlidersHorizontal,
} from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import {
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useProjectNotificationsQuery,
} from '../../hooks/useNotificationsQuery';
import { useProjectSettingsQuery } from '../../hooks/useProjectSettingsQuery';
import { ApiError } from '../../services/apiClient';
import { projectsService } from '../../services/projectsService';
import { ListNotificationsParams, NotificationCategory, NotificationItem } from '../../types';
import { useRealtimeEvents } from '../realtime/RealtimeEventsContext';
import {
  formatRelativeNotificationTime,
  formatShortSha,
  getSseStatusMeta,
  groupNotificationsByDay,
  resolveNotificationActions,
} from './notificationUtils';

const PAGE_SIZE = 50;
const SEARCH_DEBOUNCE_MS = 250;

type FilterKey = 'ALL' | 'UNREAD' | NotificationCategory;

interface InlineFeedback {
  kind: 'success' | 'error';
  message: string;
}

interface NotificationsViewProps {
  projectKey?: string;
}

function getSafeErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 403 || error.code === 'FORBIDDEN') {
      return 'No tienes permisos para consultar o actualizar las notificaciones de este proyecto.';
    }
    if (error.status === 404) {
      return 'No se encontró el recurso solicitado en este proyecto.';
    }
    return fallback;
  }
  return 'No se pudo conectar con el servidor. Verifica la conectividad e intenta nuevamente.';
}

function getSeverityBadgeVariant(
  item: NotificationItem,
): 'destructive' | 'success' | 'warning' | 'secondary' {
  const sev = String(item.severity || '').toUpperCase();
  if (sev === 'ERROR' || item.event_type === 'CI_FAILED') return 'destructive';
  if (sev === 'SUCCESS' || item.event_type === 'PR_READY') return 'success';
  if (sev === 'WARNING' || item.category === 'QUESTION') return 'warning';
  return 'secondary';
}

function renderItemIcon(item: NotificationItem) {
  const sev = String(item.severity || '').toUpperCase();

  if (item.category === 'GITHUB_PR') {
    if (item.event_type === 'CI_FAILED' || sev === 'ERROR') {
      return (
        <div className="w-10 h-10 rounded-lg bg-red-100 text-red-700 flex items-center justify-center shrink-0 mt-0.5">
          <AlertCircle className="w-5 h-5" aria-hidden="true" />
        </div>
      );
    }
    if (item.event_type === 'PR_READY') {
      return (
        <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 mt-0.5">
          <GitMerge className="w-5 h-5" aria-hidden="true" />
        </div>
      );
    }
    return (
      <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 mt-0.5">
        <GitBranch className="w-5 h-5" aria-hidden="true" />
      </div>
    );
  }

  if (item.category === 'QUESTION') {
    return (
      <div className="w-10 h-10 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
        <HelpCircle className="w-5 h-5" aria-hidden="true" />
      </div>
    );
  }

  if (item.category === 'OPENSPEC_CHANGE') {
    if (item.event_type === 'STORY_STATUS_CHANGED') {
      return (
        <div className="w-10 h-10 rounded-lg bg-slate-100 text-indigo-700 flex items-center justify-center shrink-0 mt-0.5">
          <Kanban className="w-5 h-5" aria-hidden="true" />
        </div>
      );
    }
    if (sev === 'SUCCESS') {
      return (
        <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
          <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
        </div>
      );
    }
    return (
      <div className="w-10 h-10 rounded-lg bg-slate-100 text-indigo-700 flex items-center justify-center shrink-0 mt-0.5">
        <History className="w-5 h-5" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
      <RefreshCw className="w-5 h-5" aria-hidden="true" />
    </div>
  );
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({ projectKey: propProjectKey }) => {
  const params = useParams<{ projectKey: string }>();
  const projectKey = propProjectKey ?? params.projectKey ?? '';
  const encodedKey = encodeURIComponent(projectKey);

  const { connectionState } = useRealtimeEvents();
  const sseMeta = getSseStatusMeta(connectionState);

  const [activeFilter, setActiveFilter] = useState<FilterKey>('ALL');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [offset, setOffset] = useState<number>(0);
  const [feedback, setFeedback] = useState<InlineFeedback | null>(null);
  const [mutatingId, setMutatingId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setOffset(0);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setOffset(0);
    setFeedback(null);
  }, [projectKey]);

  const queryParams = useMemo<ListNotificationsParams>(() => {
    const next: ListNotificationsParams = {
      limit: PAGE_SIZE,
      offset,
    };
    if (activeFilter === 'UNREAD') {
      next.unread_only = true;
    } else if (activeFilter !== 'ALL') {
      next.category = activeFilter;
      next.unread_only = false;
    }
    if (debouncedQuery) {
      next.q = debouncedQuery;
    }
    return next;
  }, [activeFilter, debouncedQuery, offset]);

  const projectQuery = useQuery({
    queryKey: ['project', projectKey],
    queryFn: () => projectsService.getProject(projectKey),
    enabled: !!projectKey,
  });

  const notificationsQuery = useProjectNotificationsQuery(projectKey, queryParams);
  const settingsQuery = useProjectSettingsQuery(projectKey);

  const markReadMutation = useMarkNotificationReadMutation(projectKey);
  const markAllReadMutation = useMarkAllNotificationsReadMutation(projectKey);

  const data = notificationsQuery.data;
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const limit = data?.limit ?? PAGE_SIZE;
  const counts = data?.counts ?? {
    all: 0,
    unread: 0,
    GITHUB_PR: 0,
    OPENSPEC_CHANGE: 0,
    QUESTION: 0,
    SYSTEM: 0,
  };
  const summary = data?.summary ?? {
    active_blockers_count: 0,
    pending_prs_count: 0,
    last_synced_at: null,
  };

  const dayGroups = useMemo(() => groupNotificationsByDay(items), [items]);
  const hasActiveFilters = activeFilter !== 'ALL' || debouncedQuery.length > 0;

  const settings = settingsQuery.data;
  const hasTelegramConfigured = Boolean(
    settings?.has_telegram_bot_token && settings?.telegram_chat_id?.trim(),
  );

  const handleSelectFilter = (nextFilter: FilterKey) => {
    setActiveFilter(nextFilter);
    setOffset(0);
  };

  const handleClearFilters = () => {
    setActiveFilter('ALL');
    setSearchInput('');
    setDebouncedQuery('');
    setOffset(0);
  };

  const handleMarkRead = async (notificationId: string) => {
    setFeedback(null);
    setMutatingId(notificationId);
    try {
      await markReadMutation.mutateAsync(notificationId);
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: getSafeErrorMessage(err, 'No se pudo marcar la notificación como leída.'),
      });
    } finally {
      setMutatingId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (counts.unread === 0 || markAllReadMutation.isPending) return;
    setFeedback(null);
    try {
      const result = await markAllReadMutation.mutateAsync(undefined);
      const count = result.marked_read_count;
      setFeedback({
        kind: 'success',
        message:
          count === 1
            ? 'Se marcó 1 notificación como leída.'
            : `Se marcaron ${count} notificaciones como leídas.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: getSafeErrorMessage(
          err,
          'No se pudieron marcar todas las notificaciones como leídas.',
        ),
      });
    }
  };

  const filterItems: Array<{
    key: FilterKey;
    label: string;
    count: number;
    icon: React.FC<{ className?: string }>;
    badgeClass: string;
  }> = [
    {
      key: 'ALL',
      label: 'Todas',
      count: counts.all,
      icon: Inbox,
      badgeClass: 'bg-white text-indigo-700',
    },
    {
      key: 'UNREAD',
      label: 'No leídas',
      count: counts.unread,
      icon: MailOpen,
      badgeClass: 'bg-red-100 text-red-700',
    },
    {
      key: 'GITHUB_PR',
      label: 'GitHub & PRs',
      count: counts.GITHUB_PR,
      icon: GitBranch,
      badgeClass: 'bg-slate-100 text-slate-700',
    },
    {
      key: 'OPENSPEC_CHANGE',
      label: 'Changes OpenSpec',
      count: counts.OPENSPEC_CHANGE,
      icon: History,
      badgeClass: 'bg-slate-100 text-slate-700',
    },
    {
      key: 'QUESTION',
      label: 'Preguntas',
      count: counts.QUESTION,
      icon: HelpCircle,
      badgeClass: 'bg-amber-100 text-amber-800',
    },
    {
      key: 'SYSTEM',
      label: 'Sistema',
      count: counts.SYSTEM,
      icon: Server,
      badgeClass: 'bg-slate-100 text-slate-700',
    },
  ];

  const pageStart = total === 0 ? 0 : offset + 1;
  const pageEnd = Math.min(offset + items.length, total);
  const canPrev = offset > 0;
  const canNext = offset + limit < total;

  return (
    <div data-container="notifications-view" className="space-y-6 pb-8">
      {/* Project Context Strip */}
      <div
        data-container="notifications-header"
        className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 px-5 py-4 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
      >
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <Link
            to={`/projects/${encodedKey}`}
            aria-label="Volver al Cockpit"
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </Link>
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-indigo-700 text-white tracking-wide shrink-0">
              {projectKey}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-none">
                  Centro de Notificaciones
                </h1>
                <span
                  data-container="notifications-sse-status"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-mono font-medium ${sseMeta.badgeClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${sseMeta.dotClass}`} aria-hidden="true" />
                  <span>{sseMeta.label}</span>
                </span>
                {projectQuery.data?.name && (
                  <span className="hidden sm:inline font-mono text-xs text-indigo-800 truncate">
                    {projectQuery.data.name}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Eventos de pipelines OpenSpec, PRs de GitHub, preguntas bloqueantes y sincronización en tiempo real.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start lg:self-auto shrink-0">
          <Link
            to={`/projects/${encodedKey}/settings#sec-webhooks`}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-medium transition-colors shadow-sm"
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            <span>Preferencias</span>
          </Link>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={counts.unread === 0 || markAllReadMutation.isPending}
            aria-busy={markAllReadMutation.isPending}
            onClick={() => void handleMarkAllRead()}
            className="gap-2 h-9 px-3.5 text-xs"
          >
            {markAllReadMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCheck className="w-4 h-4" aria-hidden="true" />
            )}
            <span>Marcar todo como leído</span>
          </Button>
        </div>
      </div>

      {/* 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sidebar */}
        <aside data-container="notifications-sidebar" className="lg:col-span-3 flex flex-col gap-5">
          {/* Filters Card */}
          <Card data-container="notifications-filters" className="p-3">
            <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Categorías
            </div>
            <nav aria-label="Filtros de notificaciones" className="flex flex-col gap-1 mt-1">
              {filterItems.map((entry) => {
                const Icon = entry.icon;
                const isActive = activeFilter === entry.key;
                return (
                  <button
                    key={entry.key}
                    type="button"
                    aria-pressed={isActive}
                    data-filter={entry.key}
                    onClick={() => handleSelectFilter(entry.key)}
                    className={`w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center justify-between transition-colors ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-700 font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{entry.label}</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-mono text-[11px] font-semibold ${
                        isActive ? 'bg-white text-indigo-700 border border-indigo-200' : entry.badgeClass
                      }`}
                    >
                      {entry.count}
                    </span>
                  </button>
                );
              })}
            </nav>
          </Card>

          {/* Operational Summary */}
          <div
            data-container="notifications-summary-card"
            className="bg-slate-100/70 border border-slate-200 rounded-xl p-4 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">Resumen operativo</span>
              <span className={`inline-flex items-center gap-1 font-mono text-[11px] font-medium ${sseMeta.textClass}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${sseMeta.dotClass}`} aria-hidden="true" />
                {sseMeta.label}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-white border border-slate-200 rounded-lg p-3">
                <div className="text-xl font-bold text-red-700 tabular-nums">
                  {summary.active_blockers_count}
                </div>
                <div className="text-[11px] text-slate-500">Bloqueantes</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-3">
                <div className="text-xl font-bold text-indigo-700 tabular-nums">
                  {summary.pending_prs_count}
                </div>
                <div className="text-[11px] text-slate-500">PRs en espera</div>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2 font-mono text-[11px] text-slate-600">
              <span>Última sincronización</span>
              <span className="text-right">
                {formatRelativeNotificationTime(summary.last_synced_at)}
              </span>
            </div>
          </div>

          {/* Telegram Channel Card */}
          <Card data-container="notifications-telegram-card" className="p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <span className="text-xs font-semibold text-slate-900 truncate">Canal Telegram</span>
              </div>
              {!settingsQuery.isLoading && !settingsQuery.isError && (
                <Badge variant={hasTelegramConfigured ? 'success' : 'secondary'} className="text-[10px]">
                  {hasTelegramConfigured ? 'Activo' : 'Sin configurar'}
                </Badge>
              )}
            </div>

            {settingsQuery.isLoading ? (
              <p className="text-xs text-slate-500">Cargando estado del canal...</p>
            ) : settingsQuery.isError ? (
              <p className="text-xs text-slate-500">
                No se pudo consultar el estado de Telegram en este momento.
              </p>
            ) : hasTelegramConfigured ? (
              <>
                <div className="font-mono text-xs text-indigo-700 font-semibold break-all">
                  {settings?.telegram_chat_id}
                </div>
                <p className="text-xs text-slate-500">
                  Canal configurado para enviar alertas del proyecto {projectKey}.
                </p>
              </>
            ) : (
              <p className="text-xs text-slate-500">
                Configura el Chat ID y el Bot Token para recibir alertas humanas de {projectKey} en Telegram.
              </p>
            )}

            <Link
              to={`/projects/${encodedKey}/settings#sec-webhooks`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline pt-1"
            >
              <span>Configurar canal</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </Card>
        </aside>

        {/* Right Feed Column */}
        <section data-container="notifications-feed" className="lg:col-span-9 flex flex-col gap-5">
          {/* Search Bar */}
          <Card
            data-container="notifications-search-bar"
            className="p-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="relative flex-1 min-w-[220px]">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Buscar notificaciones"
                placeholder="Buscar por change, repositorio, PR o mensaje..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-9 bg-slate-50 border-slate-200"
              />
            </div>
            <span className="font-mono text-xs text-slate-500 px-2">
              {total === 1
                ? '1 evento mostrado'
                : items.length !== total
                  ? `${items.length} de ${total} eventos`
                  : `${total} eventos mostrados`}
            </span>
          </Card>

          {/* Inline Action Feedback */}
          {feedback && (
            <div
              data-container="notifications-feedback"
              role={feedback.kind === 'error' ? 'alert' : 'status'}
              className={`flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm ${
                feedback.kind === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              {feedback.kind === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" aria-hidden="true" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {/* Loading State */}
          {notificationsQuery.isLoading ? (
            <Card className="p-10 text-center text-slate-500 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-600" aria-hidden="true" />
              <span className="text-sm">Cargando notificaciones de {projectKey}...</span>
            </Card>
          ) : notificationsQuery.isError ? (
            /* Error State */
            <Card
              data-container="notifications-error-state"
              role="alert"
              className="p-8 border-red-200 bg-red-50/50 text-center flex flex-col items-center gap-3"
            >
              <AlertCircle className="w-8 h-8 text-red-600" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-red-900">
                  No se pudieron cargar las notificaciones
                </h2>
                <p className="text-sm text-red-700">
                  {getSafeErrorMessage(
                    notificationsQuery.error,
                    'Ocurrió un error al consultar las notificaciones del proyecto.',
                  )}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void notificationsQuery.refetch()}
                className="gap-1.5 border-red-300 text-red-800 hover:bg-red-100"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reintentar</span>
              </Button>
            </Card>
          ) : items.length === 0 ? (
            /* Empty State (Global vs Filtered) */
            <Card
              data-container="notifications-empty-state"
              className="p-10 text-center flex flex-col items-center gap-3"
            >
              <BellOff className="w-9 h-9 text-slate-400" aria-hidden="true" />
              {counts.all === 0 && !hasActiveFilters ? (
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-slate-900">
                    Sin notificaciones registradas aún
                  </h2>
                  <p className="text-sm text-slate-500">
                    Cuando ocurran sincronizaciones, preguntas bloqueantes o eventos de GitHub en {projectKey}, aparecerán aquí.
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold text-slate-900">
                      No hay notificaciones que coincidan
                    </h2>
                    <p className="text-sm text-slate-500">
                      Prueba cambiando el filtro de categoría o el término de búsqueda.
                    </p>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={handleClearFilters}>
                    Limpiar filtros
                  </Button>
                </>
              )}
            </Card>
          ) : (
            /* Day Groups */
            <div className="flex flex-col gap-6">
              {dayGroups.map((group) => (
                <div
                  key={group.key}
                  data-container="notifications-group"
                  data-group={group.key}
                  className="flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-sm font-semibold text-slate-900">{group.label}</h2>
                    <span className="font-mono text-xs text-slate-500">{group.dateLabel}</span>
                  </div>

                  <Card className="divide-y divide-slate-200 overflow-hidden">
                    {group.items.map((item) => {
                      const actions = resolveNotificationActions(item, projectKey);
                      const isUnread = !item.is_read;
                      const metadata = item.metadata ?? {};
                      const workflowName =
                        typeof metadata.workflow_name === 'string' ? metadata.workflow_name : null;
                      const commitSha = formatShortSha(metadata.commit_sha);
                      const conclusion =
                        typeof metadata.conclusion === 'string' ? metadata.conclusion : null;
                      const prNumber =
                        typeof metadata.pr_number === 'number' ||
                        typeof metadata.pr_number === 'string'
                          ? String(metadata.pr_number)
                          : null;
                      const artifactVersion =
                        typeof metadata.artifact_version === 'string'
                          ? metadata.artifact_version
                          : null;
                      const targetBranch =
                        typeof metadata.target_branch === 'string' ? metadata.target_branch : null;
                      const isItemMutating =
                        mutatingId === item.id && markReadMutation.isPending;

                      return (
                        <article
                          key={item.id}
                          data-container="notification-item"
                          data-category={item.category}
                          data-unread={String(isUnread)}
                          className={`p-5 flex items-start gap-4 transition-colors ${
                            isUnread ? 'bg-indigo-50/30 hover:bg-indigo-50/50' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          {renderItemIcon(item)}

                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                {isUnread && (
                                  <span
                                    aria-label="No leída"
                                    className="w-2 h-2 rounded-full bg-indigo-600 shrink-0"
                                  />
                                )}
                                <h3 className="text-sm font-semibold text-slate-900">
                                  {item.title}
                                </h3>
                                {item.badge_label && (
                                  <Badge
                                    variant={getSeverityBadgeVariant(item)}
                                    className="font-mono text-[10px] px-2 py-0"
                                  >
                                    {item.badge_label}
                                  </Badge>
                                )}
                              </div>
                              <span className="font-mono text-xs text-slate-500 shrink-0">
                                {formatRelativeNotificationTime(item.created_at)}
                              </span>
                            </div>

                            <p className="text-sm text-slate-600 mt-1">{item.message}</p>

                            {/* Structured metadata chips */}
                            {(workflowName ||
                              commitSha ||
                              conclusion ||
                              prNumber ||
                              artifactVersion ||
                              targetBranch ||
                              item.repository_name ||
                              item.change_key ||
                              item.story_key) && (
                              <div className="flex flex-wrap items-center gap-2 mt-2.5 text-[11px] font-mono text-slate-600">
                                {item.repository_name && (
                                  <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                                    {item.repository_name}
                                  </span>
                                )}
                                {item.story_key && (
                                  <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                                    {item.story_key}
                                  </span>
                                )}
                                {item.change_key && (
                                  <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    {item.change_key}
                                  </span>
                                )}
                                {workflowName && (
                                  <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                                    {workflowName}
                                  </span>
                                )}
                                {commitSha && (
                                  <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                                    {commitSha}
                                  </span>
                                )}
                                {conclusion && (
                                  <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                                    {conclusion}
                                  </span>
                                )}
                                {prNumber && (
                                  <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    PR #{prNumber}
                                  </span>
                                )}
                                {artifactVersion && (
                                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    {artifactVersion}
                                  </span>
                                )}
                                {targetBranch && (
                                  <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                                    → {targetBranch}
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Actions Row */}
                            <div className="flex flex-wrap items-center gap-2.5 mt-3">
                              {actions.primary && (
                                <Link
                                  to={actions.primary.to}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                                    actions.primary.variant === 'primary'
                                      ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                                      : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  <span>{actions.primary.label}</span>
                                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                                </Link>
                              )}

                              {actions.external && (
                                <a
                                  href={actions.external.href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-medium transition-colors"
                                >
                                  <span>{actions.external.label}</span>
                                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                </a>
                              )}

                              {isUnread && (
                                <button
                                  type="button"
                                  disabled={isItemMutating}
                                  onClick={() => void handleMarkRead(item.id)}
                                  className="ml-auto text-xs font-semibold text-indigo-700 hover:underline disabled:opacity-50"
                                >
                                  {isItemMutating ? 'Marcando...' : 'Marcar como leída'}
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </Card>
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {total > limit && (
            <div
              data-container="notifications-pagination"
              className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-sm"
            >
              <span className="text-xs text-slate-600 font-mono">
                Mostrando {pageStart}–{pageEnd} de {total}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!canPrev}
                  onClick={() => setOffset(Math.max(0, offset - limit))}
                  className="gap-1 text-xs"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Anterior</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!canNext}
                  onClick={() => setOffset(offset + limit)}
                  className="gap-1 text-xs"
                >
                  <span>Siguiente</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
