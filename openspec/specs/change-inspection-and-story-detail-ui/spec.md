# change-inspection-and-story-detail-ui Specification

## Purpose

TBD - created by archiving change npf-web-core-manager-npf-32-1. Update Purpose after archive.

## Requirements

### Requirement: Dedicated Change Inspection Route and Shared Stitch Panel
The web console SHALL expose `/projects/:projectKey/changes/:ref` as the sole Change inspection surface, rendering `ChangeInspectView` and `ChangeInspectPanel` (`data-container="change-inspect-sheet"`) aligned with Stitch `node_1952141778839719652` and `node_11192088549311678533` without right-side `Sheet` drawers (`[A4]`). It SHALL link parent stories to `/projects/:projectKey/stories/:storyKey` and support optional `?panel=` and `?artifact=` deep-scroll hints.

#### Scenario: Complete artifact set (Stitch OD-14.1 variant)
- **GIVEN** `GET /api/v1/changes/NPF-49.1` returns `proposal.md`, `design.md`, two files under `specs/`, and `tasks.md`, with `cited_principles`, `last_agent_name`, and `last_pulse_at`
- **WHEN** the user navigates to `/projects/NPF/changes/NPF-49.1`
- **THEN** the header renders `NPF-49.1`, repository, epic/story link to `/projects/NPF/stories/NPF-49`, cited principles chips, agent name, and relative pulse timestamp
- **AND** all four panels (`openspec-proposal-panel`, `openspec-design-panel`, `openspec-spec-panel` with selector for the 2 specs, and `story-task-list`) render with `Vista | Markdown` toggle, short `SHA-256`, copy action, and review status badge

#### Scenario: Pending design artifact variant (Stitch OD-14.2 variant)
- **GIVEN** `GET /api/v1/changes/NPF-49.2` returns `proposal.md` (`APPROVED`), `specs/ui/spec.md` (`APPROVED`, `specs_count: 1`), `tasks.md`, and `design.md` missing or `UNREVIEWED` with `artifact_status.design === "pending"`
- **WHEN** `/projects/NPF/changes/NPF-49.2` renders
- **THEN** `openspec-artifact-graph` marks `design.md` as pending and `openspec-spec-panel` shows `1 Spec`
- **AND** `openspec-design-panel` renders an amber banner (`"Diseño pendiente de aprobación"` / `"Pendiente de sincronización"` when absent) alongside review actions for `ARCHITECT+`

#### Scenario: Optional panel and artifact query params focus target section
- **GIVEN** a user navigates to `/projects/NPF/changes/NPF-49.1?panel=specs&artifact=specs%2Fui%2Fspec.md`
- **WHEN** the Change finishes loading
- **THEN** `openspec-spec-panel` selects `specs/ui/spec.md` and scrolls the target panel into view without opening any `Sheet` overlay

#### Scenario: Loading, not found, and error states on dedicated route
- **GIVEN** `GET /api/v1/changes/UNKNOWN` is loading or returns `404`/`403`/network error
- **WHEN** `/projects/NPF/changes/UNKNOWN` renders
- **THEN** the view shows `change-inspect-loading-state` while loading or a sanitized error banner (`change-inspect-error-state`) with `Reintentar` and link back to `/projects/NPF/changes`

### Requirement: Task Status Display (`READY` / `APPLYING` / `DONE`)
`StoryTaskReadOnlyList` (`data-container="story-task-list"`) SHALL display each task's individual status using `task.status` (`READY`, `APPLYING`, `DONE`) with fallback derived from `is_completed` when `status` is absent, supporting filtering by `ALL`, `READY`, `APPLYING`, and `DONE` plus section grouping and search (`[D3]`).

#### Scenario: Rendering mixed task statuses
- **GIVEN** a Change has tasks with statuses `DONE`, `APPLYING`, and `READY`
- **WHEN** `story-task-list` renders
- **THEN** `DONE` tasks display emerald check styling and badge `DONE`, `APPLYING` tasks display active indigo indicator and badge `APPLYING`, and `READY` tasks display slate/amber indicator and badge `READY`
- **AND** clicking filter `APPLYING` narrows the visible list strictly to `APPLYING` tasks

