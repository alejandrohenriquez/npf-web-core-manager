## ADDED Requirements

### Requirement: Per-Repository OpenSpec Version and Status Indicators
`RepositoriesMapView` (`repo-matrix`, Stitch `node_13893959505202819783`) and `RepositoryDetailView` (`repository-detail-header`, Stitch `node_10604907603849960075`) SHALL display `openspec_version` and `openspec_version_status` (`UP_TO_DATE`, `OUTDATED`, `UNKNOWN`) inside `data-container="openspec-version-status-badge"` without extra HTTP calls (`[D1]`, `[A3]`, `[A4]`).

#### Scenario: Repositories map shows dedicated OpenSpec column with distinct statuses
- **GIVEN** `GET /api/v1/projects/NPF/repositories` returns repos with `UP_TO_DATE` (`"2.4.2"`), `OUTDATED` (`"2.3.0"`), and `UNKNOWN` (`null`)
- **WHEN** `/projects/NPF/repositories` renders `repo-matrix`
- **THEN** the `OpenSpec` column displays `v2.4.2` with emerald `"Al día"`, `v2.3.0` with amber `"Desactualizado"`, and `—` with neutral slate `"Sin verificar"` inside `openspec-version-status-badge`
- **AND** no additional requests to `/projects/summary` are triggered

#### Scenario: Repository detail header displays OpenSpec version status badge
- **GIVEN** `GET /api/v1/projects/NPF/repositories/npf-web-core-manager` returns `openspec_version: "2.4.2"` and `openspec_version_status: "UP_TO_DATE"` (or `UNKNOWN` when omitted)
- **WHEN** `/projects/NPF/repositories/npf-web-core-manager` renders `repository-detail-header`
- **THEN** it renders `openspec-version-status-badge` with the formatted version and exact status label (`"Al día"`, `"Desactualizado"`, or `"Sin verificar"`)

#### Scenario: Missing openspec_version_status defaults fail-safe to UNKNOWN
- **GIVEN** a legacy repository payload includes `openspec_version: "2.4.2"` but omits `openspec_version_status`
- **WHEN** `RepositoriesMapView` or `RepositoryDetailView` renders
- **THEN** `resolveRepositoryOpenSpecStatus` returns `"UNKNOWN"` (`"Sin verificar"`) without assuming `"UP_TO_DATE"`
