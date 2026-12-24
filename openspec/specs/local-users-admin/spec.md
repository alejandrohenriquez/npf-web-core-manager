# local-users-admin Specification

## Purpose

TBD - created by archiving change npf-web-core-manager-npf-20-2. Update Purpose after archive.

## Requirements

### Requirement: System Admin Route Guard and Navigation Entry Points
The Web Console SHALL expose the `/admin/users` route protected by `RequireAuth` and strictly gated for `is_system_admin=true` (fail-closed per `[S2]`), showing navigation links to `/admin/users` in `Header` (`app-admin-users-link`) and `ProfileView` (`profile-admin-users-link`) exclusively for system administrators.

#### Scenario: Non-admin user accessing /admin/users directly is blocked fail-closed
- **WHEN** an authenticated user with `is_system_admin=false` navigates directly to `/admin/users`
- **THEN** the view renders the `users-admin-forbidden` access-restricted panel explaining that system administrator privileges are required, provides a link back to `/`, and does NOT invoke `GET /api/v1/users` or any administrative mutation

#### Scenario: System admin sees navigation links and accesses /admin/users
- **WHEN** an authenticated user with `is_system_admin=true` views the application header or `/profile`
- **THEN** `Header` renders `app-admin-users-link` pointing to `/admin/users`, `ProfileView` renders `profile-admin-users-link` pointing to `/admin/users`, and activating either navigates to `users-admin-view`

#### Scenario: Non-admin user does not see admin navigation links
- **WHEN** an authenticated user with `is_system_admin=false` views the application header or `/profile`
- **THEN** neither `app-admin-users-link` nor `profile-admin-users-link` is rendered

### Requirement: Paginated Local Users Listing, Filtering, and Operational States
The `/admin/users` view SHALL consume `GET /api/v1/users` (`PaginatedResponse[UserResponse]` per `[A3]`) with `limit`, `offset`, search query `q`, and `is_active` status filtering, displaying real account fields (`username`, `email`, `full_name`, `primary_role`, `is_system_admin`, `is_active`, `must_change_password`, and read-only `project_memberships`) with explicit loading, empty, and error states.

#### Scenario: Display paginated users with real contract badges
- **WHEN** a system administrator opens `/admin/users` and `GET /api/v1/users` returns `PaginatedResponse[UserResponse]`
- **THEN** the view displays KPI cards (`Cuentas locales` using `total`, `Cuentas activas` or `Cambio pendiente`, and `Autenticación: Local · CORE MANAGER`), renders each user row with `is_active` status (`Activa` / `Inactiva`), displays an amber `"Cambio pendiente"` badge when `must_change_password=true`, shows an `"Admin"` badge when `is_system_admin=true`, and renders read-only `project_memberships` badges without membership CRUD controls

#### Scenario: Filter users by search query and active status
- **WHEN** the administrator types in the search box (`q`) or changes the status filter (`Todos` / `Activos` / `Inactivos`)
- **THEN** the console resets `offset` to `0` and queries `GET /api/v1/users` with the updated parameters, rendering pagination controls when `total > limit`

#### Scenario: Render loading, empty, and retryable error states
- **WHEN** `GET /api/v1/users` is loading, returns an empty `items` array, or fails with an HTTP/network error
- **THEN** the table card displays a clear loading indicator, an empty-state message explaining no matching local accounts were found, or an inline error banner with a `"Reintentar"` action without exposing sensitive details (`[S1]`)

### Requirement: Local User Creation Form with Password Policy and Force-Change Flag
The `/admin/users` view SHALL provide a collapsible creation panel (`users-create-panel`, `users-create-form`) posting to `POST /api/v1/users` with `username`, `email`, `full_name`, `primary_role`, `timezone`, `password` (`>= 12` characters with confirmation and `Mostrar`/`Ocultar` toggle), `is_system_admin`, and `must_change_password` (checked by default as `true` and sent explicitly in the request body since the backend default is `false`).

#### Scenario: Create local user with temporary password and must_change_password enabled
- **WHEN** an administrator submits valid `username`, `email`, `full_name`, `primary_role`, matching `password` (`>= 12` chars), and `must_change_password=true`
- **THEN** the client sends `POST /api/v1/users`, clears password inputs from component state immediately on success (`[S1]`), closes the panel, displays inline confirmation feedback, and refetches `GET /api/v1/users`

