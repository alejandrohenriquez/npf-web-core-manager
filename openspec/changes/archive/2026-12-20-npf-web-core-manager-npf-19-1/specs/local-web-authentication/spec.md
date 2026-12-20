# local-web-authentication Specification (Delta)

## MODIFIED Requirements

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
The Web Console SHALL block unauthenticated access to all private routes (including `/profile`) by redirecting to `/login`, redirect authenticated users away from `/login`, link the authenticated user session chip in the header to `/profile`, and expose an explicit header logout action that invokes `POST /api/v1/auth/logout`.

#### Scenario: Unauthenticated visitor redirected to login with return target
- **WHEN** an unauthenticated visitor requests a protected route such as `/projects/NPF/kanban`, `/questions`, or `/profile`
- **THEN** the route guard redirects to `/login` preserving the target location so successful authentication returns to the requested route

#### Scenario: Authenticated visitor on login route redirected to dashboard
- **WHEN** a visitor with an active session navigates to `/login`
- **THEN** the application redirects to `/`

#### Scenario: Authenticated user navigates to profile from header chip
- **WHEN** an authenticated user clicks the user identity chip inside `app-user-session` in the header
- **THEN** the application navigates to `/profile` without triggering logout

#### Scenario: Explicit logout revokes session and clears client state
- **WHEN** an authenticated user activates `"Cerrar sesión"` in the application header
- **THEN** the client calls `POST /api/v1/auth/logout` with the active bearer token, removes all stored session data and query cache entries even if the server returns `401`, and redirects to `/login`
