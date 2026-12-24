# local-web-authentication Specification Delta

## ADDED Requirements

### Requirement: Mandatory First-Login Password Change Gate and View
The Web Console SHALL expose a protected `/change-password` route rendered with a minimal header (logo, backend host, and `"Cerrar sesión"` control without private navigation links) whenever an authenticated user has `must_change_password=true`, preventing access to the Dashboard and all other private routes until `POST /api/v1/auth/change-password` succeeds with a password of at least 12 characters.

#### Scenario: Login with must_change_password redirects to /change-password before Dashboard
- **WHEN** `POST /api/v1/auth/login` returns HTTP `200` with `user.must_change_password=true`
- **THEN** the client persists the session tokens and user summary (including `must_change_password: true`), does NOT navigate to `/` or the requested private route, and redirects to `/change-password` preserving the safe return target in navigation state

#### Scenario: Page reload with persisted must_change_password session remains gated
- **WHEN** an authenticated user with `must_change_password=true` stored in `localStorage` or `sessionStorage` reloads the browser or manually navigates to `/`, `/profile`, `/questions`, `/admin/users`, or `/projects/:projectKey`
- **THEN** the route guard redirects to `/change-password` and `Header` hides private navigation links while keeping `"Cerrar sesión"` available

#### Scenario: Mandatory password change validates 12-character policy and clears flag on success
- **WHEN** the user enters their current/temporary password, a `new_password` of at least 12 characters, and a matching confirmation on `/change-password`, and `POST /api/v1/auth/change-password` returns HTTP `200` (`{ status: "password_updated" }`)
- **THEN** the client updates `AuthContext` and browser session storage to set `must_change_password: false` (preserving `remember_me`), clears all password fields from memory (`[S1]`), invalidates `['users', 'me']` and `['users', 'me', 'sessions']`, and navigates to the preserved safe return target or `/`

#### Scenario: Reusing the current/temporary password on /change-password is rejected
- **WHEN** a user with `must_change_password=true` enters a `new_password` equal to `current_password` (or `POST /api/v1/auth/change-password` responds HTTP `422` with `ErrorResponse` code `VALIDATION_ERROR`)
- **THEN** client validation prevents submission with a clear Spanish message explaining that the new password must differ from the current/temporary password, and a server `422 VALIDATION_ERROR` renders inside `force-password-change-error-banner` while keeping the user authenticated on `/change-password` with `must_change_password=true` and without triggering token refresh or logout

#### Scenario: Wrong current password on /change-password stays gated without logout
- **WHEN** `POST /api/v1/auth/change-password` returns HTTP `401` with `ErrorResponse` code `INVALID_CREDENTIALS`
- **THEN** the view displays an inline error inside `force-password-change-error-banner`, keeps the user authenticated on `/change-password` with `must_change_password=true`, and does not trigger token refresh or logout

#### Scenario: User without pending password change visiting /change-password redirects to Dashboard
- **WHEN** an authenticated user whose `must_change_password` is `false` (or absent) navigates directly to `/change-password`
- **THEN** the route guard redirects to `/`

## MODIFIED Requirements

### Requirement: Local Credential Submission, Loading State, and Inline Error Feedback
The system SHALL submit credentials to `POST /api/v1/auth/login` with `identifier`, `password`, and `remember_me`, disable form submission with a loading state while pending, and render an inline error banner for invalid credentials (`401`), inactive accounts (`403`), or connectivity errors.

#### Scenario: Successful login using username or email
- **WHEN** a user submits a valid `identifier` (`username` or `email`) and `password` and `user.must_change_password` is `false` or absent
- **THEN** the client sends `POST /api/v1/auth/login`, stores the returned session tokens and user metadata, and navigates to the previously requested private path or `/`

#### Scenario: Successful login requiring password change routes to /change-password
- **WHEN** a user submits valid credentials and `POST /api/v1/auth/login` returns `user.must_change_password: true`
- **THEN** the client stores the returned session tokens and user metadata (including `must_change_password: true`) and navigates to `/change-password` preserving the validated return target so access to `/` is granted only after completing the password update

#### Scenario: Loading and disabled submit control during authentication request
- **WHEN** `POST /api/v1/auth/login` is in flight
- **THEN** the `"Entrar al Dashboard"` button is disabled and shows a loading indicator until the request settles

#### Scenario: Invalid credentials render inline error banner
- **WHEN** `POST /api/v1/auth/login` responds HTTP `401` with `ErrorResponse` code `INVALID_CREDENTIALS`
- **THEN** the login form displays an inline error banner indicating invalid credentials, keeps the user on `/login`, and does not store session tokens

#### Scenario: Inactive user account renders inline error banner
- **WHEN** `POST /api/v1/auth/login` responds HTTP `403` with `ErrorResponse` code `USER_INACTIVE`
- **THEN** the login form displays an inline error banner explaining that the account is inactive and requires administrator activation

### Requirement: Private Route Guard and Authenticated Session Logout
The Web Console SHALL redirect unauthenticated requests on private routes to `/login`, redirect authenticated users away from `/login`, enforce `/change-password` while `must_change_password=true`, link the header user chip to `/profile`, conditionally link `/admin/users` for system admins, and provide a header logout action invoking `POST /api/v1/auth/logout`.

#### Scenario: Unauthenticated visitor redirected to login with return target
- **WHEN** an unauthenticated visitor requests a protected route such as `/projects/NPF/kanban`, `/questions`, `/profile`, `/admin/users`, or `/change-password`
- **THEN** the route guard redirects to `/login` preserving the target location so successful authentication returns to the requested route (or routes through `/change-password` first if `must_change_password=true`)

#### Scenario: Authenticated visitor on login route redirected to dashboard
- **WHEN** a visitor with an active session (`must_change_password` false or absent) navigates to `/login`
- **THEN** the application redirects to `/`

#### Scenario: Authenticated visitor with pending password change on login route redirected to /change-password
- **WHEN** a visitor with an active session and `must_change_password=true` navigates to `/login`
- **THEN** the application redirects to `/change-password` instead of `/`

#### Scenario: Authenticated user navigates to profile from header chip
- **WHEN** an authenticated user with `must_change_password` false or absent clicks the user identity chip inside `app-user-session` in the header
- **THEN** the application navigates to `/profile` without triggering logout

#### Scenario: System admin navigates to users management from header
- **WHEN** an authenticated system administrator (`is_system_admin=true`) with `must_change_password` false or absent activates `app-admin-users-link` in the header
- **THEN** the application navigates to `/admin/users`

#### Scenario: Explicit logout revokes session and clears client state
- **WHEN** an authenticated user activates `"Cerrar sesión"` in the application header (including from `/change-password`)
- **THEN** the client calls `POST /api/v1/auth/logout` with the active bearer token, removes all stored session data and query cache entries even if the server returns `401`, and redirects to `/login`
