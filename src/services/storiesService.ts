import { request } from './apiClient';
import { StoriesListParams, Story, StoryCreatePayload, StoryLog } from '../types';

export const DEFAULT_BOARD_STORIES_LIMIT = 500;

function buildStoriesQueryString(params?: StoriesListParams): string {
  const search = new URLSearchParams();
  const limit =
    typeof params?.limit === 'number' && Number.isFinite(params.limit)
      ? params.limit
      : DEFAULT_BOARD_STORIES_LIMIT;
  search.set('limit', String(limit));

  if (params) {
    if (typeof params.offset === 'number' && Number.isFinite(params.offset) && params.offset >= 0) {
      search.set('offset', String(params.offset));
    }

    const stringKeys: (keyof Pick<
      StoriesListParams,
      'q' | 'epic_ref' | 'repository_name' | 'priority' | 'external_ref' | 'pipeline_stage' | 'status'
    >)[] = [
      'q',
      'epic_ref',
      'repository_name',
      'priority',
      'external_ref',
      'pipeline_stage',
      'status',
    ];

    for (const key of stringKeys) {
      const value = params[key];
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed !== '') {
          search.set(key, trimmed);
        }
      }
    }

    if (typeof params.has_open_questions === 'boolean') {
      search.set('has_open_questions', params.has_open_questions ? 'true' : 'false');
    }
  }

  return `?${search.toString()}`;
}

export const storiesService = {
  getStories: async (projectRef: string, params?: StoriesListParams): Promise<Story[]> => {
    const encodedProjectRef = encodeURIComponent(projectRef);
    const q = buildStoriesQueryString(params);
    const res = await request<{ items?: Story[]; data?: Story[] }>(
      `projects/${encodedProjectRef}/stories${q}`,
    );
    return res.items || res.data || [];
  },

  getStory: async (storyRef: string) => {
    return request<Story>(`stories/${encodeURIComponent(storyRef)}`);
  },

  createStory: async (projectRef: string, payload: StoryCreatePayload): Promise<Story> => {
    const encodedProjectRef = encodeURIComponent(projectRef);
    return request<Story>(`projects/${encodedProjectRef}/stories`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateStory: async (storyRef: string, payload: Partial<StoryCreatePayload> & Record<string, unknown>) => {
    return request<Story>(`stories/${encodeURIComponent(storyRef)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteStory: async (storyRef: string) => {
    return request<void>(`stories/${encodeURIComponent(storyRef)}`, {
      method: 'DELETE',
    });
  },

  getStoryLogs: async (storyRef: string) => {
    return request<StoryLog[]>(`stories/${encodeURIComponent(storyRef)}/logs`);
  },

  addStoryLog: async (storyRef: string, payload: { content: string; change_ref?: string; log_type?: string }) => {
    return request<StoryLog>(`stories/${encodeURIComponent(storyRef)}/logs`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
