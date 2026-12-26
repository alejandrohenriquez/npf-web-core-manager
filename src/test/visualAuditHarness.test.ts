import { describe, expect, it } from 'vitest';
import {
  STITCH_PROJECT_ID,
  VISUAL_AUDIT_ROUTES,
} from '../../e2e/visual-audit/manifest';
import {
  buildVisualAuditReport,
  type VisualAuditRouteResult,
} from '../../e2e/visual-audit/report';

function createRouteResult(
  overrides: Partial<VisualAuditRouteResult> = {},
): VisualAuditRouteResult {
  return {
    id: '01-dashboard',
    name: 'Dashboard',
    route: '/',
    stitchScreenId: 'node_3142751962608551881',
    screenshotPath: '.visual-audit/01-dashboard.png',
    status: 'passed',
    checkedContainers: ['app-shell', 'dashboard-view'],
    missingContainers: [],
    hiddenContainers: [],
    consoleErrors: [],
    pageErrors: [],
    unmockedRequests: [],
    ...overrides,
  };
}

describe('visual-audit manifest', () => {
  it('defines the canonical Stitch project ID and all 10 core routes', () => {
    expect(STITCH_PROJECT_ID).toBe('17060361252442863318');
    expect(VISUAL_AUDIT_ROUTES).toHaveLength(10);
  });

  it('uses unique IDs, routes, and PNG screenshot filenames across entries', () => {
    const ids = VISUAL_AUDIT_ROUTES.map((entry) => entry.id);
    const routes = VISUAL_AUDIT_ROUTES.map((entry) => entry.route);
    const files = VISUAL_AUDIT_ROUTES.map((entry) => entry.screenshotFile);

    expect(new Set(ids).size).toBe(VISUAL_AUDIT_ROUTES.length);
    expect(new Set(routes).size).toBe(VISUAL_AUDIT_ROUTES.length);
    expect(new Set(files).size).toBe(VISUAL_AUDIT_ROUTES.length);
    for (const file of files) {
      expect(file).toMatch(/\.png$/);
    }
  });

  it('maps every route to a non-empty canonical Stitch node ID without duplicate containers', () => {
    for (const entry of VISUAL_AUDIT_ROUTES) {
      expect(entry.stitchScreenId.trim().length).toBeGreaterThan(0);
      expect(entry.stitchScreenId).toMatch(/^node_/);
      expect(entry.requiredContainers.length).toBeGreaterThan(0);
      expect(new Set(entry.requiredContainers).size).toBe(entry.requiredContainers.length);
    }
  });

  it('includes pipeline-telemetry-section in the Cockpit route audit', () => {
    const cockpit = VISUAL_AUDIT_ROUTES.find((entry) => entry.id === '02-cockpit');
    expect(cockpit).toBeDefined();
    expect(cockpit?.requiredContainers).toContain('pipeline-telemetry-section');
  });

  it('includes NPF-43.2 containers in dashboard, change inspect, repositories map, and repository detail', () => {
    const dashboard = VISUAL_AUDIT_ROUTES.find((entry) => entry.id === '01-dashboard');
    const changeInspect = VISUAL_AUDIT_ROUTES.find((entry) => entry.id === '06-change-inspect');
    const reposMap = VISUAL_AUDIT_ROUTES.find((entry) => entry.id === '07-repositories-map');
    const repoDetail = VISUAL_AUDIT_ROUTES.find((entry) => entry.id === '08-repository-detail');

    expect(dashboard?.requiredContainers).toContain('openspec-version-status-badge');
    expect(changeInspect?.requiredContainers).toContain('change-dependencies-panel');
    expect(reposMap?.requiredContainers).toContain('openspec-version-status-badge');
    expect(repoDetail?.requiredContainers).toContain('openspec-version-status-badge');
  });
});

describe('buildVisualAuditReport', () => {
  it('computes passed totals cleanly when all routes succeed', () => {
    const report = buildVisualAuditReport({
      stitchProjectId: STITCH_PROJECT_ID,
      browserChannel: 'bundled-chromium',
      generatedAt: '2026-12-25T20:00:00.000Z',
      routes: [
        createRouteResult({ id: '01-dashboard', route: '/' }),
        createRouteResult({
          id: '02-cockpit',
          name: 'Cockpit',
          route: '/projects/NPF',
          screenshotPath: '.visual-audit/02-cockpit.png',
        }),
      ],
    });

    expect(report.generatedAt).toBe('2026-12-25T20:00:00.000Z');
    expect(report.stitchProjectId).toBe(STITCH_PROJECT_ID);
    expect(report.browserChannel).toBe('bundled-chromium');
    expect(report.totals).toEqual({
      routes: 2,
      passed: 2,
      failed: 0,
      missingContainers: 0,
      hiddenContainers: 0,
      consoleErrors: 0,
      pageErrors: 0,
      unmockedRequests: 0,
    });
  });

  it('marks routes failed and aggregates missing, hidden, console, page, and unmocked errors', () => {
    const report = buildVisualAuditReport({
      stitchProjectId: STITCH_PROJECT_ID,
      browserChannel: 'chrome',
      generatedAt: '2026-12-25T20:05:00.000Z',
      routes: [
        createRouteResult({
          id: '01-dashboard',
          status: 'passed',
          missingContainers: ['dashboard-kpis'],
          hiddenContainers: ['project-card'],
        }),
        createRouteResult({
          id: '02-cockpit',
          route: '/projects/NPF',
          status: 'passed',
          consoleErrors: ['Console boom'],
          pageErrors: ['Uncaught ReferenceError'],
          unmockedRequests: ['GET /api/v1/projects/NPF/unknown'],
        }),
        createRouteResult({
          id: '03-kanban',
          route: '/projects/NPF/kanban',
          status: 'passed',
        }),
      ],
    });

    expect(report.routes.map((entry) => entry.status)).toEqual(['failed', 'failed', 'passed']);
    expect(report.totals).toEqual({
      routes: 3,
      passed: 1,
      failed: 2,
      missingContainers: 1,
      hiddenContainers: 1,
      consoleErrors: 1,
      pageErrors: 1,
      unmockedRequests: 1,
    });
  });
});
