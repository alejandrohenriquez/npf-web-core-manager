# visual-audit-harness Specification

## Purpose

TBD - created by archiving change playwright-stitch-visual-audit-harness. Update Purpose after archive.

## Requirements

### Requirement: Lightweight Playwright script and single Chromium config
`npf-web-core-manager` SHALL expose `test:visual-audit` in `package.json` backed by `@playwright/test` (`devDependency` only, `[A3]`) and a single headless Chromium configuration targeting the locally built SPA served on `127.0.0.1` (`[Q3]`).

#### Scenario: Running npm run test:visual-audit executes headless Chromium against local dist
- **GIVEN** `npf-web-core-manager` has dependencies installed and `dist/` built (or buildable automatically if missing)
- **WHEN** `npm run test:visual-audit` is executed
- **THEN** it launches a single headless Chromium visual audit run against the app served on `127.0.0.1` using a configurable or ephemeral port safe for Isolated Worktree Mode
- **AND** it introduces zero runtime dependencies in `dependencies` and zero external SaaS visual-testing tools

### Requirement: Deterministic API and SSE interception with zero live backend leaks
The harness SHALL seed a valid local auth session (`npf.auth.session`), intercept all `**/api/v1/**` calls with Playwright `page.route`, stub `EventSource` cleanly so SSE never hangs `networkidle` or logs `403`, and fail if an unmocked API route is requested (`[S1]`).

#### Scenario: Audited routes render purely from deterministic fixtures
- **GIVEN** the Playwright visual audit harness navigates across all configured routes
- **WHEN** the SPA requests `/api/v1/**` endpoints and opens SSE via `events/stream-ticket`
- **THEN** zero network requests leave the browser toward a live backend host or contain real credentials
- **AND** `EventSource` reports `CONNECTED` cleanly without leaving open sockets or triggering polling refetches during screenshot capture

#### Scenario: Unmocked API endpoint fails the audit explicitly
- **GIVEN** a view requests an `/api/v1/**` endpoint missing from `mockApi.ts`
- **WHEN** the audit runs for that route
- **THEN** the unmatched request is recorded in `report.json` and causes the route audit to fail with `[VISUAL_AUDIT_FAILED]`

### Requirement: Core route manifest aligned with Stitch screens and visible data-containers
The declarative manifest SHALL audit the 10 core desktop views (`Dashboard`, `Cockpit` incl. `pipeline-telemetry-section`, `Kanban`, `Questions`, `Story Detail`, `Change Inspect`, `Repositories Map`, `Repository Detail`, `Constitution`, `Settings`), mapping each route to its canonical Stitch ID (`[A4]`) and verifying every required `data-container` is attached and visible.

#### Scenario: All required data-containers pass presence and visibility checks
- **GIVEN** each of the 10 configured routes loads deterministic populated mock data
- **WHEN** the harness checks every `data-container` listed in the manifest for that route
- **THEN** every container exists in the DOM and satisfies Playwright `toBeVisible()` (first matching element or exact count when unique)
- **AND** `report.json` records `status: "passed"`, `stitchScreenId`, `screenshotPath`, and checked containers for every route

#### Scenario: Missing or hidden data-container or runtime error fails hard
- **GIVEN** a documented `data-container` is absent, has `display: none` / zero visibility, or the page emits a console error or uncaught `pageerror`
- **WHEN** the harness audits that route
- **THEN** the harness records the exact container or error message in `.visual-audit/report.json`, exits with code `1`, and prints `[VISUAL_AUDIT_FAILED]`

### Requirement: Gitignored screenshot and JSON report hygiene
The harness SHALL write deterministic desktop PNG screenshots and `report.json` exclusively inside `.visual-audit/`, and `.gitignore` SHALL ignore `.visual-audit/` so no capture or report is ever tracked by Git (`NPF-55.1`).

#### Scenario: Captures are written locally inside gitignored .visual-audit directory
- **GIVEN** `npm run test:visual-audit` completes execution
- **WHEN** inspecting `.visual-audit/` and `git status --porcelain`
- **THEN** `.visual-audit/` contains one deterministic PNG per audited route (`1280x800` desktop viewport, animations disabled) and `.visual-audit/report.json`
- **AND** `git status --porcelain` does not list any file under `.visual-audit/`

### Requirement: Distinguishable missing-browser diagnostic from audit assertion failures
The runner SHALL detect when neither Playwright's bundled Chromium nor an allowed system Chromium/Chrome/Edge channel is available and exit with a distinct diagnostic (`[PLAYWRIGHT_BROWSER_MISSING]`, exit code `2`) without masking DOM, container, or runtime failures (`[VISUAL_AUDIT_FAILED]`, exit code `1`).