### Requirement: Artifact Review Flows, Authorship, and Stale Detection
`ChangeInspectPanel` and `OpenSpecArtifactReadOnlyViewer` SHALL implement `Validar y aprobar` (`POST .../approve`) and `Solicitar cambios` (`POST .../request-changes` with mandatory trimmed `reason`), URL-encoding `change_ref` and prioritizing `artifact.rel_path` over `artifact.artifact_id` (`NPF-35.1`). They SHALL display authorship, `is_approval_stale` warnings, and handle `409 AMBIGUOUS_ARTIFACT_ID` with a sanitized message (`[D2]`, `[S1]`).

#### Scenario: Multi-spec artifact approval prioritizes rel_path over artifact_id
- **GIVEN** an artifact has `artifact_id: "spec"` and `rel_path: "specs/ui/spec.md"` in a multi-spec Change
- **WHEN** an authenticated `ARCHITECT` clicks `Validar y aprobar` or submits `Solicitar cambios`
- **THEN** `getArtifactActionId` returns `"specs/ui/spec.md"`
- **AND** `changesService` calls `POST /api/v1/changes/NPF-49.1/artifacts/specs%2Fui%2Fspec.md/approve` (or `.../request-changes`) with `approval_source: "HUMAN_WEB"`

#### Scenario: Fallback to artifact_id when rel_path is blank
- **GIVEN** an artifact record has an empty or whitespace-only `rel_path` and `artifact_id: "design"`
- **WHEN** `getArtifactActionId` runs
- **THEN** it returns `"design"` as fallback

#### Scenario: Sanitized handling of 409 AMBIGUOUS_ARTIFACT_ID
- **GIVEN** the backend responds `409` with `code: "AMBIGUOUS_ARTIFACT_ID"` on approve or request-changes
- **WHEN** `mapArtifactReviewError` maps the error
- **THEN** it displays a sanitized Spanish message instructing the user to refresh and retry without exposing raw stack traces or internal payloads

#### Scenario: Architect approves a stale artifact
- **GIVEN** an authenticated `ARCHITECT` views an artifact in active project `NPF` with `review_status: "APPROVED"`, `is_approval_stale: true`, and `approved_by.name: "Ana"`
- **WHEN** the artifact panel renders and the architect clicks `Validar y aprobar`
- **THEN** it shows `"Aprobado por Ana"`, `"Modificado tras aprobación"`, and invalidates `['change_detail']`, `['changes', 'NPF']`, `['story']`, `['stories', 'NPF']`, and `['project_dashboard', 'NPF']` after success

#### Scenario: Architect requests changes with mandatory reason
- **GIVEN** an authenticated `ARCHITECT` clicks `Solicitar cambios` on `design.md`
- **WHEN** `request-changes-dialog` opens with whitespace-only text, submission is blocked; after entering a valid reason and submitting
- **THEN** the app calls `POST .../request-changes` with trimmed `reason` and renders `NEEDS_CHANGES`, the reason, and reviewer authorship

### Requirement: Artifact Approval Source Audit Badge and HUMAN_WEB Submission
`changesService.approveArtifact` and `changesService.requestArtifactChanges` SHALL default `approval_source` to `"HUMAN_WEB"`. `ChangeInspectPanel` and `OpenSpecArtifactReadOnlyViewer` SHALL render `data-container="artifact-approval-source-badge"` contextualized by `review_status`, hiding it when `approval_source` is `null` or `UNREVIEWED` (`[D2]`, `[A4]`).

#### Scenario: Web approve and request-changes send HUMAN_WEB source
- **GIVEN** an authenticated `ARCHITECT` triggers `"Validar y aprobar"` or `"Solicitar cambios"` from `ChangeInspectView` or `StoryDetailView`
- **WHEN** `changesService.approveArtifact` or `changesService.requestArtifactChanges` executes without an explicit override
- **THEN** `POST .../approve` sends `{ approval_source: "HUMAN_WEB" }` and `POST .../request-changes` sends `{ reason: "<reason>", approval_source: "HUMAN_WEB" }`

#### Scenario: Contextual badge renders for APPROVED and NEEDS_CHANGES sources
- **GIVEN** an artifact is `APPROVED` with `approval_source: "REVIEWER_AGENT"` (and `approved_by: null`) and another is `NEEDS_CHANGES` with `approval_source: "HUMAN_WEB"`
- **WHEN** `ChangeInspectPanel` or `OpenSpecArtifactReadOnlyViewer` renders both artifacts
- **THEN** the first shows `"Aprobado · Agente revisor (REVIEWER_AGENT)"` and the second shows `"Ajustes · Web (HUMAN_WEB)"` in `artifact-approval-source-badge`

