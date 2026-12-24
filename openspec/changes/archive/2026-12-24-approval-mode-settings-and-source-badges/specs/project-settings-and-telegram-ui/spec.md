# Spec Delta: `project-settings-and-telegram-ui` (`NPF-36.2`)

## ADDED Requirements

### Requirement: Approval Mode Policy Selector in Project Settings
Within `settings-openspec-card`, the view SHALL render `#approval-mode` (`HUMAN`, `REVIEWER_AGENT`, `AUTO_POLICY`, default `REVIEWER_AGENT`) with Spanish helper text, persisting changes via `PATCH /api/v1/projects/{project_ref}/settings` without sending `null`, honoring `OWNER`/admin fail-closed RBAC (`[D2]`, `[S2]`, `[A4]`).

#### Scenario: Load persisted approval_mode and omit when unchanged
- **GIVEN** `GET /api/v1/projects/NPF/settings` returns `approval_mode: "HUMAN"`
- **WHEN** an `OWNER` opens `/projects/NPF/settings`, edits only `default_branch`, and clicks `"Guardar cambios"`
- **THEN** `#approval-mode` renders with value `"HUMAN"` and helper text for `"HUMAN"`
- **AND** `PATCH /api/v1/projects/NPF/settings` omits `approval_mode` from the payload

#### Scenario: Update approval_mode to AUTO_POLICY or REVIEWER_AGENT
- **GIVEN** an `OWNER` or `is_system_admin` views `settings-openspec-card` with `approval_mode: "REVIEWER_AGENT"`
- **WHEN** the user selects `"AUTO_POLICY"` in `#approval-mode` and clicks `"Guardar cambios"`
- **THEN** the client sends `PATCH /api/v1/projects/NPF/settings` with `{ approval_mode: "AUTO_POLICY" }` (never `null`)
- **AND** after success `#approval-mode` reflects the server response

#### Scenario: Fallback safely when legacy response omits approval_mode
- **GIVEN** a mock or transitional payload omits `approval_mode`
- **WHEN** `ProjectSettingsView` initializes form state
- **THEN** `#approval-mode` defaults to `"REVIEWER_AGENT"` without runtime errors

#### Scenario: Disable approval_mode selector for non-owners or profile error
- **GIVEN** the user holds `ARCHITECT`, `DEVELOPER`, or `VIEWER`, or `GET /api/v1/users/me` fails or is loading
- **WHEN** `/projects/NPF/settings` renders
- **THEN** `#approval-mode` is disabled and `settings-readonly-banner` is shown

### Requirement: Approval Mode Stitch Divergence and Technical Design Sync
The `#approval-mode` addition in `settings-openspec-card` SHALL document its `[A4](d)` divergence against read-only Stitch screen `node_3813525605763018188` without calling remote edit tools, and update `npf-doc-technical-design/docs/05-frontend-web.md` (`[A4]`).

#### Scenario: Traceability documented without remote Stitch edits
- **GIVEN** `NPF-36.2` is planned and implemented in `npf-web-core-manager`
- **WHEN** reviewing `design.md` and `npf-doc-technical-design/docs/05-frontend-web.md`
- **THEN** row 16 (`node_3813525605763018188`) explicitly documents `#approval-mode` inside `settings-openspec-card` as a contract-driven `[A4](d)` divergence without modifying remote Stitch HTML
