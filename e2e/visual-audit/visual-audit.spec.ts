import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  STITCH_PROJECT_ID,
  VISUAL_AUDIT_ROUTES,
  VISUAL_AUDIT_VIEWPORT,
} from './manifest';
import { installVisualAuditMocks } from './mockApi';
import {
  buildVisualAuditReport,
  evaluateRouteStatus,
  type VisualAuditBrowserChannel,
  type VisualAuditRouteResult,
} from './report';

const OUTPUT_DIR = process.env.VISUAL_AUDIT_OUTPUT_DIR?.trim()
  ? path.resolve(process.cwd(), process.env.VISUAL_AUDIT_OUTPUT_DIR.trim())
  : path.join(process.cwd(), '.visual-audit');

const REPORT_PATH = path.join(OUTPUT_DIR, 'report.json');
const ROUTES_TMP_DIR = path.join(OUTPUT_DIR, '.routes');
const BROWSER_CHANNEL = (
  process.env.VISUAL_AUDIT_BROWSER_CHANNEL?.trim() || 'bundled-chromium'
) as VisualAuditBrowserChannel;

function toReportScreenshotPath(absPath: string): string {
  return path.relative(process.cwd(), absPath).replace(/\\/g, '/');
}

function formatRouteFailureSummary(result: VisualAuditRouteResult): string {
  const parts: string[] = [];
  if (result.missingContainers.length > 0) {
    parts.push(`missingContainers=[${result.missingContainers.join(', ')}]`);
  }
  if (result.hiddenContainers.length > 0) {
    parts.push(`hiddenContainers=[${result.hiddenContainers.join(', ')}]`);
  }
  if (result.consoleErrors.length > 0) {
    parts.push(`consoleErrors=[${result.consoleErrors.join(' | ')}]`);
  }
  if (result.pageErrors.length > 0) {
    parts.push(`pageErrors=[${result.pageErrors.join(' | ')}]`);
  }
  if (result.unmockedRequests.length > 0) {
    parts.push(`unmockedRequests=[${result.unmockedRequests.join(', ')}]`);
  }
  return `[VISUAL_AUDIT_FAILED] Route ${result.id} (${result.route}) failed: ${parts.join('; ')}`;
}

test.describe('NP Factory Visual Audit Harness (Stitch [A4])', () => {
  test.beforeAll(() => {
    fs.mkdirSync(ROUTES_TMP_DIR, { recursive: true });
  });

  test.afterAll(() => {
    const collected: VisualAuditRouteResult[] = [];
    for (const entry of VISUAL_AUDIT_ROUTES) {
      const routeFile = path.join(ROUTES_TMP_DIR, `${entry.id}.json`);
      if (fs.existsSync(routeFile)) {
        const parsed = JSON.parse(fs.readFileSync(routeFile, 'utf8')) as VisualAuditRouteResult;
        collected.push(parsed);
      }
    }
    const report = buildVisualAuditReport({
      stitchProjectId: STITCH_PROJECT_ID,
      browserChannel: BROWSER_CHANNEL,
      routes: collected,
    });
    fs.writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  });

  for (const entry of VISUAL_AUDIT_ROUTES) {
    test(`${entry.id}: ${entry.name} (${entry.route})`, async ({ page, baseURL }) => {
      const resolvedBaseUrl = baseURL ?? 'http://127.0.0.1:4173';
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      const checkedContainers: string[] = [];
      const missingContainers: string[] = [];
      const hiddenContainers: string[] = [];

      await page.setViewportSize(VISUAL_AUDIT_VIEWPORT);

      page.on('console', (message) => {
        if (message.type() === 'error') {
          consoleErrors.push(message.text());
        }
      });

      page.on('pageerror', (error) => {
        pageErrors.push(error.message);
      });

      const mocks = await installVisualAuditMocks(page, resolvedBaseUrl);

      await page.goto(entry.route, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});

      const firstContainer = entry.requiredContainers[0];
      if (firstContainer) {
        await page
          .locator(`[data-container="${firstContainer}"]`)
          .first()
          .waitFor({ state: 'visible', timeout: 10_000 })
          .catch(() => {});
      }

      for (const container of entry.requiredContainers) {
        checkedContainers.push(container);
        const locator = page.locator(`[data-container="${container}"]`);
        try {
          await locator.first().waitFor({ state: 'visible', timeout: 5_000 });
        } catch {
          const count = await locator.count();
          if (count === 0) {
            missingContainers.push(container);
          } else {
            hiddenContainers.push(container);
          }
        }
      }

      await page.evaluate(async () => {
        if (document.fonts && typeof document.fonts.ready?.then === 'function') {
          await document.fonts.ready;
        }
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });

      const screenshotAbsPath = path.join(OUTPUT_DIR, entry.screenshotFile);
      await page.screenshot({
        path: screenshotAbsPath,
        fullPage: true,
        animations: 'disabled',
      });

      const unmockedRequests = [...mocks.unmockedRequests];
      const result: VisualAuditRouteResult = {
        id: entry.id,
        name: entry.name,
        route: entry.route,
        stitchScreenId: entry.stitchScreenId,
        screenshotPath: toReportScreenshotPath(screenshotAbsPath),
        status: evaluateRouteStatus({
          missingContainers,
          hiddenContainers,
          consoleErrors,
          pageErrors,
          unmockedRequests,
        }),
        checkedContainers,
        missingContainers,
        hiddenContainers,
        consoleErrors,
        pageErrors,
        unmockedRequests,
      };

      fs.writeFileSync(
        path.join(ROUTES_TMP_DIR, `${entry.id}.json`),
        `${JSON.stringify(result, null, 2)}\n`,
        'utf8',
      );

      if (result.status !== 'passed') {
        expect(result.status, formatRouteFailureSummary(result)).toBe('passed');
      }
    });
  }
});