#### Scenario: Badge covers AUTO_POLICY and SERVICE_TOKEN and hides on UNREVIEWED or pre-022 null
- **GIVEN** artifacts with `APPROVED` + `"AUTO_POLICY"`, `APPROVED` + `"SERVICE_TOKEN"`, `APPROVED` + `null`, and `UNREVIEWED` + `null`
- **WHEN** the artifact panels render
- **THEN** `"AUTO_POLICY"` and `"SERVICE_TOKEN"` render distinct badges with enum codes, and no `artifact-approval-source-badge` renders for `null` or `"UNREVIEWED"`

#### Scenario: Stale APPROVED artifact retains origin badge alongside stale banner
- **GIVEN** an artifact has `review_status: "APPROVED"`, `is_approval_stale: true`, and `approval_source: "HUMAN_WEB"`
- **WHEN** `ChangeInspectPanel` renders the panel
- **THEN** both `artifact-stale-banner` and `artifact-approval-source-badge` (`"Aprobado · Web (HUMAN_WEB)"`) are visible

### Requirement: Dedicated Story Detail Route and Legacy Query Redirect
The console SHALL expose a protected route `/projects/:projectKey/stories/:storyRef` rendering `StoryDetailView` (`story-detail-view`, `story-detail-sheet` split faithful to Stitch `node_11982215584617131856`) with header, 4 KPIs, 1:N changes, dependencies, and 4 operational tabs, without `Sheet` drawers (`[A4]`). Legacy URLs `/projects/:projectKey?story=:key` SHALL redirect with `replace` to `/projects/:projectKey/stories/:key`.

#### Scenario: Full-page split layout and operational tabs on StoryDetailView
- **GIVEN** an authenticated user navigates to `/projects/NPF/stories/NPF-49`
- **WHEN** `GET /api/v1/stories/NPF-49` resolves with linked changes, dependencies, tasks, artifacts, questions, and logs
- **THEN** the view renders `story-detail-view`, `story-detail-header` (with return links to Cockpit and Changes/Kanban), `story-detail-kpis` (4 real KPIs), and the 2-column split `story-detail-sheet` (`lg:col-span-5` metadata, visible description, acceptance criteria, and dependency links to `/projects/NPF/stories/:depKey`; `lg:col-span-7` `story-linked-changes` with links to `/projects/NPF/changes/:ref` and `/projects/NPF/repositories/:repoRef`)
- **AND** below the split renders `openspec-artifact-graph` and the 4 operational tabs (`story-task-list`, `openspec-artifact-viewer` with `artifact-approval-source-badge`, `QuestionInboxList` with `question-answer-source-badge`, and `story-activity-timeline`) with fail-closed `ARCHITECT+` RBAC and `ARCHIVED` lock (`[S2]`)

#### Scenario: Legacy query URL redirects to dedicated story route
- **GIVEN** a user or bookmark opens `/projects/NPF?story=NPF-49`
- **WHEN** the route resolves
- **THEN** React Router redirects with `replace` to `/projects/NPF/stories/NPF-49` without opening a `Sheet` drawer or loading the Cockpit dashboard

#### Scenario: Loading and sanitized error states on StoryDetailView
- **GIVEN** `GET /api/v1/stories/UNKNOWN` is loading or fails with `404`/`403`/network error
- **WHEN** `/projects/NPF/stories/UNKNOWN` renders
- **THEN** the view shows `story-detail-loading-state` while loading or a sanitized `story-detail-error-state` with `Reintentar` and navigation back to Cockpit and Kanban

#### Scenario: Absence of StoryDetailSheet and change-inspect right-side drawer in production
- **GIVEN** the production source tree after `NPF-49.1`
- **WHEN** inspecting consumers of `src/components/ui/sheet.tsx`
- **THEN** `StoryDetailSheet.tsx` is deleted and neither `BoardView`, `ProjectOperationsDashboard`, nor `ChangesCatalogView` mounts a right-side `Sheet` for story detail or change inspection
- **AND** `src/components/ui/sheet.tsx` is retained strictly for `ProjectRepositoryGraph.tsx`

### Requirement: Artifact Review RBAC, Archived Lock, and Visual Mermaid SVG Rendering
Artifact review mutations SHALL be enabled ONLY when `project.status !== 'ARCHIVED'` and the user holds `ARCHITECT`, `OWNER`, or `is_system_admin`, evaluated *fail-closed* via `useUserProfileQuery()` (`[S2]`). Mermaid blocks SHALL render lazily as sanitized SVG via `mermaid` (`securityLevel: "strict"`) and `DOMPurify` inside `mermaid-diagram-block` with `Diagrama | Código` toggle and `Copiar`, falling back to `mermaid-source-block` on error (`[S1]`, `[A4]`).