#### Scenario: Absent browser binary emits distinguishable setup failure
- **GIVEN** `test:visual-audit` runs on a host with no usable Chromium binary (`VISUAL_AUDIT_DISABLE_SYSTEM_BROWSER=1` or missing system browsers and missing Playwright cache)
- **WHEN** `e2e/visual-audit/run.mjs` performs browser pre-flight
- **THEN** it prints `[PLAYWRIGHT_BROWSER_MISSING]` with remediation (`npx playwright install chromium`) and exits with code `2`

#### Scenario: System Chrome or Edge fallback enables execution when bundled Chromium is absent
- **GIVEN** Playwright's bundled Chromium binary is absent but Chrome or Edge is installed locally and system fallback is not disabled
- **WHEN** `e2e/visual-audit/run.mjs` runs pre-flight
- **THEN** it selects the available channel cleanly and proceeds to run the full visual audit suite

### Requirement: Strict Vitest and TypeScript build isolation with unit tests
`vite.config.ts` SHALL exclude `e2e/**` from Vitest discovery so `npm test` and `npm run build` remain isolated from Playwright specs, and Vitest SHALL include unit tests covering the pure manifest, route uniqueness, Stitch ID mapping, and report builder helpers (`[Q3]`).

#### Scenario: Vitest runs unit tests without discovering Playwright spec files
- **GIVEN** `e2e/visual-audit/visual-audit.spec.ts` exists in the repository
- **WHEN** `npm test` and `npm run build` execute
- **THEN** Vitest ignores `e2e/visual-audit/*.spec.ts`, executes the pure harness unit tests in `src/test/visualAuditHarness.test.ts`, and exits `0`
- **AND** `tsc && vite build` succeeds cleanly with zero TypeScript errors

### Requirement: SemVer MINOR bump aligned across package files and APP_VERSION
`npf-web-core-manager` SHALL bump its version from `0.20.0` to `0.21.0` (`MINOR` pre-`1.0.0`, `[Q5]`, `[Q4]`) consistently across `package.json`, `package-lock.json` (root and `packages[""]`), and `src/version.ts` (`APP_VERSION`), preserving existing `0.20.0` working-tree edits from `NPF-53.2`.

#### Scenario: Package version, lockfile, and APP_VERSION all match 0.21.0
- **GIVEN** `NPF-55.2` is implemented on top of the `0.20.0` working tree
- **WHEN** verifying `package.json`, `package-lock.json`, and `src/version.ts`
- **THEN** all three sources declare `0.21.0` consistently
- **AND** the integration commit message note includes `[skip ci]` when updating the version locally

### Requirement: Visual Audit Coverage for NPF-43.2 Containers and Fixtures
`e2e/visual-audit/manifest.ts` and `fixtures.ts` SHALL include `change-dependencies-panel` (`06-change-inspect`), `openspec-version-status-badge` (`01-dashboard`, `07-repositories-map`, `08-repository-detail`), and synthetic `NPF-38`/`NPF-39` payload fields without breaking live-network isolation (`[A4]`, `[S1]`, `[Q3]`).

#### Scenario: Visual audit verifies new containers cleanly
- **GIVEN** `e2e/visual-audit/fixtures.ts` seeds `dependency_closure_mode`, `depends_on_changes`, and `openspec_version_status` across mock payloads
- **WHEN** `npm run test:visual-audit` executes across all 10 routes
- **THEN** `01-dashboard`, `06-change-inspect`, `07-repositories-map`, and `08-repository-detail` report `status: "passed"` with the new containers visible and zero unmocked requests

### Requirement: SemVer MINOR Bump to 0.22.0 Aligned Across Package Files and APP_VERSION
`npf-web-core-manager` SHALL bump its version from `0.21.0` to `0.22.0` (`MINOR` pre-`1.0.0`, `[Q5]`, `[Q4]`) consistently in `package.json`, `package-lock.json` (root and `packages[""]`), and `src/version.ts` (`APP_VERSION`), syncing `npf-doc-technical-design/docs/01-arquitectura.md:33`.

#### Scenario: All version declarations report 0.22.0 consistently
- **GIVEN** `NPF-43.2` implementation is complete
- **WHEN** inspecting `package.json`, `package-lock.json`, `src/version.ts`, and `npf-doc-technical-design/docs/01-arquitectura.md:33`
- **THEN** all four references declare `0.22.0` consistently
- **AND** the integration commit message note includes `[skip ci]`
