import type { Page, Route } from '@playwright/test';
import {
  MOCK_API_BASE_URL,
  mockAuthSession,
  mockChangeDetail,
  mockConstitution,
  mockDashboard,
  mockEpics,
  mockNotifications,
  mockPipelineMetrics,
  mockProjects,
  mockProjectsSummary,
  mockQuestions,
  mockQuestionsSummary,
  mockRepositories,
  mockRepositoriesSummary,
  mockRepositoryDetail,
  mockRepositoryGraph,
  mockSettings,
  mockStories,
  mockStoryLogs,
  mockUserProfile,
} from './fixtures';

export interface InstalledVisualAuditMocks {
  unmockedRequests: string[];
  clearUnmockedRequests: () => void;
}

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers': 'Content-Type, Authorization',
};

function fulfillJson(route: Route, payload: unknown, status = 200): Promise<void> {
  return route.fulfill({
    status,
    contentType: 'application/json; charset=utf-8',
    headers: CORS_HEADERS,
    body: JSON.stringify(payload),
  });
}

function resolveMockApiPayload(method: string, pathname: string, searchParams: URLSearchParams): { found: true; data: unknown } | { found: false } {
  const path = pathname.replace(/\/+$/, '');

  if (method === 'POST' && path === '/api/v1/events/stream-ticket') {
    return {
      found: true,
      data: {
        ticket: 'mock-visual-audit-ticket',
        expires_at: '2099-01-01T00:00:00.000Z',
        ttl_seconds: 60,
      },
    };
  }

  if (method === 'GET' && path === '/api/v1/events/openspec-sync') {
    return { found: true, data: { status: 'mocked' } };
  }

  if (method === 'GET' && path === '/api/v1/users/me') {
    return { found: true, data: mockUserProfile };
  }

  if (method === 'GET' && path === '/api/v1/projects/summary') {
    return { found: true, data: mockProjectsSummary };
  }

  if (method === 'GET' && path === '/api/v1/projects') {
    return {
      found: true,
      data: {
        items: mockProjects,
        total: mockProjects.length,
        limit: Number(searchParams.get('limit') ?? 50),
        offset: Number(searchParams.get('offset') ?? 0),
      },
    };
  }

  if (method === 'GET' && path === '/api/v1/projects/NPF') {
    return { found: true, data: mockProjects[0] };
  }

  if (method === 'GET' && path === '/api/v1/projects/NPF/dashboard') {
    return { found: true, data: mockDashboard };
  }

  if (method === 'GET' && path === '/api/v1/projects/NPF/pipeline-metrics') {
    const windowDays = searchParams.get('window_days') ?? '30';
    return {
      found: true,
      data: {
        ...mockPipelineMetrics,
        window_key: windowDays === 'all' ? 'all' : `${windowDays}d`,
        window_days: windowDays === 'all' ? null : Number(windowDays),
      },
    };
  }

  if (method === 'GET' && path === '/api/v1/projects/NPF/epics') {
    return { found: true, data: mockEpics };
  }

  if (method === 'GET' && path === '/api/v1/projects/NPF/stories') {
    return {
      found: true,
      data: {
        items: mockStories,
        total: mockStories.length,
        limit: Number(searchParams.get('limit') ?? 500),
        offset: Number(searchParams.get('offset') ?? 0),
      },
    };
  }

  if (method === 'GET' && path === '/api/v1/stories/NPF-55') {
    const story = mockStories.find((item) => item.key === 'NPF-55') ?? mockStories[0];
    return { found: true, data: story };
  }

  if (method === 'GET' && path === '/api/v1/stories/NPF-55/logs') {
    return { found: true, data: mockStoryLogs };
  }

  if (method === 'GET' && path === '/api/v1/changes/NPF-55.2') {
    return { found: true, data: mockChangeDetail };
  }

  if (method === 'GET' && path === '/api/v1/questions/summary') {
    return { found: true, data: mockQuestionsSummary };
  }

  if (method === 'GET' && path === '/api/v1/questions') {
    const statusFilter = searchParams.get('status');
    const storyRef = searchParams.get('story_ref');
    let filtered = mockQuestions;
    if (statusFilter && statusFilter !== 'ALL') {
      filtered = filtered.filter((item) => item.status === statusFilter);
    }
    if (storyRef) {
      filtered = filtered.filter((item) => item.story_key === storyRef);
    }
    return { found: true, data: filtered };
  }

  if (method === 'GET' && path === '/api/v1/projects/NPF/repositories/summary') {
    return { found: true, data: mockRepositoriesSummary };
  }

  if (method === 'GET' && path === '/api/v1/projects/NPF/repositories/npf-web-core-manager') {
    return { found: true, data: mockRepositoryDetail };
  }

  if (method === 'GET' && path === '/api/v1/projects/NPF/repositories') {
    return { found: true, data: mockRepositories };
  }

  if (method === 'GET' && path === '/api/v1/projects/NPF/repository-graph') {
    return { found: true, data: mockRepositoryGraph };
  }

  if (method === 'GET' && path === '/api/v1/projects/NPF/constitution') {
    return { found: true, data: mockConstitution };
  }

  if (method === 'GET' && path === '/api/v1/projects/NPF/settings') {
    return { found: true, data: mockSettings };
  }

  if (method === 'GET' && path === '/api/v1/projects/NPF/notifications') {
    return { found: true, data: mockNotifications };
  }

  return { found: false };
}

