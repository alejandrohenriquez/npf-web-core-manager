# local-user-profile Specification

## Purpose

Provides the authenticated `/profile` view in `npf-web-core-manager` for managing local account details, notification preferences, independent local password changes, assigned project memberships, active session inspection/revocation, and current session logout without external OAuth providers.

## Requirements

### Requirement: User Profile View Route and Account Data Editing
The Web Console SHALL expose a protected `/profile` route linked from the authenticated user chip in the header, loading profile data from `GET /api/v1/users/me`, displaying `username` as read-only and allowing users to edit `full_name`, `email`, `primary_role`, and `timezone` via `PATCH /api/v1/users/me` with explicit save and error feedback.

#### Scenario: Load authenticated user profile and navigate from header
- **WHEN** an authenticated user activates their session chip in the application header
- **THEN** the console navigates to `/profile`, calls `GET /api/v1/users/me`, displays `username` as read-only alongside the system-admin indicator when `is_system_admin` is true, and populates `full_name`, `email`, `primary_role`, and `timezone` (preserving the backend timezone value even when it is outside the preset selector options)

#### Scenario: Save account details and synchronize header session summary
- **WHEN** the user updates `full_name`, `email`, `primary_role`, or `timezone` and submits `"Guardar cambios"`
- **THEN** the client sends `PATCH /api/v1/users/me`, displays inline save confirmation feedback, refreshes the profile cache, and updates the active user summary in `AuthContext` and browser storage so the header immediately reflects the updated name and email

#### Scenario: Display inline error on duplicate email or validation failure
- **WHEN** `PATCH /api/v1/users/me` responds HTTP `409` (`USER_ALREADY_EXISTS`) or HTTP `422` (`VALIDATION_ERROR`)
- **THEN** the account form displays an inline error message, retains the user's edited inputs for correction, and does not overwrite the stored session summary

### Requirement: Notification Preferences Persistence
The profile view SHALL display and persist the user's notification preferences (`notify_blocking_questions` and `confirm_on_design_approval`) against `GET /api/v1/users/me` and `PATCH /api/v1/users/me` with visual save feedback.

#### Scenario: Toggle and save notification preferences
- **WHEN** the user changes `notify_blocking_questions` or `confirm_on_design_approval` and submits `"Guardar cambios"`
- **THEN** the client sends both boolean values in `PATCH /api/v1/users/me` and renders visual confirmation reflecting the persisted preferences returned by the server

### Requirement: Local Authentication and Independent Password Change
The profile view SHALL include an **Autenticación Local & Seguridad** section showing `<username> · Sesión local` without external OAuth references, and a dedicated password change form separated from the profile save action with live validation for the 12-character minimum policy, confirmation matching, visibility toggles, and independent submission to `POST /api/v1/auth/change-password`.

#### Scenario: Render local-only authentication identity without OAuth
- **WHEN** an authenticated user views the **Autenticación Local & Seguridad** section on `/profile`
- **THEN** the section displays `<username> · Sesión local` with local credential messaging and does not render any GitHub OAuth or external OAuth provider buttons, links, or labels

#### Scenario: Live validation enforces minimum 12 characters and matching confirmation
- **WHEN** the user types a new password shorter than 12 characters or a confirmation that does not match `new_password`
- **THEN** the password form shows live inline validation indicators and keeps the `"Actualizar contraseña"` button disabled until `current_password` is non-empty, `new_password` has at least 12 characters, and `confirm_password` matches `new_password`

#### Scenario: Successful password change clears fields and refreshes active sessions
- **WHEN** the user submits valid current and new passwords via `"Actualizar contraseña"` and `POST /api/v1/auth/change-password` returns HTTP `200` (`{ status: "password_updated" }`)
- **THEN** the password form displays an independent success message noting that other active sessions were revoked, clears all password inputs, keeps the current session active, and refetches `GET /api/v1/users/me/sessions`

