import { request } from './apiClient';
import {
  ArtifactApprovePayload,
  ArtifactRequestChangesPayload,
  Change,
  ChangeArtifact,
  GroupChangesIntoStoryPayload,
  ListChangesParams,
  PaginatedResponse,
  Story,
} from '../types';

export const DEFAULT_CHANGES_LIMIT = 20;
export const MAX_CHANGES_LIMIT = 200;

function clampLimit(raw?: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return DEFAULT_CHANGES_LIMIT;
  }
  return Math.min(MAX_CHANGES_LIMIT, Math.max(1, Math.floor(raw)));
}

function clampOffset(raw?: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return 0;
  }
  return Math.max(0, Math.floor(raw));
}

function buildChangesQueryString(params?: ListChangesParams): {
  queryString: string;
  limit: number;
  offset: number;
} {
  const search = new URLSearchParams();
  const limit = clampLimit(params?.limit);
  const offset = clampOffset(params?.offset);

  search.set('limit', String(limit));
  search.set('offset', String(offset));

  if (typeof params?.ungrouped === 'boolean') {
    search.set('ungrouped', params.ungrouped ? 'true' : 'false');
  }
  if (params?.repository_name && params.repository_name.trim() !== '') {
    search.set('repository_name', params.repository_name.trim());
  }
  if (params?.origin) {
    search.set('origin', params.origin);
  }
  if (params?.phase) {
    search.set('phase', params.phase);
  }
  if (params?.q && params.q.trim() !== '') {
    search.set('q', params.q.trim());
  }

  return {
    queryString: `?${search.toString()}`,
    limit,
    offset,
  };
}

export const changesService = {
  getChanges: async (
    projectRef: string,
    params?: ListChangesParams,
  ): Promise<PaginatedResponse<Change>> => {
    const encodedProject = encodeURIComponent(projectRef);
    const { queryString, limit, offset } = buildChangesQueryString(params);
    const res = await request<Partial<PaginatedResponse<Change>> & { data?: Change[] }>(
      `projects/${encodedProject}/changes${queryString}`,
    );
    const items = Array.isArray(res.items)
      ? res.items
      : Array.isArray(res.data)
        ? res.data
        : [];
    return {
      items,
      total: typeof res.total === 'number' ? res.total : items.length,
      limit: typeof res.limit === 'number' ? res.limit : limit,
      offset: typeof res.offset === 'number' ? res.offset : offset,
    };
  },

  getChange: async (changeRef: string): Promise<Change> => {
    return request<Change>(`changes/${encodeURIComponent(changeRef)}`);
  },

  groupChangesIntoStory: async (
    projectRef: string,
    payload: GroupChangesIntoStoryPayload,
  ): Promise<Story> => {
    return request<Story>(
      `projects/${encodeURIComponent(projectRef)}/changes/group-into-story`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  attachChangesToStory: async (
    storyRef: string,
    changeIds: string[],
  ): Promise<Change[]> => {
    return request<Change[]>(`stories/${encodeURIComponent(storyRef)}/changes/attach`, {
      method: 'POST',
      body: JSON.stringify({ change_ids: changeIds }),
    });
  },

  approveArtifact: async (
    changeRef: string,
    artifactId: string,
    payload?: ArtifactApprovePayload,
  ): Promise<ChangeArtifact> => {
    return request<ChangeArtifact>(
      `changes/${encodeURIComponent(changeRef)}/artifacts/${encodeURIComponent(artifactId)}/approve`,
      {
        method: 'POST',
        body: JSON.stringify({
          approval_source: payload?.approval_source ?? 'HUMAN_WEB',
        }),
      },
    );
  },

  requestArtifactChanges: async (
    changeRef: string,
    artifactId: string,
    payload: ArtifactRequestChangesPayload,
  ): Promise<ChangeArtifact> => {
    return request<ChangeArtifact>(
      `changes/${encodeURIComponent(changeRef)}/artifacts/${encodeURIComponent(artifactId)}/request-changes`,
      {
        method: 'POST',
        body: JSON.stringify({
          reason: payload.reason,
          approval_source: payload.approval_source ?? 'HUMAN_WEB',
        }),
      },
    );
  },
};
