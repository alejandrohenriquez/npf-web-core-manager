## ADDED Requirements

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
