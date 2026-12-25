## MODIFIED Requirements

### Requirement: Navigation from Catalog Rows to Dedicated Change Inspection
Each row in `changes-catalog-table` SHALL render key (or `"Sin asignar"`), repository name, change slug, origin badge, phase badge, OpenSpec review summary badge (`artifacts_review_summary`), task progress (`tasks_completed/tasks_total`), relative sync timestamp (`last_pulse_at` or `synced_at`), and direct inspection navigation to `/projects/:projectKey/changes/:ref` (encoded with `encodeURIComponent(change.key || change.id)`) without any quick-preview `Sheet` drawer.

#### Scenario: Navigating to an orphan or linked change detail page
- **GIVEN** a row represents either linked change `NPF-49.1` or orphan change `npf-web-core-manager:add-foo` (with `key` containing `:` or falling back to UUID `id`)
- **WHEN** the user clicks `Inspeccionar`
- **THEN** the app navigates directly to `/projects/NPF/changes/NPF-49.1` (or `/projects/NPF/changes/npf-web-core-manager%3Aadd-foo`) without corrupting path segments
- **AND** no quick-preview button (`Vista rápida`) or right-side `Sheet` overlay (`change-inspect-sheet`) is rendered in `ChangesCatalogView` or `UngroupedChangesTable`