#### Scenario: Enforce minimum password length and handle duplicate username or email
- **WHEN** the entered password is shorter than 12 characters, confirmation mismatches, or `POST /api/v1/users` returns HTTP `409` (`USER_ALREADY_EXISTS`) or HTTP `422` (`VALIDATION_ERROR`)
- **THEN** client validation disables submission for invalid passwords, and server errors display an inline Spanish message inside `users-create-panel` retaining non-password inputs for correction

### Requirement: Local User Editing, Activation/Deactivation, and Admin Guardrails
The `/admin/users` view SHALL allow system administrators to edit `full_name`, `email`, `primary_role`, `timezone`, and `is_system_admin` via `PATCH /api/v1/users/{user_id}` (`users-edit-dialog`) and toggle `is_active` with explicit confirmation before deactivation (`users-status-confirm-dialog`), handling server-side safety invariants (`409 CANNOT_DEACTIVATE_SELF`, `409 LAST_SYSTEM_ADMIN_REQUIRED`).

#### Scenario: Deactivate another user account revoking active sessions
- **WHEN** an administrator activates `"Desactivar"` on another user row and confirms inside `users-status-confirm-dialog`
- **THEN** the console sends `PATCH /api/v1/users/{user_id}` with `{ is_active: false }`, informs the administrator that the account is now inactive and its active sessions were revoked, and refreshes the users list

#### Scenario: Prevent self-deactivation and handle last system admin conflict
- **WHEN** an administrator views their own row OR attempts to deactivate or demote the last active system administrator
- **THEN** the `"Desactivar"` button is disabled for the authenticated administrator's own account, and if `PATCH /api/v1/users/{user_id}` returns `409 CANNOT_DEACTIVATE_SELF` or `409 LAST_SYSTEM_ADMIN_REQUIRED`, the dialog/banner renders a clear Spanish error explaining the invariant and keeps the user state unchanged

#### Scenario: Reactivate an inactive user account
- **WHEN** an administrator activates `"Activar"` on a user row with `is_active=false`
- **THEN** the client sends `PATCH /api/v1/users/{user_id}` with `{ is_active: true }`, displays confirmation feedback, and refetches `GET /api/v1/users`

### Requirement: Local Password Reset Dialog by System Administrator
The `/admin/users` view SHALL provide a dedicated modal dialog (`users-reset-password-dialog`) invoking `POST /api/v1/users/{user_id}/reset-password` with `new_password` (`>= 12` chars), confirmation input, `Mostrar`/`Ocultar` toggle, optional client-side CSPRNG temporary password generator with copy action, and a `must_change_password` checkbox (default `true`).

#### Scenario: Reset user password requiring change on next login
- **WHEN** an administrator opens `"Clave"` for a target user, provides a valid `new_password` (`>= 12` chars) matching confirmation with `must_change_password=true` (checked by default), and submits `"Restablecer contraseña"`
- **THEN** the console sends `POST /api/v1/users/{user_id}/reset-password`, receives `AdminResetPasswordResponse` (including `revoked_sessions_count` and mandatory `must_change_password: boolean`), clears the password fields from memory immediately on success (`[S1]`), closes the dialog, shows inline feedback reflecting `revoked_sessions_count` and the returned `must_change_password` state, and refetches `GET /api/v1/users` so the user row displays the `"Cambio pendiente"` badge when `true`

#### Scenario: Validate temporary password policy and handle API errors
- **WHEN** `new_password` has fewer than 12 characters, confirmation mismatches, or the server responds `404`/`422`
- **THEN** submission remains disabled until valid client-side, and server errors render inside `users-reset-password-dialog` without closing the modal or persisting the entered password (`[S1]`)

#### Scenario: Generate temporary password locally without persistence or logging
- **WHEN** the administrator activates `"Generar contraseña segura"` inside `users-reset-password-dialog` (or `users-create-form`)
- **THEN** the client generates a random password (`>= 16` chars) using `crypto.getRandomValues`, populates both password and confirmation inputs, and allows copying via clipboard without logging it to console or persisting it in browser storage (`[S1]`)
