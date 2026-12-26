export type VisualAuditBrowserChannel = 'bundled-chromium' | 'chrome' | 'msedge';

export interface VisualAuditRouteResult {
  id: string;
  name: string;
  route: string;
  stitchScreenId: string;
  screenshotPath: string;
  status: 'passed' | 'failed';
  checkedContainers: string[];
  missingContainers: string[];
  hiddenContainers: string[];
  consoleErrors: string[];
  pageErrors: string[];
  unmockedRequests: string[];
}

export interface VisualAuditTotals {
  routes: number;
  passed: number;
  failed: number;
  missingContainers: number;
  hiddenContainers: number;
  consoleErrors: number;
  pageErrors: number;
  unmockedRequests: number;
}

export interface VisualAuditReport {
  generatedAt: string;
  stitchProjectId: string;
  browserChannel: VisualAuditBrowserChannel;
  totals: VisualAuditTotals;
  routes: VisualAuditRouteResult[];
}

export function evaluateRouteStatus(
  result: Pick<
    VisualAuditRouteResult,
    'missingContainers' | 'hiddenContainers' | 'consoleErrors' | 'pageErrors' | 'unmockedRequests'
  >,
): 'passed' | 'failed' {
  const hasFailures =
    result.missingContainers.length > 0 ||
    result.hiddenContainers.length > 0 ||
    result.consoleErrors.length > 0 ||
    result.pageErrors.length > 0 ||
    result.unmockedRequests.length > 0;

  return hasFailures ? 'failed' : 'passed';
}

export function buildVisualAuditReport(params: {
  stitchProjectId: string;
  browserChannel: VisualAuditBrowserChannel;
  routes: VisualAuditRouteResult[];
  generatedAt?: string;
}): VisualAuditReport {
  const normalizedRoutes: VisualAuditRouteResult[] = params.routes.map((entry) => ({
    ...entry,
    status: evaluateRouteStatus(entry),
  }));

  const totals = normalizedRoutes.reduce<VisualAuditTotals>(
    (acc, entry) => {
      acc.routes += 1;
      if (entry.status === 'passed') {
        acc.passed += 1;
      } else {
        acc.failed += 1;
      }
      acc.missingContainers += entry.missingContainers.length;
      acc.hiddenContainers += entry.hiddenContainers.length;
      acc.consoleErrors += entry.consoleErrors.length;
      acc.pageErrors += entry.pageErrors.length;
      acc.unmockedRequests += entry.unmockedRequests.length;
      return acc;
    },
    {
      routes: 0,
      passed: 0,
      failed: 0,
      missingContainers: 0,
      hiddenContainers: 0,
      consoleErrors: 0,
      pageErrors: 0,
      unmockedRequests: 0,
    },
  );

  return {
    generatedAt: params.generatedAt ?? new Date().toISOString(),
    stitchProjectId: params.stitchProjectId,
    browserChannel: params.browserChannel,
    totals,
    routes: normalizedRoutes,
  };
}
