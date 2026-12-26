import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { chromium } from '@playwright/test';

const REPO_ROOT = process.cwd();
const DIST_DIR = path.join(REPO_ROOT, 'dist');
const DIST_INDEX = path.join(DIST_DIR, 'index.html');
const OUTPUT_DIR = process.env.VISUAL_AUDIT_OUTPUT_DIR?.trim()
  ? path.resolve(REPO_ROOT, process.env.VISUAL_AUDIT_OUTPUT_DIR.trim())
  : path.join(REPO_ROOT, '.visual-audit');
const PLAYWRIGHT_CLI = path.join(REPO_ROOT, 'node_modules', '@playwright', 'test', 'cli.js');
const PLAYWRIGHT_CONFIG = path.join(REPO_ROOT, 'playwright.visual-audit.config.ts');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

function getSystemBrowserCandidates() {
  if (process.platform === 'win32') {
    return [
      {
        channel: 'chrome',
        paths: [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        ],
      },
      {
        channel: 'msedge',
        paths: [
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        ],
      },
    ];
  }

  if (process.platform === 'darwin') {
    return [
      {
        channel: 'chrome',
        paths: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
      },
      {
        channel: 'msedge',
        paths: ['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
      },
    ];
  }

  return [
    {
      channel: 'chrome',
      paths: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'],
    },
    {
      channel: 'msedge',
      paths: ['/usr/bin/microsoft-edge', '/usr/bin/microsoft-edge-stable'],
    },
  ];
}

function resolveBrowserChannel() {
  try {
    const bundledExecutable = chromium.executablePath();
    if (bundledExecutable && fs.existsSync(bundledExecutable)) {
      return { mode: 'bundled-chromium', channel: undefined };
    }
  } catch {
    // Fall through to system browser probe or missing diagnostic.
  }

  if (process.env.VISUAL_AUDIT_DISABLE_SYSTEM_BROWSER === '1') {
    return null;
  }

  for (const candidate of getSystemBrowserCandidates()) {
    if (candidate.paths.some((candidatePath) => fs.existsSync(candidatePath))) {
      return { mode: candidate.channel, channel: candidate.channel };
    }
  }

  return null;
}

function ensureDistBuilt() {
  if (fs.existsSync(DIST_INDEX)) {
    return;
  }

  console.log('[visual-audit] dist/index.html not found; running npm run build...');
  const npmExecPath = process.env.npm_execpath;
  const buildResult = npmExecPath
    ? spawnSync(process.execPath, [npmExecPath, 'run', 'build'], {
        cwd: REPO_ROOT,
        stdio: 'inherit',
        env: process.env,
      })
    : spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], {
        cwd: REPO_ROOT,
        stdio: 'inherit',
        env: process.env,
      });

  if (buildResult.status !== 0 || !fs.existsSync(DIST_INDEX)) {
    console.error('[VISUAL_AUDIT_FAILED] Failed to build dist/index.html before visual audit.');
    process.exit(1);
  }
}

function createStaticSpaServer() {
  return http.createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(reqUrl.pathname);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }

    const relativePath = decodedPath.replace(/^\/+/, '');
    const candidatePath = path.resolve(DIST_DIR, relativePath || 'index.html');
    const resolvedDistRoot = path.resolve(DIST_DIR);

    if (
      candidatePath !== resolvedDistRoot &&
      !candidatePath.startsWith(`${resolvedDistRoot}${path.sep}`)
    ) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    let filePath = candidatePath;
    const existsAsFile = fs.existsSync(filePath) && fs.statSync(filePath).isFile();

    if (!existsAsFile) {
      const ext = path.extname(decodedPath).toLowerCase();
      const isStaticAssetRequest =
        decodedPath.startsWith('/assets/') ||
        (ext !== '' && Object.prototype.hasOwnProperty.call(MIME_TYPES, ext));
      if (isStaticAssetRequest) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      filePath = DIST_INDEX;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
    fs.createReadStream(filePath).pipe(res);
  });
}

async function startServer(server, port) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Unable to resolve bound server address.');
  }
  return `http://127.0.0.1:${address.port}`;
}

async function closeServer(server) {
  await new Promise((resolve) => {
    server.close(() => resolve());
  });
}

async function main() {
  const browserResolution = resolveBrowserChannel();
  if (!browserResolution) {
    console.error(
      '[PLAYWRIGHT_BROWSER_MISSING] No bundled Playwright Chromium or usable system Chrome/Edge binary was found. Run `npx playwright install chromium` and retry `npm run test:visual-audit`.',
    );
    process.exit(2);
  }

  ensureDistBuilt();

  if (!fs.existsSync(PLAYWRIGHT_CLI)) {
    console.error(
      `[VISUAL_AUDIT_FAILED] Playwright CLI not found at ${PLAYWRIGHT_CLI}. Run \`npm install\`.`,
    );
    process.exit(1);
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const routesTmpDir = path.join(OUTPUT_DIR, '.routes');
  fs.rmSync(routesTmpDir, { recursive: true, force: true });

  const requestedPortRaw = process.env.VISUAL_AUDIT_PORT?.trim();
  const requestedPort = requestedPortRaw ? Number(requestedPortRaw) : 0;
  if (!Number.isInteger(requestedPort) || requestedPort < 0 || requestedPort > 65535) {
    console.error(`[VISUAL_AUDIT_FAILED] Invalid VISUAL_AUDIT_PORT value: ${requestedPortRaw}`);
    process.exit(1);
  }

  const server = createStaticSpaServer();
  let exitCode = 1;

  try {
    const baseUrl = await startServer(server, requestedPort);
    if (browserResolution.channel) {
      console.log(
        `[visual-audit] Bundled Chromium missing; using system channel "${browserResolution.channel}".`,
      );
    }
    console.log(`[visual-audit] Serving dist/ at ${baseUrl}`);

    const childEnv = {
      ...process.env,
      VISUAL_AUDIT_BASE_URL: baseUrl,
      VISUAL_AUDIT_OUTPUT_DIR: OUTPUT_DIR,
      VISUAL_AUDIT_BROWSER_CHANNEL: browserResolution.mode,
    };

    if (browserResolution.channel) {
      childEnv.PLAYWRIGHT_CHANNEL = browserResolution.channel;
    } else {
      delete childEnv.PLAYWRIGHT_CHANNEL;
    }

    exitCode = await new Promise((resolve) => {
      const child = spawn(
        process.execPath,
        [PLAYWRIGHT_CLI, 'test', '-c', PLAYWRIGHT_CONFIG],
        {
          cwd: REPO_ROOT,
          stdio: 'inherit',
          env: childEnv,
        },
      );

      child.once('error', (error) => {
        console.error(`[VISUAL_AUDIT_FAILED] Failed to invoke Playwright CLI: ${error.message}`);
        resolve(1);
      });

      child.once('close', (code) => {
        resolve(code ?? 1);
      });
    });
  } finally {
    fs.rmSync(routesTmpDir, { recursive: true, force: true });
    await closeServer(server);
  }

  process.exit(exitCode);
}

main().catch((err) => {
  console.error(`[VISUAL_AUDIT_FAILED] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
