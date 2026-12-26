import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { QueryClient, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { ApiError } from '../../services/apiClient';
import { eventsService } from '../../services/eventsService';
import { RealtimeConnectionState, SseEnvelope, SseEventType } from '../../types';

const BACKOFF_DELAYS_MS = [1000, 2000, 4000, 8000, 15000, 30000] as const;

const DOMAIN_SSE_EVENTS: ReadonlyArray<Exclude<SseEventType, 'stream.reset'>> = [
  'openspec.sync.completed',
  'story.updated',
  'change.updated',
  'question.created',
  'notification.created',
];

export interface RealtimeEventsContextValue {
  connectionState: RealtimeConnectionState;
  isConnected: boolean;
  lastEventId: string | null;
}

const DEFAULT_CONTEXT_VALUE: RealtimeEventsContextValue = {
  connectionState: 'POLLING',
  isConnected: false,
  lastEventId: null,
};

const RealtimeEventsContext = createContext<RealtimeEventsContextValue>(DEFAULT_CONTEXT_VALUE);

function scopedKey(baseKey: string, projectKey: string | null): readonly string[] {
  return projectKey ? [baseKey, projectKey] : [baseKey];
}

function normalizeProjectKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function invalidateForDomainEvent(
  queryClient: QueryClient,
  eventType: Exclude<SseEventType, 'stream.reset'>,
  projectKey: string | null,
): void {
  const keys: ReadonlyArray<readonly string[]> = (() => {
    switch (eventType) {
      case 'openspec.sync.completed':
        return [
          ['projects'],
          ['projects_summary'],
          scopedKey('project', projectKey),
          scopedKey('project_dashboard', projectKey),
          scopedKey('pipeline_metrics', projectKey),
          scopedKey('changes', projectKey),
          scopedKey('stories', projectKey),
          scopedKey('repositories', projectKey),
          scopedKey('repositories_summary', projectKey),
          scopedKey('repository_detail', projectKey),
          scopedKey('repository_graph', projectKey),
          scopedKey('project_constitution', projectKey),
          scopedKey('notifications', projectKey),
        ];
      case 'story.updated':
        return [
          scopedKey('stories', projectKey),
          scopedKey('project_dashboard', projectKey),
          scopedKey('pipeline_metrics', projectKey),
          ['projects'],
          ['projects_summary'],
          scopedKey('project', projectKey),
          scopedKey('notifications', projectKey),
        ];
      case 'change.updated':
        return [
          scopedKey('changes', projectKey),
          ['change_detail'],
          scopedKey('stories', projectKey),
          scopedKey('project_dashboard', projectKey),
          scopedKey('pipeline_metrics', projectKey),
          ['projects'],
          ['projects_summary'],
          scopedKey('repositories', projectKey),
          scopedKey('repositories_summary', projectKey),
          scopedKey('repository_detail', projectKey),
          scopedKey('notifications', projectKey),
        ];
      case 'question.created':
        return [
          ['questions'],
          scopedKey('stories', projectKey),
          scopedKey('changes', projectKey),
          scopedKey('project_dashboard', projectKey),
          ['projects'],
          ['projects_summary'],
          scopedKey('notifications', projectKey),
        ];
      case 'notification.created':
        return [
          scopedKey('notifications', projectKey),
          scopedKey('project_dashboard', projectKey),
          ['projects'],
          ['projects_summary'],
        ];
    }
  })();

  for (const queryKey of keys) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

function invalidateForStreamReset(queryClient: QueryClient): void {
  const resetKeys: ReadonlyArray<readonly string[]> = [
    ['projects'],
    ['projects_summary'],
    ['project_dashboard'],
    ['pipeline_metrics'],
    ['stories'],
    ['changes'],
    ['questions'],
    ['notifications'],
    ['repositories_summary'],
    ['repository_detail'],
  ];

  for (const queryKey of resetKeys) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

function parseEnvelope(raw: unknown): SseEnvelope | null {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SseEnvelope>;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as SseEnvelope;
  } catch {
    return null;
  }
}

export const RealtimeEventsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const queryClient = useQueryClient();

  const [connectionState, setConnectionState] = useState<RealtimeConnectionState>('IDLE');
  const [lastEventId, setLastEventId] = useState<string | null>(null);

  const lastEventIdRef = useRef<string | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const retryAttemptRef = useRef<number>(0);

  const isActiveSession = isAuthenticated && user?.must_change_password !== true;

  useEffect(() => {
    const clearRetryTimer = () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };

    const closeActiveSource = () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.onopen = null;
        eventSourceRef.current.onerror = null;
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };

    if (!isActiveSession) {
      clearRetryTimer();
      closeActiveSource();
      retryAttemptRef.current = 0;
      lastEventIdRef.current = null;
      setLastEventId(null);
      setConnectionState('IDLE');
      return;
    }

    if (typeof EventSource === 'undefined') {
      clearRetryTimer();
      closeActiveSource();
      setConnectionState('POLLING');
      return;
    }

    let cancelled = false;
    let forbiddenStopped = false;

    const scheduleReconnect = (targetState: RealtimeConnectionState) => {
      if (cancelled || forbiddenStopped) return;
      clearRetryTimer();
      const delayIndex = Math.min(retryAttemptRef.current, BACKOFF_DELAYS_MS.length - 1);
      const delayMs = BACKOFF_DELAYS_MS[delayIndex];
      retryAttemptRef.current += 1;
      setConnectionState(targetState);
      retryTimerRef.current = window.setTimeout(() => {
        retryTimerRef.current = null;
        void connect(true);
      }, delayMs);
    };

    const connect = async (isRetry: boolean) => {
      if (cancelled || forbiddenStopped) return;
      closeActiveSource();
      setConnectionState(isRetry ? 'RECONNECTING' : 'CONNECTING');

      let ticket: string;
      try {
        const response = await eventsService.requestStreamTicket();
        if (cancelled || forbiddenStopped) return;
        ticket = response.ticket;
      } catch (err) {
        if (cancelled || forbiddenStopped) return;
        if (err instanceof ApiError && err.status === 403) {
          forbiddenStopped = true;
          clearRetryTimer();
          closeActiveSource();
          setConnectionState('POLLING');
          return;
        }
        scheduleReconnect('POLLING');
        return;
      }

      if (!ticket || !ticket.trim()) {
        scheduleReconnect('POLLING');
        return;
      }

      let streamUrl: string;
      try {
        streamUrl = eventsService.buildEventsStreamUrl({
          ticket,
          lastEventId: lastEventIdRef.current,
        });
      } catch {
        scheduleReconnect('POLLING');
        return;
      }

      const source = new EventSource(streamUrl);
      eventSourceRef.current = source;

      source.onopen = () => {
        if (cancelled || eventSourceRef.current !== source) return;
        retryAttemptRef.current = 0;
        setConnectionState('CONNECTED');
      };

      const handleDomainEvent = (eventType: Exclude<SseEventType, 'stream.reset'>) => {
        return (event: Event) => {
          if (cancelled || eventSourceRef.current !== source) return;
          const messageEvent = event as MessageEvent<string>;
          const envelope = parseEnvelope(messageEvent.data);
          if (!envelope) return;

          const incomingId =
            typeof envelope.id === 'string' && envelope.id.trim() !== ''
              ? envelope.id.trim()
              : typeof messageEvent.lastEventId === 'string' && messageEvent.lastEventId.trim() !== ''
                ? messageEvent.lastEventId.trim()
                : null;

          if (incomingId) {
            lastEventIdRef.current = incomingId;
            setLastEventId(incomingId);
          }

          const projectKey = normalizeProjectKey(envelope.project_key);
          invalidateForDomainEvent(queryClient, eventType, projectKey);
        };
      };

      for (const eventType of DOMAIN_SSE_EVENTS) {
        source.addEventListener(eventType, handleDomainEvent(eventType));
      }

      source.addEventListener('stream.reset', () => {
        if (cancelled || eventSourceRef.current !== source) return;
        lastEventIdRef.current = null;
        setLastEventId(null);
        invalidateForStreamReset(queryClient);
      });

      source.onerror = () => {
        if (cancelled || eventSourceRef.current !== source) return;
        // Single-use ticket is consumed; close immediately so EventSource never retries with the spent ticket.
        closeActiveSource();
        scheduleReconnect('RECONNECTING');
      };
    };

    void connect(false);

    return () => {
      cancelled = true;
      clearRetryTimer();
      closeActiveSource();
    };
  }, [isActiveSession, queryClient]);

  const value = useMemo<RealtimeEventsContextValue>(
    () => ({
      connectionState,
      isConnected: connectionState === 'CONNECTED',
      lastEventId,
    }),
    [connectionState, lastEventId],
  );

  return (
    <RealtimeEventsContext.Provider value={value}>{children}</RealtimeEventsContext.Provider>
  );
};

export function useRealtimeEvents(): RealtimeEventsContextValue {
  return useContext(RealtimeEventsContext);
}

export function useRealtimeRefetchInterval(fallbackMs: number): number | false {
  const { connectionState } = useRealtimeEvents();
  return connectionState === 'CONNECTED' ? false : fallbackMs;
}
