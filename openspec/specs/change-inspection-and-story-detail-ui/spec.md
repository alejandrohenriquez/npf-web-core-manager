# change-inspection-and-story-detail-ui Specification

## Purpose

TBD - created by archiving change npf-web-core-manager-npf-32-1. Update Purpose after archive.

## Requirements

### Requirement: Dedicated Change Inspection Route and Shared Stitch Panel
The web console SHALL expose a protected route `/projects/:projectKey/changes/:ref` rendering `ChangeInspectView` and reusing `ChangeInspectPanel` (`data-container="change-inspect-sheet"`) aligned with Stitch `node_1952141778839719652` and `node_11192088549311678533` (`[A4]`). It SHALL consume `GET /api/v1/changes/{change_ref}` (URL-encoded) and display story/epic links, `cited_principles`, `last_agent_name`, `last_pulse_at`, `openspec-artifact-graph`, and the 4 canonical panels.

#### Scenario: Complete artifact set (Stitch OD-14.1 variant)
- **GIVEN** `GET /api/v1/changes/NPF-32.1` returns `proposal.md`, `design.md`, two files under `specs/`, and `tasks.md`, with `cited_principles: ["[A4]", "[S1]", "[S2]"]`, `last_agent_name: "npf-implementer-agent"`, and `last_pulse_at`
- **WHEN** the user navigates to `/projects/NPF/changes/NPF-32.1`
- **THEN** the header renders `NPF-32.1`, repository, epic/story link, chips `[A4]`, `[S1]`, `[S2]`, agent name, and relative pulse timestamp
- **AND** all four panels (`openspec-proposal-panel`, `openspec-design-panel`, `openspec-spec-panel` with selector for the 2 specs, and `story-task-list`) are rendered with `Vista | Markdown` toggle, short `SHA-256`, copy action, and review status badge

#### Scenario: Pending design artifact variant (Stitch OD-14.2 variant)
- **GIVEN** `GET /api/v1/changes/NPF-32.2` returns `proposal.md` (`APPROVED`), `specs/ui/spec.md` (`APPROVED`, `specs_count: 1`), `tasks.md`, and `design.md` missing or `review_status: "UNREVIEWED"` with `artifact_status.design === "pending"`
- **WHEN** `/projects/NPF/changes/NPF-32.2` renders
- **THEN** `openspec-artifact-graph` marks `design.md` as pending and `openspec-spec-panel` shows `1 Spec`
- **AND** `openspec-design-panel` renders an informational amber banner (`"Diseño pendiente de aprobación"` / `"Pendiente de sincronización"` when absent) alongside the draft content (if available) and review actions for `ARCHITECT+`

#### Scenario: Loading, not found, and error states on dedicated route
- **GIVEN** `GET /api/v1/changes/UNKNOWN` is loading or returns `404`/`403`/network error
- **WHEN** `/projects/NPF/changes/UNKNOWN` renders
- **THEN** the view shows a skeleton state while loading or a sanitized error banner (`change-inspect-error-state`) with `Reintentar` and link back to `/projects/NPF/changes`

### Requirement: Task Status Display (`READY` / `APPLYING` / `DONE`)
`StoryTaskReadOnlyList` (`data-container="story-task-list"`) SHALL display each task's individual status using `task.status` (`READY`, `APPLYING`, `DONE`) with fallback derived from `is_completed` when `status` is absent, supporting filtering by `ALL`, `READY`, `APPLYING`, and `DONE` plus section grouping and search (`[D3]`).

#### Scenario: Rendering mixed task statuses
- **GIVEN** a Change has tasks with statuses `DONE`, `APPLYING`, and `READY`
- **WHEN** `story-task-list` renders
- **THEN** `DONE` tasks display emerald check styling and badge `DONE`, `APPLYING` tasks display active indigo indicator and badge `APPLYING`, and `READY` tasks display slate/amber indicator and badge `READY`
- **AND** clicking filter `APPLYING` narrows the visible list strictly to `APPLYING` tasks