export async function installVisualAuditMocks(
  page: Page,
  baseUrl: string,
): Promise<InstalledVisualAuditMocks> {
  const unmockedRequests: string[] = [];
  const normalizedBaseOrigin = new URL(baseUrl).origin;

  await page.addInitScript(
    ({ apiUrl, session }) => {
      window.__NPF_CONFIG__ = { API_URL: apiUrl };
      try {
        window.localStorage.setItem('npf.auth.session', JSON.stringify(session));
      } catch {
        // Ignore restricted storage errors during bootstrap.
      }

      class MockEventSource {
        static readonly CONNECTING = 0;
        static readonly OPEN = 1;
        static readonly CLOSED = 2;

        readonly CONNECTING = 0;
        readonly OPEN = 1;
        readonly CLOSED = 2;
        readonly url: string;
        readonly withCredentials = false;
        readyState = 1;
        onopen: ((ev: Event) => unknown) | null = null;
        onmessage: ((ev: MessageEvent) => unknown) | null = null;
        onerror: ((ev: Event) => unknown) | null = null;

        constructor(url: string | URL) {
          this.url = String(url);
          queueMicrotask(() => {
            if (this.readyState === 1 && typeof this.onopen === 'function') {
              this.onopen(new Event('open'));
            }
          });
        }

        addEventListener(): void {}
        removeEventListener(): void {}
        dispatchEvent(): boolean {
          return true;
        }
        close(): void {
          this.readyState = 2;
        }
      }

      Object.defineProperty(window, 'EventSource', {
        configurable: true,
        writable: true,
        value: MockEventSource,
      });
    },
    {
      apiUrl: MOCK_API_BASE_URL,
      session: mockAuthSession,
    },
  );

  await page.route('**/*', async (route) => {
    const urlString = route.request().url();
    if (
      urlString.startsWith('data:') ||
      urlString.startsWith('blob:') ||
      urlString.startsWith('about:')
    ) {
      await route.continue();
      return;
    }

    const parsed = new URL(urlString);
    if (parsed.origin === normalizedBaseOrigin) {
      await route.continue();
      return;
    }

    const resourceType = route.request().resourceType();
    const contentType =
      resourceType === 'script'
        ? 'application/javascript; charset=utf-8'
        : resourceType === 'stylesheet'
          ? 'text/css; charset=utf-8'
          : 'text/plain; charset=utf-8';
    await route.fulfill({ status: 200, contentType, body: '' });
  });

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const method = request.method().toUpperCase();

    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS_HEADERS });
      return;
    }

    const parsedUrl = new URL(request.url());
    const matched = resolveMockApiPayload(method, parsedUrl.pathname, parsedUrl.searchParams);
    if (matched.found) {
      await fulfillJson(route, matched.data, 200);
      return;
    }

    const entry = `${method} ${parsedUrl.pathname}${parsedUrl.search}`;
    unmockedRequests.push(entry);
    await fulfillJson(
      route,
      {
        code: 'UNMOCKED_API_ROUTE',
        message: `Unmocked visual audit API route: ${entry}`,
        detail: { method, path: parsedUrl.pathname, query: parsedUrl.search },
      },
      501,
    );
  });

  return {
    unmockedRequests,
    clearUnmockedRequests: () => {
      unmockedRequests.length = 0;
    },
  };
}
