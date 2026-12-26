# pipeline-telemetry-cockpit-ui Specification

## Purpose

TBD - created by archiving change pipeline-telemetry-cockpit-ui. Update Purpose after archive.

## Requirements

### Requirement: Pipeline Telemetry API Client and Window Selector
`projectsService.getProjectPipelineMetrics` SHALL call `GET /api/v1/projects/{encodeURIComponent(projectRef)}/pipeline-metrics?window_days={7|30|90|all}` (default `"30"`), typed to `PipelineMetricsResponse`, with `PipelineTelemetrySection` exposing a `7d | 30d | 90d | Todo` selector inside `pipeline-telemetry-window-selector` (`[A1]`, `[D1]`, `[S1]`).

#### Scenario: Window selector triggers URL-encoded API fetch
- **GIVEN** an authenticated user with `VIEWER` access on project `NPF` opens `/projects/NPF`
- **WHEN** `PipelineTelemetrySection` mounts
- **THEN** it requests `GET /api/v1/projects/NPF/pipeline-metrics?window_days=30` with the `30d` button marked `aria-pressed="true"`
- **WHEN** the user selects `7d`, `90d`, or `Todo`
- **THEN** it requests `?window_days=7`, `?window_days=90`, or `?window_days=all` respectively and updates the displayed telemetry

### Requirement: Phase Durations and Retry Rate KPI Cards
`pipeline-telemetry-kpis` SHALL display `PLANNING`, `APPLYING`, and `VERIFYING` average/median durations (`active_count` included), Review/QA rejection rates with raw retry totals and denominators, and archived throughput total with trend comparison. Any `null` duration, rate, or trend SHALL render honestly as `—` without fabricating zeros (`[D1]`).

#### Scenario: Valid durations, retry rates, and prior-window trend render accurately
- **GIVEN** `phase_durations` has numeric `avg_hours`/`median_hours`, `retries` has `review_rejection_rate_pct: 25.0` (`1/4`, `2` retries) and `qa_rejection_rate_pct: 0.0`, and `throughput` has `archived_changes_total: 6`, `trend_pct: 50.0`, `trend_direction: "UP"`
- **WHEN** `pipeline-telemetry-kpis` renders
- **THEN** each phase card shows its average, median, sample count, and active count
- **AND** Review/QA cards show `25.0%` (`1/4 · 2 reintentos`) and `0.0%`, and throughput shows `6` with `+50%`

#### Scenario: Null metrics and window_days=all render honest placeholders
- **GIVEN** `window_key` is `"all"`, phase durations have `sample_count: 0` with `null` avg/median fields, `qa_rejection_rate_pct` is `null`, and `trend_pct`/`trend_direction` are `null`
- **WHEN** `pipeline-telemetry-kpis` renders
- **THEN** missing durations, QA rate, and prior-window trend render as `—` without `NaN`, `"null"`, or `"None"` text

### Requirement: Archived Throughput Chart, Repository Breakdown, and Bottleneck Callout
`pipeline-telemetry-throughput` SHALL render `throughput.by_period` using a native SVG bar chart without adding chart dependencies (`[A3]`). `pipeline-telemetry-repositories` SHALL list `throughput.by_repository` sorted by repository with URL-encoded links to `/projects/:projectKey/repositories/:repoRef`. When `throughput.bottleneck` is non-null, `pipeline-telemetry-bottleneck` SHALL render it with severity styling.

#### Scenario: Bottleneck banner and repository breakdown display actionable counts
- **GIVEN** `throughput.by_repository` contains `npf-svc-core-manager` (2 blocked, 3 review retries, `avg_applying_hours: 4.5`) and `npf-web-core-manager` (0 blocked, `avg_applying_hours: null`) and `throughput.bottleneck` targets `npf-svc-core-manager` with `severity: "CRITICAL"`
- **WHEN** the telemetry section renders
- **THEN** `pipeline-telemetry-bottleneck` displays `bottleneck.reason` with `CRITICAL` styling and a link to `/projects/NPF/repositories/npf-svc-core-manager`
- **AND** `pipeline-telemetry-repositories` displays both rows with `4.5 h` and `—` respectively

