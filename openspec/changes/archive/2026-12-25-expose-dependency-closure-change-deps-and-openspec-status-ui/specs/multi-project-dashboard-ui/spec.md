## ADDED Requirements

### Requirement: Distinct OpenSpec Version Status Badges on Dashboard KPIs and Project Cards
`ProjectDashboardView` (`dashboard-kpi-openspec`) and `ProjectDashboardCard` (`project-card`) SHALL display `openspec_version_status` (`UP_TO_DATE`, `OUTDATED`, `PARTIAL`, `UNKNOWN`) inside `data-container="openspec-version-status-badge"` with distinct visual treatments and backend breakdown counts, never collapsing `PARTIAL` or `UNKNOWN` into `"Al día"` (`[D1]`, `[A4]`).

#### Scenario: Summary KPI renders PARTIAL and UNKNOWN counts instead of false "Al día"
- **GIVEN** `GET /api/v1/projects/summary` returns `outdated_projects_count: 0`, `partial_projects_count: 1`, `unknown_projects_count: 2`, `up_to_date_projects_count: 1`, `openspec_version_status: "PARTIAL"`, and `target_openspec_version: "2.4.2"`
- **WHEN** `/` renders `dashboard-kpi-openspec`
- **THEN** `openspec-version-status-badge` displays `"Parcial"` (distinct from emerald `"Al día"` and amber `"Desactualizado"`)
- **AND** renders non-zero chips for `"1 parcial"` and `"2 sin verif."` without displaying `"Al día"`

#### Scenario: Project card differentiates UP_TO_DATE, OUTDATED, PARTIAL, and UNKNOWN
- **GIVEN** four projects return `openspec_version_status` values `"UP_TO_DATE"`, `"OUTDATED"`, `"PARTIAL"` (with `openspec_unknown_repositories_count: 1`), and `"UNKNOWN"` (with `openspec_version: null`)
- **WHEN** `dashboard-projects-grid` renders the four `project-card` items
- **THEN** `UP_TO_DATE` shows emerald `"Al día"`, `OUTDATED` shows amber `"Desactualizado"`, `PARTIAL` shows sky `"Parcial"` (noting unknown repos count), and `UNKNOWN` shows neutral slate `"Sin verificar"`
- **AND** hovering/inspecting `title` exposes the repository breakdown (`al día`, `desact.`, `sin verif.`) and target version when available

#### Scenario: Safe legacy fallback when openspec_version_status is omitted
- **GIVEN** a transitional project payload omits `openspec_version_status`
- **WHEN** `ProjectDashboardCard` resolves status
- **THEN** `is_openspec_outdated: true` resolves to `OUTDATED`, a present `openspec_version` with `is_openspec_outdated: false` resolves to `UP_TO_DATE`, and a missing `openspec_version` resolves to `UNKNOWN`
- **AND** `GET /api/v1/projects` continues sending only supported query parameters (`q`, `openspec_outdated`, `status`, `limit`, `offset`)
