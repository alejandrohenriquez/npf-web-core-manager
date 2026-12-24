import { BASE_URL, request } from './apiClient';
import { StreamTicketResponse } from '../types';

export interface BuildEventsStreamUrlParams {
  ticket: string;
  projectKey?: string | null;
  lastEventId?: string | null;
}

export const eventsService = {
  requestStreamTicket: async (projectKey?: string): Promise<StreamTicketResponse> => {
    const trimmedProjectKey = projectKey?.trim();
    const payload = trimmedProjectKey ? { project_key: trimmedProjectKey } : {};
    return request<StreamTicketResponse>('events/stream-ticket', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  buildEventsStreamUrl: ({
    ticket,
    projectKey,
    lastEventId,
  }: BuildEventsStreamUrlParams): string => {
    const cleanTicket = ticket.trim();
    if (!cleanTicket) {
      throw new Error('Stream ticket is required to build SSE URL');
    }

    const search = new URLSearchParams();
    search.set('ticket', cleanTicket);

    const trimmedProjectKey = projectKey?.trim();
    if (trimmedProjectKey) {
      search.set('project_key', trimmedProjectKey);
    }

    const trimmedLastEventId = lastEventId?.trim();
    if (trimmedLastEventId) {
      search.set('last_event_id', trimmedLastEventId);
    }

    const base = BASE_URL.replace(/\/+$/, '');
    return `${base}/events/openspec-sync?${search.toString()}`;
  },
};
