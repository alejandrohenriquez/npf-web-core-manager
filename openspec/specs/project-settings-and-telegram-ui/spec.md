# project-settings-and-telegram-ui Specification

## Purpose

Exposes the protected `/projects/:projectKey/settings` view in `npf-web-core-manager` aligned with Google Stitch screen `node_3813525605763018188`, allowing project owners and system admins to manage project identity, GitHub PAT settings, OpenSpec policies, webhooks, and the per-project Telegram channel (masked write-only secrets, notification toggles, and live test delivery) while enforcing read-only access for non-owners (`[A1]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`).

## Requirements

### Requirement: Protected Project Settings Route, Navigation, and Section Layout
The Web Console SHALL expose a protected `/projects/:projectKey/settings` route (`RequireAuth`) linked from `cockpit-header`, rendering `settings-view` with anchor navigation (`#sec-general`, `#sec-github`, `#sec-openspec`, `#sec-webhooks`, `#sec-danger`) and loading/error-with-retry states. It MUST omit `#sec-backend` and links to unimplemented routes (`/notifications`, `/admin/users`).

#### Scenario: Navigate from cockpit header to project settings
- **GIVEN** an authenticated user is viewing `/projects/NPF`
- **WHEN** the user activates the `"Configuración"` control in `cockpit-header`
- **THEN** the console navigates to `/projects/NPF/settings`, calls `GET /api/v1/projects/NPF`, `GET /api/v1/projects/NPF/settings`, and `GET /api/v1/users/me`, and renders the `settings-view` layout without any `#sec-backend` link or broken links to `/notifications` or `/admin/users`

#### Scenario: Render loading state and actionable error retry state
- **GIVEN** an authenticated user opens `/projects/NPF/settings`
- **WHEN** `GET /api/v1/projects/NPF/settings` is pending or fails with a network/HTTP error
- **THEN** the view displays a loading indicator while pending, or an error banner with a `"Reintentar"` button that refetches the settings without exposing stack traces or secret values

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

### Requirement: Telegram Channel Card, Masked Secret Handling, and Toggles
Within `settings-webhooks-card`, the view SHALL render `settings-telegram-card` with a dynamic connection badge, `telegram_chat_id`, write-only `telegram_bot_token`, and the three notification toggles. For `github_pat`, `webhook_hmac_secret`, and `telegram_bot_token`, persisted values MUST appear solely as `*_masked`, `"Mostrar"` MUST apply only to newly typed text, unchanged secrets MUST be omitted from `PATCH`, and clearing MUST send `null`.

#### Scenario: Display persisted Telegram bot token solely as masked value
- **GIVEN** `GET /api/v1/projects/NPF/settings` returns `telegram_chat_id: "@npf_ops"`, `has_telegram_bot_token: true`, and `telegram_bot_token_masked: "7194••••mX2p"`
- **WHEN** `settings-telegram-card` renders
- **THEN** the card displays the `"Telegram conectado"` badge, shows `"7194••••mX2p"` as read-only masked text, keeps the replacement input empty (`type="password"`), and keeps the `"Mostrar"` toggle disabled until the user types new characters

#### Scenario: Omit unchanged secrets and allow clearing telegram_chat_id to null
- **GIVEN** `has_telegram_bot_token` is `true` and the user leaves the replacement token input empty without marking it for removal
- **WHEN** the user toggles `telegram_notify_pr_and_archive_summary` to `true` and clears `telegram_chat_id` before submitting `"Guardar cambios"`
- **THEN** the `PATCH /api/v1/projects/NPF/settings` payload includes `telegram_notify_pr_and_archive_summary: true` and `telegram_chat_id: null` (never `""`), and completely omits `telegram_bot_token`, `github_pat`, and `webhook_hmac_secret`

#### Scenario: Rotate Telegram bot token with visibility toggle scoped only to typed input
- **GIVEN** `has_telegram_bot_token` is `true` with `telegram_bot_token_masked: "7194••••mX2p"`
- **WHEN** the user types `"999999999:AAHnewSecretToken"` into the replacement input and activates `"Mostrar"`
- **THEN** only the newly typed replacement input switches to `type="text"` while the persisted masked preview remains masked, and submitting `"Guardar cambios"` sends `telegram_bot_token: "999999999:AAHnewSecretToken"`, clears the local input draft, and resets the toggle back to `"Mostrar"` (`type="password"`)

