# local-web-authentication Specification

## Purpose

Provides local credential authentication, differentiated session persistence, HTTP Bearer token injection with single-flight refresh rotation, explicit logout, and private route protection for the `npf-web-core-manager` Web Console without external OAuth providers.

## Requirements

### Requirement: Local Login Screen and Form Controls
The Web Console SHALL expose a public `/login` route rendering a minimal brand/backend-status header and a local sign-in card containing a unified "Usuario o correo electrónico" input, a "Contraseña" input with "Mostrar"/"Ocultar" visibility toggle, a "Recordar sesión" checkbox, a "¿Olvidaste tu contraseña?" inline hint toggle, an "Entrar al Dashboard" submit button, and an explicit local-only security notice without external OAuth options.

#### Scenario: Render local login screen without external OAuth
- **WHEN** an unauthenticated user navigates to `/login`
- **THEN** the application renders the minimal header (logo, version, backend host status without private navigation links), the local sign-in form controls, and the notice `"Sesión emitida localmente por el servidor. Sin redirecciones ni proveedores OAuth externos."` with no OAuth provider buttons or external redirects

#### Scenario: Toggle password visibility
- **WHEN** a user enters text in the password field and activates the `"Mostrar"` button
- **THEN** the password input switches to visible plain text and the button label updates to `"Ocultar"`, reverting to masked input and `"Mostrar"` on a subsequent activation

#### Scenario: Display administrator password reset hint inline
- **WHEN** a user activates `"¿Olvidaste tu contraseña?"`
- **THEN** an inline informational message displays `"Solicita el restablecimiento de contraseña local al administrador de la instancia CORE MANAGER."` without external navigation or SMTP reset forms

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

### Requirement: Differentiated Local Session Persistence via Remember Me
The Web Console SHALL store session tokens and user summary in persistent browser storage when `remember_me` is true and in tab-scoped session storage when `remember_me` is false, restoring valid sessions on application bootstrap.

#### Scenario: Persistent storage when remember_me is enabled
- **WHEN** a user logs in with `"Recordar sesión"` checked (`remember_me: true`)
- **THEN** the client persists `access_token`, `refresh_token`, `expires_at`, `refresh_expires_at`, `remember_me: true`, and `user` in `localStorage` so the session survives browser restarts

#### Scenario: Tab-scoped storage when remember_me is disabled
- **WHEN** a user logs in with `"Recordar sesión"` unchecked (`remember_me: false`)
- **THEN** the client stores the session in `sessionStorage` rather than `localStorage`, retaining it across page reloads in the same tab and clearing it when the tab session closes

### Requirement: Authenticated API Requests and Single-Flight Token Refresh
The HTTP client SHALL inject `Authorization: Bearer <access_token>` on protected `/api/v1/*` requests and coalesce concurrent HTTP `401` responses into a single `POST /api/v1/auth/refresh` token rotation call before retrying once or clearing the expired session, except when `POST /api/v1/auth/change-password` returns HTTP `401` with `ErrorResponse` code `INVALID_CREDENTIALS`, which SHALL be propagated directly without triggering token refresh or session expiration.

#### Scenario: Inject bearer token into protected API calls
- **WHEN** an authenticated session is active and the Web Console calls a protected endpoint such as `GET /api/v1/projects`
- **THEN** the HTTP request includes the `Authorization: Bearer <access_token>` header

#### Scenario: Coalesced single-flight token refresh on HTTP 401
- **WHEN** one or more concurrent protected requests receive HTTP `401` while a `refresh_token` is present
- **THEN** the client issues a single `POST /api/v1/auth/refresh` request, persists the newly rotated `access_token` and `refresh_token` in the active storage tier, and retries the failed requests once with the updated token

#### Scenario: Failed refresh clears session and redirects to login
- **WHEN** `POST /api/v1/auth/refresh` fails with HTTP `401` (`INVALID_REFRESH_TOKEN`) or `403` (`USER_INACTIVE`), or a protected request returns `401` with no `refresh_token`
- **THEN** the client clears stored session state and cached query data and redirects the user to `/login` with a session-expired notice

#### Scenario: Wrong current password on change-password does not clear session
- **WHEN** `POST /api/v1/auth/change-password` responds HTTP `401` with `ErrorResponse` code `INVALID_CREDENTIALS`
- **THEN** the HTTP client throws `ApiError` with `status: 401` and `code: "INVALID_CREDENTIALS"` without calling `POST /api/v1/auth/refresh`, without clearing browser session storage, and without invoking the session-expired redirect handler

#### Scenario: Expired access token on change-password still refreshes once
- **WHEN** `POST /api/v1/auth/change-password` responds HTTP `401` with `ErrorResponse` code `UNAUTHORIZED` while a valid `refresh_token` exists
- **THEN** the HTTP client performs a single-flight token refresh and retries `POST /api/v1/auth/change-password` once with the rotated access token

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
