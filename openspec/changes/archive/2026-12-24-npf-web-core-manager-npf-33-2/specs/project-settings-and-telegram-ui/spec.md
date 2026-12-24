## MODIFIED Requirements

### Requirement: Base Project Settings and Danger Zone Persistence
The settings view SHALL persist project identity (`name`, `workspace_path`, optional `stitch_project_url`, read-only `key`), GitHub PAT settings (`"Personal Access Token (GitHub PAT)"`), OpenSpec policies, webhooks, and confirmed archiving. Clearing nullable fields MUST send `null`, and unchanged `stitch_project_url` MUST be omitted from `PATCH`.

#### Scenario: Save modified base settings and OpenSpec policies
- **GIVEN** a project `OWNER` edits `name`, `default_branch`, `min_openspec_coverage_pct` (e.g., `85`), toggles `block_merge_on_open_questions`, and updates `constitution_template`
- **WHEN** the user activates `"Guardar cambios"`
- **THEN** the client sends `PATCH /api/v1/projects/{project_ref}` for modified identity fields (omitting unchanged `stitch_project_url`) and `PATCH /api/v1/projects/{project_ref}/settings` for modified settings fields, refreshes the query cache, and displays inline save confirmation feedback

#### Scenario: Persist, validate, render safe external link, and clear stitch_project_url
- **GIVEN** a project `OWNER` views `settings-general-card` for a project with `stitch_project_url: "https://stitch.withgoogle.com/projects/17060361252442863318"`
- **WHEN** the user verifies the field is prefilled with the URL and shows a safe external link (`target="_blank"`, `rel="noopener noreferrer"`), tries an invalid URL (non-`http`/`https`, whitespace, >500 chars, or embedded credentials), then clears the input and saves
- **THEN** the invalid value shows an inline validation error without issuing `PATCH`, and saving the empty field sends `PATCH /api/v1/projects/{project_ref}` with `{ stitch_project_url: null }`, hides the external link, and preserves other unchanged project fields

#### Scenario: Reject invalid coverage percentage or webhook URL before or after server validation
- **GIVEN** a project `OWNER` enters `min_openspec_coverage_pct` outside `[0, 100]` or a `webhook_target_url` without `http://`/`https://`
- **WHEN** the user attempts to save changes
- **THEN** the view displays a clear inline validation error without exposing sensitive fields and keeps the user's edits for correction

#### Scenario: Display GitHub PAT label without GitHub App wording
- **GIVEN** an authenticated user views the **GitHub y Repositorios** section (`settings-github-card`)
- **WHEN** the section renders
- **THEN** the personal access token input is labeled `"Personal Access Token (GitHub PAT)"` and no `"GitHub App"` label appears anywhere in the view

#### Scenario: Archive project with explicit confirmation dialog
- **GIVEN** a project `OWNER` views an `ACTIVE` project in **Zona de Peligro** (`settings-danger-card`)
- **WHEN** the user activates `"Archivar proyecto <KEY>"` and confirms inside the confirmation dialog
- **THEN** the client sends `PATCH /api/v1/projects/{project_ref}` with `{ status: "ARCHIVED" }`, updates the project status badge, and closes the dialog; cancelling the dialog issues no HTTP request

### Requirement: Google Stitch Alignment and Named Containers Contract
The view SHALL match Stitch screen `node_3813525605763018188` (`projects/17060361252442863318`), expose its canonical kebab-case `data-container` attributes, declare contract-driven divergences (including `#proj-stitch` in `settings-general-card` without editing remote `DESIGN_V2` HTML), and update `npf-doc-technical-design/docs/05-frontend-web.md` (`[A4]`).

#### Scenario: All settings containers match documentation and Stitch
- **GIVEN** `ProjectSettingsView` is rendered on `/projects/NPF/settings`
- **WHEN** inspecting the DOM, `design.md`, and `npf-doc-technical-design/docs/05-frontend-web.md`
- **THEN** every primary layout and domain container (`settings-view`, `settings-header`, `settings-nav`, `settings-readonly-banner`, `settings-general-card`, `settings-github-card`, `settings-openspec-card`, `settings-webhooks-card`, `settings-telegram-card`, `settings-telegram-feedback`, `settings-danger-card`) is present in kebab-case with no `#sec-backend` section, and the `#proj-stitch` addition in `settings-general-card` is explicitly documented per `[A4](d)`