### Requirement: Artifact Review Flows, Authorship, and Stale Detection
`ChangeInspectPanel` and `OpenSpecArtifactReadOnlyViewer` SHALL implement `Validar y aprobar` (`POST .../approve`) and `Solicitar cambios` (`POST .../request-changes` with mandatory trimmed `reason`), URL-encoding `change_ref` and `artifact.artifact_id || artifact.rel_path`. They SHALL display authorship (`approved_by`, `requested_changes_by`, timestamps, `requested_changes_reason`) and warn when `is_approval_stale === true` (`[D2]`).

#### Scenario: Architect approves a stale artifact
- **GIVEN** an authenticated `ARCHITECT` views an artifact in active project `NPF` with `review_status: "APPROVED"`, `is_approval_stale: true`, and `approved_by.name: "Ana"`
- **WHEN** the artifact panel renders
- **THEN** it shows authorship `"Aprobado por Ana"`, a prominent warning `"Modificado tras aprobación"`, and an enabled `Validar y aprobar` button
- **AND** clicking `Validar y aprobar` calls `POST /api/v1/changes/NPF-32.1/artifacts/design/approve` and invalidates `['change_detail']`, `['changes', 'NPF']`, `['story']`, `['stories', 'NPF']`, and `['project_dashboard', 'NPF']`

#### Scenario: Architect requests changes with mandatory reason
- **GIVEN** an authenticated `ARCHITECT` clicks `Solicitar cambios` on `design.md`
- **WHEN** `request-changes-dialog` opens with an empty or whitespace-only textarea
- **THEN** submission is blocked with an inline validation message
- **AND** after entering `"Falta manejo de 409 en agrupación"` and submitting, the app calls `POST /api/v1/changes/NPF-32.1/artifacts/design/request-changes` with `{ reason: "Falta manejo de 409 en agrupación" }`
- **AND** on success the panel renders badge `NEEDS_CHANGES`, the reason, and reviewer authorship

### Requirement: Artifact Review RBAC, Archived Lock, and Safe Mermaid Fallback
Artifact review mutations SHALL be enabled ONLY when `project.status !== 'ARCHIVED'` and the user holds `ARCHITECT`, `OWNER`, or `is_system_admin`, evaluated *fail-closed* via `useUserProfileQuery()` (`[S2]`). Fenced ```` ```mermaid ```` blocks SHALL render safely as formatted monospace source without adding a runtime `mermaid` dependency (`[A3]`, `[A4](d)`).

#### Scenario: Viewer, Developer, profile error, or archived project cannot review artifacts
- **GIVEN** the user holds role `VIEWER` or `DEVELOPER`, or the user profile query failed, or the project status is `ARCHIVED`
- **WHEN** `ChangeInspectView` or `OpenSpecArtifactReadOnlyViewer` renders
- **THEN** a read-only explanation banner (`change-inspect-readonly-banner`) is displayed and `Validar y aprobar` / `Solicitar cambios` controls are disabled with explanatory text
- **AND** no review HTTP mutation is dispatched

#### Scenario: Mermaid code blocks rendered safely without external dependency
- **GIVEN** an artifact Markdown contains a fenced ```` ```mermaid ```` block
- **WHEN** the artifact panel renders in `Vista` mode
- **THEN** it renders the block inside a styled monospace container labeled `"Diagrama Mermaid (fuente)"` without crashing or adding a runtime `mermaid` dependency (`[A3]`, `[A4](d)`)

### Requirement: Aligned `StoryDetailSheet` and `?story=:key` Deep Link
`StoryDetailSheet` (`data-container="story-detail-sheet"`, Stitch `node_11982215584617131856`) SHALL render 4 real KPI cards (`story-detail-kpis`), linked change cards (`story-linked-changes`) with `Proposal`/`Design`/`Specs`/`Tareas` summaries and `Inspeccionar` links to `/projects/:projectKey/changes/:ref`, and pass review/RBAC props to its 4 tabs. `ProjectOperationsDashboard` SHALL open and clear `StoryDetailSheet` via `?story=:key`.

