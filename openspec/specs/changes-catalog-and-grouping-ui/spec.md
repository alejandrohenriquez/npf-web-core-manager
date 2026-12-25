# changes-catalog-and-grouping-ui Specification

## Purpose

TBD - created by archiving change npf-web-core-manager-npf-32-1. Update Purpose after archive.

## Requirements

### Requirement: Paginated Changes Catalog via `PaginatedResponse`
The web console SHALL render the Changes Catalog at `/projects/:projectKey/changes` (`data-container="changes-view"`) consuming `GET /api/v1/projects/{project_ref}/changes` as `PaginatedResponse<Change>` (`items`, `total`, `limit`, `offset`) using `encodeURIComponent(projectRef)` (`[A1]`, `[A3]`). It SHALL display real pagination controls (`Anterior`, `Siguiente`, page range `X–Y de total`) and SHALL reset `offset` to `0` whenever any filter changes.

#### Scenario: Viewing paginated catalog results
- **GIVEN** an authenticated user with at least `VIEWER` role in project `NPF` containing `65` changes
- **WHEN** the user navigates to `/projects/NPF/changes`
- **THEN** `changesService.getChanges` requests `GET /api/v1/projects/NPF/changes?limit=20&offset=0`
- **AND** `changes-catalog-table` renders the first `20` items with total count `65` and enables `Siguiente` while keeping `Anterior` disabled
- **AND** clicking `Siguiente` requests `offset=20` and displays items `21–40` de `65`

#### Scenario: Handling server-side filtering and debounced search
- **GIVEN** the user is on page 2 (`offset=20`) of `/projects/NPF/changes`
- **WHEN** the user selects `repository_name=npf-web-core-manager`, `phase=READY`, `origin=NATIVE`, toggles `Solo sin agrupar`, or types `"auth"` in the search input inside `changes-filter-toolbar`
- **THEN** after a `250 ms` debounce for text search, the view resets `offset` to `0` and sends the corresponding query parameters (`repository_name`, `phase`, `origin`, `ungrouped=true`, `q=auth`) to `GET /api/v1/projects/NPF/changes`
- **AND** clicking `Limpiar filtros` clears all active filters and reloads `offset=0`

#### Scenario: Displaying real catalog KPIs without fabricated sync action
- **GIVEN** the Changes Catalog view is mounted for project `NPF`
- **WHEN** summary queries resolve (`limit=1` totals for global, `phase=APPLYING`, `phase=READY`, `ungrouped=true`, plus repository sync coverage from `repositories/summary` or `repositories`)
- **THEN** the KPI row renders the real server counts (`Changes Totales`, `En Ejecución (APPLYING)`, `Listos (READY)`, `Sin Agrupar`, `Cobertura OpenSpec`) without hard-coded example values (`[D1]`)
- **AND** the UI exposes a `Refrescar` action that refetches queries instead of calling the watcher-only `POST /api/v1/projects/{ref}/sync-openspec` endpoint

### Requirement: Catalog Visual States and Error Sanitization
The Changes Catalog SHALL expose explicit `loading`, `empty` (differentiating project-empty from filter-empty), and `error` states using sanitized `ErrorResponse` messages without exposing stack traces, tokens, or hard-coded backend IP addresses (`[S1]`, `[A4]`).

#### Scenario: Network or HTTP error while loading changes
- **GIVEN** `GET /api/v1/projects/NPF/changes` rejects with a network error, `403 FORBIDDEN`, or `500`
- **WHEN** `/projects/NPF/changes` renders
- **THEN** `changes-error-state` displays a sanitized Spanish message and a `Reintentar` button without hard-coded IP literals such as `192.168.31.30:8010`
- **AND** clicking `Reintentar` triggers a fresh query

#### Scenario: Empty result with active filters
- **GIVEN** the project has changes, or active filters return `items: []` with `total: 0`
- **WHEN** the table finishes loading
- **THEN** `changes-empty-state` explains that no changes match the active filters and provides `Limpiar filtros`

### Requirement: Atomic Orphan Grouping and Existing Story Attachment with RBAC
The Changes Catalog SHALL restrict multi-selection grouping (`Agrupar en Historia`, `group-into-story-dialog`) to writable projects (`status !== 'ARCHIVED'`) and users with `DEVELOPER` or higher role (`OWNER`, `ARCHITECT`, `DEVELOPER`) or `is_system_admin`, evaluated *fail-closed* from `useUserProfileQuery()` (`[S2]`, `[D2]`). Creating a new story from orphan changes MUST call `POST /api/v1/projects/{project_ref}/changes/group-into-story` atomically in a single HTTP request.

#### Scenario: Grouping orphan changes into a new story atomically
- **GIVEN** an authenticated `DEVELOPER` in active project `NPF` selects two ungrouped changes (`story_id == null`)
- **WHEN** the user clicks `Agrupar 2 en Historia`, selects `Crear Nueva Historia`, fills the required `title` (and optional `description`, `priority`, `epic_ref`, `external_refs`), and submits `group-into-story-dialog`
- **THEN** the web app calls `POST /api/v1/projects/NPF/changes/group-into-story` once with `{ change_ids, title, ... }` (never chaining `createStory` + `attachChangesToStory`)
- **AND** invalidates `['changes', 'NPF']`, `['stories', 'NPF']`, `['project', 'NPF']`, and `['project_dashboard', 'NPF']`, clears row selection, and closes the dialog

#### Scenario: Attaching selected changes to an existing story
- **GIVEN** an authenticated `DEVELOPER` selects one or more changes
- **WHEN** the user switches `group-into-story-dialog` to `Vincular a Historia Existente`, chooses story `NPF-32`, and submits
- **THEN** the web app calls `POST /api/v1/stories/NPF-32/changes/attach` with `{ change_ids }` and refreshes catalog and story queries

#### Scenario: Handling `409 CHANGE_ALREADY_GROUPED` and read-only RBAC
- **GIVEN** a `VIEWER`, a user whose profile failed to load, or a project with `status === 'ARCHIVED'`
- **WHEN** `/projects/NPF/changes` renders
- **THEN** `changes-readonly-banner` is shown and row selection / `Agrupar en Historia` controls are disabled or hidden
- **AND** if a `DEVELOPER` attempts to group an already-grouped change into a new story and the backend returns `409 CHANGE_ALREADY_GROUPED`, `group-into-story-dialog` stays open and renders a sanitized inline error message without losing form values

### Requirement: Navigation from Catalog Rows to Dedicated Change Inspection
Each row in `changes-catalog-table` SHALL render key (or `"Sin asignar"`), repository name, change slug, origin badge, phase badge, OpenSpec review summary badge (`artifacts_review_summary`), task progress (`tasks_completed/tasks_total`), relative sync timestamp (`last_pulse_at` or `synced_at`), and direct inspection navigation to `/projects/:projectKey/changes/:ref` (encoded with `encodeURIComponent(change.key || change.id)`) without any quick-preview `Sheet` drawer.

#### Scenario: Navigating to an orphan or linked change detail page
- **GIVEN** a row represents either linked change `NPF-49.1` or orphan change `npf-web-core-manager:add-foo` (with `key` containing `:` or falling back to UUID `id`)
- **WHEN** the user clicks `Inspeccionar`
- **THEN** the app navigates directly to `/projects/NPF/changes/NPF-49.1` (or `/projects/NPF/changes/npf-web-core-manager%3Aadd-foo`) without corrupting path segments
- **AND** no quick-preview button (`Vista rápida`) or right-side `Sheet` overlay (`change-inspect-sheet`) is rendered in `ChangesCatalogView` or `UngroupedChangesTable`