#### Scenario: Explicitly clear persisted secret
- **GIVEN** `has_telegram_bot_token` is `true`
- **WHEN** the user activates `"Limpiar token"` and submits `"Guardar cambios"`
- **THEN** the `PATCH /api/v1/projects/NPF/settings` payload sends `telegram_bot_token: null`, and upon success the card updates to show no stored token and badge `"Configuración incompleta"` (or `"Sin configurar"` if `telegram_chat_id` is also empty)

#### Scenario: Persist all three Telegram notification toggles
- **GIVEN** a project `OWNER` modifies `telegram_notify_human_approvals`, `telegram_notify_blocking_questions`, and `telegram_notify_pr_and_archive_summary`
- **WHEN** the user activates `"Guardar cambios"`
- **THEN** the client sends the three boolean values in `PATCH /api/v1/projects/NPF/settings` and reflects the updated values returned by the server

#### Scenario: Handle encryption key unavailable on PATCH secret save
- **GIVEN** a project `OWNER` submits a new `telegram_bot_token`, `github_pat`, or `webhook_hmac_secret`
- **WHEN** `PATCH /api/v1/projects/NPF/settings` returns HTTP `503` with `code: "SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED"`
- **THEN** the view renders an actionable error banner explaining that `NPF_SETTINGS_ENCRYPTION_KEY` is missing or invalid on the server, never echoes the entered secret value, and preserves non-secret state

### Requirement: Telegram Test Delivery Feedback and Error Mapping
The `settings-telegram-card` block SHALL include a `"Probar envío"` button wired to `POST /api/v1/projects/{project_ref}/settings/test-telegram` that tests the persisted Telegram configuration, warns when unsaved Telegram edits exist, disables itself while pending, and renders clear success or mapped error feedback (`TELEGRAM_NOT_CONFIGURED`, `TELEGRAM_DELIVERY_FAILED`, `SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED`, `FORBIDDEN`) inside `settings-telegram-feedback` without exposing tokens.

#### Scenario: Test Telegram delivery succeeds
- **GIVEN** a project `OWNER` clicks `"Probar envío"` with persisted Telegram credentials
- **WHEN** `POST /api/v1/projects/NPF/settings/test-telegram` is pending and then resolves HTTP `200` with `{ delivered: true, chat_id: "@npf_ops", sent_at: "2026-12-21T12:00:00Z" }`
- **THEN** the button shows a loading state and stays disabled while pending, and upon resolution `settings-telegram-feedback` renders a success banner showing `"@npf_ops"` and the formatted delivery timestamp

#### Scenario: Warn about unsaved Telegram edits when testing persisted configuration
- **GIVEN** a project `OWNER` has modified `telegram_chat_id` or entered a new `telegram_bot_token` without saving yet
- **WHEN** viewing `settings-telegram-card`
- **THEN** the card displays an inline hint clarifying that `"Probar envío"` validates the configuration currently saved on the server and prompts the user to save changes first

#### Scenario: Map 422, 502, 503, and 403 errors cleanly without leaking secrets
- **GIVEN** a project `OWNER` clicks `"Probar envío"`
- **WHEN** `POST /api/v1/projects/NPF/settings/test-telegram` fails with HTTP `422` (`TELEGRAM_NOT_CONFIGURED`), HTTP `502` (`TELEGRAM_DELIVERY_FAILED`), HTTP `503` (`SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED`), or HTTP `403` (`FORBIDDEN`)
- **THEN** `settings-telegram-feedback` displays a clear, localized error message matching the backend `code` (including safe non-secret `detail` when available on `502`, never any bot token or `/bot<token>/` URL)

### Requirement: Role-Based Read-Only Enforcement in UI
The settings view SHALL evaluate edit permissions from `GET /api/v1/users/me`, enabling edits, secret rotation/clearing, saving, archiving, and `"Probar envío"` exclusively for users with `is_system_admin === true` or project membership `role === "OWNER"` on `:projectKey`. It MUST fail closed while profile permissions are loading or fail to load, and render an explicit read-only banner for non-owners (`[S2]`).

#### Scenario: Non-owner role sees read-only settings and disabled actions
- **GIVEN** an authenticated user whose membership for `NPF` is `ARCHITECT`, `DEVELOPER`, or `VIEWER` (and `is_system_admin` is `false`)
- **WHEN** the user opens `/projects/NPF/settings`
- **THEN** `settings-readonly-banner` explains that only `OWNER` or system administrators can edit settings or send test Telegram messages, all inputs, toggles, secret rotation/clear buttons, `"Guardar cambios"`, `"Probar envío"`, and `"Archivar proyecto NPF"` are disabled, and masked secret displays remain read-only