#### Scenario: Viewer, Developer, profile error, or archived project cannot review artifacts
- **GIVEN** the user holds role `VIEWER` or `DEVELOPER`, or the user profile query failed, or the project status is `ARCHIVED`
- **WHEN** `ChangeInspectView` or `OpenSpecArtifactReadOnlyViewer` renders
- **THEN** a read-only explanation banner (`change-inspect-readonly-banner`) is displayed and `Validar y aprobar` / `Solicitar cambios` controls are disabled with explanatory text
- **AND** no review HTTP mutation is dispatched

#### Scenario: Mermaid code blocks rendered as sanitized SVG with source toggle and fallback
- **GIVEN** an artifact Markdown contains a tagged or untagged Mermaid diagram block
- **WHEN** the artifact panel renders in `Vista` mode
- **THEN** `SafeMarkdownContent` displays `[data-container="mermaid-diagram-block"]` with the lazily rendered sanitized SVG (`securityLevel: "strict"`), `Diagrama | Código` toggle, and `Copiar` button
- **AND** toggling `Código` or encountering a syntax/render error displays `[data-container="mermaid-source-block"]` (with a non-blocking `role="alert"` warning on error) without breaking the rest of the artifact

### Requirement: Read-Only Change Dependencies Panel in ChangeInspectPanel
`ChangeInspectPanel` SHALL render `data-container="change-dependencies-panel"` (aligned read-only with Stitch `node_1952141778839719652` and `node_11192088549311678533`) displaying `depends_on_changes`, summary counts (`closed / total` and pending count), clickable links to `/projects/:projectKey/changes/:ref`, explicit `Cerrada` / `Pendiente` badges, and a graceful empty fallback (`[D1]`, `[A4]`).

#### Scenario: Render mixed pending and closed change dependencies with clickable links
- **GIVEN** `GET /api/v1/changes/NPF-43.2` returns `depends_on_changes` with `NPF-38.1` (`is_closed: true`, `is_pending: false`, `phase: "ARCHIVED"`) and `NPF-43.1` (`is_closed: false`, `is_pending: true`, `phase: "PENDING"`), `change_dependencies_total: 2`, `change_dependencies_closed_count: 1`, and `pending_change_dependencies_count: 1`
- **WHEN** `/projects/NPF/changes/NPF-43.2` renders
- **THEN** `change-dependencies-panel` displays `"1/2 cerradas"` and a pending badge (`"1 pendiente"`)
- **AND** renders clickable links to `/projects/NPF/changes/NPF-38.1` (badge `Cerrada`) and `/projects/NPF/changes/NPF-43.1` (badge `Pendiente`) showing repository name and phase

#### Scenario: Graceful fallback when a change has no dependencies
- **GIVEN** `GET /api/v1/changes/NPF-43.2` returns `depends_on_changes: []`, `change_dependencies_total: 0`, and `pending_change_dependencies_count: 0` (or omits those fields)
- **WHEN** `ChangeInspectPanel` renders
- **THEN** `change-dependencies-panel` remains visible and displays `"Sin dependencias de Change registradas."` without errors or empty broken links

#### Scenario: Fallback rendering from pending/closed ref string arrays
- **GIVEN** a transitional payload leaves `depends_on_changes` empty while populating `pending_change_dependencies: ["NPF-43.1"]` and `closed_change_dependencies: ["NPF-38.1"]`
- **WHEN** `ChangeInspectPanel` renders
- **THEN** `change-dependencies-panel` renders URL-encoded links to `/projects/NPF/changes/NPF-43.1` (`Pendiente`) and `/projects/NPF/changes/NPF-38.1` (`Cerrada`) without inventing phase or repository values

#### Scenario: URL-encoding special refs and read-only boundary
- **GIVEN** a dependency item carries `ref: "npf-svc-core-manager:add-endpoint"`
- **WHEN** `change-dependencies-panel` builds the target link
- **THEN** it encodes the ref with `encodeURIComponent` pointing to `/projects/NPF/changes/npf-svc-core-manager%3Aadd-endpoint`
- **AND** renders zero edit/delete controls calling `PUT /api/v1/changes/{change_ref}/dependencies`