#### Scenario: Empty throughput buckets and null bottleneck degrade cleanly
- **GIVEN** `throughput.by_period` is `[]`, `throughput.by_repository` is `[]`, and `throughput.bottleneck` is `null`
- **WHEN** the telemetry section renders
- **THEN** `pipeline-telemetry-bottleneck` is omitted and throughput/repository panels display Spanish empty-state messages without errors

### Requirement: Agent, Model Distribution, Active Snapshot, and Data Quality
`pipeline-telemetry-agents` SHALL display `agent_distribution` (including `USER`, `SYSTEM`, `ANTIGRAVITY`), `model_distribution` distinguishing `is_attributed: false` / `model: null` honestly as `"Sin modelo atribuido"`, `active_agents_snapshot`, and contextual `data_quality` notices when phase or model metadata is absent (`[D1]`, `[D2]`).

#### Scenario: Mixed attributed and unattributed logs render accurately
- **GIVEN** `model_distribution` has `claude-sonnet` (`is_attributed: true`, `2`, `50.0%`) and `model: null` (`is_attributed: false`, `2`, `50.0%`), `active_agents_snapshot` has `npf-implementer-agent` (`1`), and `data_quality.has_model_metadata` is `true`
- **WHEN** `pipeline-telemetry-agents` renders
- **THEN** both attributed and unattributed model rows render their exact counts and shares
- **AND** `active_agents_snapshot` displays active agent pills

#### Scenario: Missing phase and model metadata show honest data-quality notes
- **GIVEN** `data_quality.has_sufficient_phase_data` is `false` and `data_quality.has_model_metadata` is `false`
- **WHEN** `pipeline-telemetry-agents` renders
- **THEN** visible notices explain that historical phase transitions or model metadata are not yet recorded in the window

### Requirement: Graceful Degradation, SSE Coherence, and Stitch Alignment
`PipelineTelemetrySection` SHALL load only after Cockpit resolves `/dashboard` (preserving zero fetches on `?story=` redirects) and handle `404` (including pre-`0.16.0` backends), `403`, `422`, `5xx`, and network errors inline with sanitized copy and `Reintentar` (`[S1]`, `[S2]`). Query `['pipeline_metrics', projectKey, ...]` SHALL use `useRealtimeRefetchInterval(30_000)` and SSE invalidation, using `kebab-case` `data-container` attributes aligned to Stitch (`[A4]`).

#### Scenario: Remote 404 or server error does not crash Cockpit Zones 1-4
- **GIVEN** `/dashboard` returns HTTP `200` and `/pipeline-metrics` returns HTTP `404` (endpoint not deployed yet) or HTTP `500`
- **WHEN** the Cockpit renders
- **THEN** Zones 1-4 remain interactive and intact
- **AND** `pipeline-telemetry-error-state` renders an inline sanitized message (`role="alert"`) without stack traces or secrets and a `Reintentar` button without retrying `404` automatically

#### Scenario: Story deep-link redirect triggers zero telemetry fetches
- **GIVEN** the user opens `/projects/NPF?story=NPF-53`
- **WHEN** `ProjectOperationsDashboard` mounts
- **THEN** it redirects immediately to `/projects/NPF/stories/NPF-53` without requesting `/pipeline-metrics`

#### Scenario: SSE events invalidate pipeline metrics cache
- **GIVEN** `RealtimeEventsProvider` receives `openspec.sync.completed`, `story.updated`, `change.updated`, or `stream.reset` for `NPF`
- **WHEN** the event is processed
- **THEN** TanStack Query invalidates `['pipeline_metrics', 'NPF']` (or `['pipeline_metrics']` on `stream.reset`)

### Requirement: Frontend SemVer Minor Bump Alignment
Per `[Q5]` and `[Q4]`, `npf-web-core-manager` SHALL bump its SemVer version from `0.19.0` to `0.20.0` (`MINOR`) across `package.json`, `package-lock.json` (root and `packages[""]`), and `src/version.ts` (`APP_VERSION`), matching living documentation.

#### Scenario: Package metadata and runtime APP_VERSION stay aligned at 0.20.0
- **GIVEN** `NPF-53.2` implementation is complete
- **WHEN** `package.json`, `package-lock.json`, and `src/version.ts` are inspected
- **THEN** all declare `"0.20.0"` / `'0.20.0'` and `Header.tsx` renders `CORE MANAGER v0.20.0`