#### Scenario: System administrator or project OWNER can edit and test Telegram
- **GIVEN** an authenticated user has `is_system_admin === true` or an `OWNER` membership for `NPF`
- **WHEN** the user opens `/projects/NPF/settings`
- **THEN** `settings-readonly-banner` is not displayed and edit, save, archive, and `"Probar envío"` controls are enabled

#### Scenario: Fail closed when user profile permissions are loading or unavailable
- **GIVEN** `GET /api/v1/users/me` is still loading or returns an error while `/projects/NPF/settings` is open
- **WHEN** the settings view renders
- **THEN** all mutating controls and `"Probar envío"` remain disabled until permissions are verified

### Requirement: Google Stitch Alignment and Named Containers Contract
The view SHALL match Stitch screen `node_3813525605763018188` (`projects/17060361252442863318`), expose its canonical kebab-case `data-container` attributes, declare contract-driven divergences (including `#proj-stitch` in `settings-general-card` without editing remote `DESIGN_V2` HTML), and update `npf-doc-technical-design/docs/05-frontend-web.md` (`[A4]`).

#### Scenario: All settings containers match documentation and Stitch
- **GIVEN** `ProjectSettingsView` is rendered on `/projects/NPF/settings`
- **WHEN** inspecting the DOM, `design.md`, and `npf-doc-technical-design/docs/05-frontend-web.md`
- **THEN** every primary layout and domain container (`settings-view`, `settings-header`, `settings-nav`, `settings-readonly-banner`, `settings-general-card`, `settings-github-card`, `settings-openspec-card`, `settings-webhooks-card`, `settings-telegram-card`, `settings-telegram-feedback`, `settings-danger-card`) is present in kebab-case with no `#sec-backend` section, and the `#proj-stitch` addition in `settings-general-card` is explicitly documented per `[A4](d)`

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

### Requirement: Tarjeta settings-stitch-repositories-card para aplicaciones web
Dentro de `/projects/:projectKey/settings`, la vista SHALL renderizar la sección `#sec-stitch` con `data-container="settings-stitch-repositories-card"` (alineado a Stitch `node_8547544683912100036` y `node_3813525605763018188`) listando repositorios `WEB` (y cualquier repo con `stitch_project_id`), con edición inline, vista previa, `Abrir`, `Copiar`, `Guardar`/`Vincular` y `Desvincular`, preservando `projects.stitch_project_url` legado en `settings-general-card` (`[A4]`, `[S1]`, `[S2]`, `[S3]`).

#### Scenario: Listado y gestión independiente de múltiples aplicaciones web
- **GIVEN** un `OWNER` abre `/projects/NPF/settings` en un proyecto `ACTIVE` con `npf-web-admin` (vinculado), `npf-web-portal` (`WEB`, sin vincular) y `npf-svc-core-manager` (`SERVICE`, sin vincular)
- **WHEN** se carga `GET /api/v1/projects/NPF/repositories`
- **THEN** `settings-stitch-repositories-card` lista `npf-web-admin` y `npf-web-portal` (omitiendo `npf-svc-core-manager`) mostrando `"1 de 2 apps WEB vinculadas"`
- **AND** permite guardar `stitch_project_id` en `npf-web-portal` vía `PATCH /api/v1/projects/NPF/repositories/npf-web-portal`, abrir el enlace seguro (`rel="noopener noreferrer"`) sin colisionar con `"Abrir en Stitch"` del campo legado `#proj-stitch`, copiar el ID y desvincular enviando `{ stitch_project_id: null }`

#### Scenario: Preservación de projects.stitch_project_url legado y estados UI
- **GIVEN** el proyecto posee `stitch_project_url` legado en `settings-general-card`
- **WHEN** se renderiza `settings-stitch-repositories-card`
- **THEN** el campo `#proj-stitch` en `settings-general-card` permanece intacto y el pie de `settings-stitch-repositories-card` documenta que es solo compatibilidad legado (`[S3]`)
- **AND** si la consulta de repositorios carga, falla o devuelve 0 repositorios web/UI, se muestran los estados `loading`, `error` con `Reintentar` o `empty` con enlace a `/projects/NPF/repositories`

#### Scenario: Bloqueo fail-closed para roles no-OWNER y proyectos ARCHIVED
- **GIVEN** el usuario tiene rol distinto de `OWNER` (sin `is_system_admin`), o `GET /api/v1/users/me` está cargando/en error, o el proyecto tiene `status === 'ARCHIVED'`
- **WHEN** visualiza `settings-stitch-repositories-card`
- **THEN** los campos de entrada y los botones `Guardar`/`Vincular`/`Desvincular` están deshabilitados y no se emiten peticiones `PATCH`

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