#### Scenario: Deep-linking from Change inspection to parent Story in Cockpit
- **GIVEN** the user inspects `NPF-32.1` at `/projects/NPF/changes/NPF-32.1`
- **WHEN** the user clicks `Detalle Historia NPF-32`
- **THEN** the router navigates to `/projects/NPF?story=NPF-32`
- **AND** `ProjectOperationsDashboard` opens `story-detail-sheet` for `NPF-32`, displaying KPI cards, `Changes vinculados (1:N)` with `Proposal`/`Design`/`Specs`/`Tareas`, and the `Inspeccionar` link back to `/projects/NPF/changes/NPF-32.1`

### Requirement: Artifact Approval Source Audit Badge and HUMAN_WEB Submission
`changesService.approveArtifact` and `changesService.requestArtifactChanges` SHALL default `approval_source` to `"HUMAN_WEB"`. `ChangeInspectPanel` and `OpenSpecArtifactReadOnlyViewer` SHALL render `data-container="artifact-approval-source-badge"` contextualized by `review_status`, hiding it when `approval_source` is `null` or `UNREVIEWED` (`[D2]`, `[A4]`).

#### Scenario: Web approve and request-changes send HUMAN_WEB source
- **GIVEN** an authenticated `ARCHITECT` triggers `"Validar y aprobar"` or `"Solicitar cambios"` from any web view (`ChangeInspectPanel`, `StoryDetailSheet`, or `ProjectOperationsDashboard`)
- **WHEN** `changesService.approveArtifact` or `changesService.requestArtifactChanges` executes without an explicit override
- **THEN** `POST .../approve` sends JSON body `{ approval_source: "HUMAN_WEB" }`
- **AND** `POST .../request-changes` sends JSON body `{ reason: "<reason>", approval_source: "HUMAN_WEB" }`

#### Scenario: Contextual badge renders for APPROVED and NEEDS_CHANGES sources
- **GIVEN** an artifact is `APPROVED` with `approval_source: "REVIEWER_AGENT"` (and `approved_by: null`) and another is `NEEDS_CHANGES` with `approval_source: "HUMAN_WEB"`
- **WHEN** `ChangeInspectPanel` or `OpenSpecArtifactReadOnlyViewer` renders both artifacts
- **THEN** the first renders `artifact-approval-source-badge` with `"Aprobado · Agente revisor (REVIEWER_AGENT)"` even without an actor summary
- **AND** the second renders `artifact-approval-source-badge` with `"Ajustes · Web (HUMAN_WEB)"` using distinct warning/error styling

#### Scenario: Badge covers AUTO_POLICY and SERVICE_TOKEN and hides on UNREVIEWED or pre-022 null
- **GIVEN** artifacts with `APPROVED` + `"AUTO_POLICY"`, `APPROVED` + `"SERVICE_TOKEN"`, `APPROVED` + `null` (pre-`022`), and `UNREVIEWED` + `null`
- **WHEN** the artifact panels render
- **THEN** `"AUTO_POLICY"` and `"SERVICE_TOKEN"` display distinct Spanish source badges with enum code
- **AND** no `artifact-approval-source-badge` is rendered when `approval_source` is `null` or `review_status` is `"UNREVIEWED"`

#### Scenario: Stale APPROVED artifact retains origin badge alongside stale banner
- **GIVEN** an artifact has `review_status: "APPROVED"`, `is_approval_stale: true`, and `approval_source: "HUMAN_WEB"`
- **WHEN** `ChangeInspectPanel` renders the panel
- **THEN** both `artifact-stale-banner` and `artifact-approval-source-badge` (`"Aprobado · Web (HUMAN_WEB)"`) are visible
