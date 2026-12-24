# local-user-profile Specification Delta

## ADDED Requirements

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
