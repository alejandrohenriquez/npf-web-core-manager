## ADDED Requirements

### Requirement: Dependency Closure Mode Policy Selector in Project Settings
Within `settings-openspec-card` (`#sec-openspec`), `ProjectSettingsView` SHALL render `#dependency-closure-mode` (`DONE_ONLY`, `INCLUDE_IN_REVIEW`, default `DONE_ONLY`) for Story dependencies (`DONE`/`CANCELLED` vs `IN_REVIEW`, not `change_dependencies`), with Spanish helper text, non-null `PATCH`, fail-closed `OWNER`/admin RBAC, and `ARCHIVED` disablement (`[D1]`, `[D2]`, `[S2]`, `[A4]`).

#### Scenario: Load persisted dependency_closure_mode and omit when unchanged
- **GIVEN** `GET /api/v1/projects/NPF/settings` returns `dependency_closure_mode: "INCLUDE_IN_REVIEW"`
- **WHEN** an `OWNER` opens `/projects/NPF/settings`, edits only `default_branch`, and clicks `"Guardar cambios"`
- **THEN** `#dependency-closure-mode` renders with value `"INCLUDE_IN_REVIEW"` and its Spanish helper text
- **AND** `PATCH /api/v1/projects/NPF/settings` omits `dependency_closure_mode` from the request body

#### Scenario: Update dependency_closure_mode without sending null
- **GIVEN** an `OWNER` or `is_system_admin` views `settings-openspec-card` on an `ACTIVE` project with `dependency_closure_mode: "DONE_ONLY"`
- **WHEN** the user selects `"INCLUDE_IN_REVIEW"` in `#dependency-closure-mode` and clicks `"Guardar cambios"`
- **THEN** the client sends `PATCH /api/v1/projects/NPF/settings` with `{ dependency_closure_mode: "INCLUDE_IN_REVIEW" }` (never `null`)
- **AND** after saving, `#dependency-closure-mode` reflects the server response

#### Scenario: Fallback safely when legacy payload omits dependency_closure_mode
- **GIVEN** a transitional backend response omits `dependency_closure_mode`
- **WHEN** `ProjectSettingsView` initializes form state
- **THEN** `#dependency-closure-mode` defaults safely to `"DONE_ONLY"` without runtime errors

#### Scenario: Disable dependency_closure_mode for non-owners, profile errors, and ARCHIVED projects
- **GIVEN** the user holds `ARCHITECT`, `DEVELOPER`, or `VIEWER` (without `is_system_admin`), or `GET /api/v1/users/me` is loading or fails, or `project.status === "ARCHIVED"`
- **WHEN** `/projects/NPF/settings` renders
- **THEN** `#dependency-closure-mode` is disabled and no `PATCH` request is sent for that field

### Requirement: Dependency Closure Mode Stitch Divergence Traceability
The `#dependency-closure-mode` addition inside `settings-openspec-card` SHALL be documented as a contract-driven `[A4](d)` divergence against read-only Stitch screen `node_3813525605763018188` without remote HTML edits, updating `npf-doc-technical-design/docs/05-frontend-web.md` §3.8 and §5.1 row 16 (`[A4]`).

#### Scenario: Document divergence without mutating remote Stitch screen
- **GIVEN** `NPF-43.2` adds `#dependency-closure-mode` to `ProjectSettingsView.tsx`
- **WHEN** verifying `design.md` and `npf-doc-technical-design/docs/05-frontend-web.md`
- **THEN** row 16 (`node_3813525605763018188`) records `#dependency-closure-mode` under `settings-openspec-card` as a `[A4](d)` divergence without remote Stitch edits