#### Scenario: Wrong current password shows independent error without modifying profile
- **WHEN** `POST /api/v1/auth/change-password` returns HTTP `401` with `code: "INVALID_CREDENTIALS"`
- **THEN** the password form displays an inline error indicating that the current password is incorrect, keeps the user authenticated on `/profile`, and does not alter unsaved profile form edits or submit `PATCH /api/v1/users/me`

### Requirement: Assigned Projects Membership List
The profile view SHALL list the user's assigned projects from `project_memberships` returned by `GET /api/v1/users/me`, displaying each project's key, name, status, localized role label (`Owner`, `Arquitecto`, `Desarrollador`, `Lector`), and navigation link to `/projects/:projectKey`.

#### Scenario: Render assigned projects with localized roles
- **WHEN** `GET /api/v1/users/me` returns one or more entries in `project_memberships`
- **THEN** the **Proyectos Asignados** section renders each project with its key, name, localized role badge (`OWNER` → `Owner`, `ARCHITECT` → `Arquitecto`, `DEVELOPER` → `Desarrollador`, `VIEWER` → `Lector`), and a link pointing to `/projects/:projectKey`

#### Scenario: Render empty state when user has no assigned projects
- **WHEN** `GET /api/v1/users/me` returns an empty `project_memberships` array
- **THEN** the **Proyectos Asignados** section renders an informative empty state message instead of an error or blank panel

### Requirement: Active Local Sessions Review, Revocation, and Current Logout
The profile view SHALL display active local sessions fetched from `GET /api/v1/users/me/sessions` (identifying the current session and persistence mode), allow revoking non-current active sessions via `DELETE /api/v1/users/me/sessions/{session_id}`, and provide a current-session logout control invoking `POST /api/v1/auth/logout`.

#### Scenario: Review active sessions distinguishing current and remembered sessions
- **WHEN** `/profile` loads `GET /api/v1/users/me/sessions`
- **THEN** each session displays whether it is the current session (`Sesión actual`), its persistence mode (`Recordada` vs `Temporal`), creation and expiration timestamps formatted in the user's timezone, and a `"Revocar"` action only on non-current sessions

#### Scenario: Revoke another active session and refresh list
- **WHEN** the user activates `"Revocar"` on a non-current session and `DELETE /api/v1/users/me/sessions/{session_id}` returns HTTP `204`
- **THEN** the UI displays inline revocation feedback and refetches `GET /api/v1/users/me/sessions` so the revoked session is removed from the list

#### Scenario: Handle already-revoked session gracefully
- **WHEN** `DELETE /api/v1/users/me/sessions/{session_id}` responds HTTP `404` (`SESSION_NOT_FOUND`)
- **THEN** the UI informs the user that the session was no longer active and refreshes the sessions list without breaking the page

#### Scenario: Log out current local session from profile view
- **WHEN** the user activates `"Cerrar sesión"` in the profile session card
- **THEN** the client invokes `AuthContext.logout()` (`POST /api/v1/auth/logout`), clears stored session state and TanStack Query cache, and redirects to `/login`

### Requirement: System Admin Users Management Link and must_change_password Synchronization
The `/profile` view SHALL render an `"Administrar usuarios"` link (`profile-admin-users-link`) targeting `/admin/users` exclusively when `is_system_admin=true`, and synchronize `must_change_password` returned by `GET /api/v1/users/me` into `AuthContext` and browser session storage.

#### Scenario: System administrator sees link to /admin/users on profile
- **WHEN** an authenticated user with `is_system_admin=true` views `/profile`
- **THEN** the profile header displays `profile-admin-users-link` labeled `"Administrar usuarios"` pointing to `/admin/users`

#### Scenario: Standard user does not see link to /admin/users on profile
- **WHEN** an authenticated user with `is_system_admin=false` views `/profile`
- **THEN** `profile-admin-users-link` is not rendered

#### Scenario: Profile fetch synchronizes must_change_password flag to auth session
- **WHEN** `GET /api/v1/users/me` returns a `must_change_password` boolean that differs from the cached `AuthContext` user summary
- **THEN** the client updates `AuthContext.updateUser` and browser storage so the route guard immediately enforces `/change-password` when `true`
