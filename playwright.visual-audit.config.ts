import { defineConfig } from '@playwright/test';

const browserChannel = process.env.PLAYWRIGHT_CHANNEL?.trim() || undefined;
const baseURL = process.env.VISUAL_AUDIT_BASE_URL?.trim() || 'http://127.0.0.1:4173';
const outputDir = process.env.VISUAL_AUDIT_OUTPUT_DIR?.trim() || '.visual-audit';

export default defineConfig({
  testDir: './e2e/visual-audit',
  testMatch: '**/*.spec.ts',
  outputDir: `${outputDir}/playwright-artifacts`,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  timeout: 30_000,
  expect: {
    timeout: 10_000,
  },
  use: {
    baseURL,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    headless: true,
    screenshot: 'off',
    trace: 'off',
    video: 'off',
  },
  projects: [
    {
      name: 'chromium-visual-audit',
      use: {
        browserName: 'chromium',
        ...(browserChannel ? { channel: browserChannel } : {}),
      },
    },
  ],
});
