# Design

## Context

`npf-web-core-manager` es una SPA construida con React 18, TypeScript, Vite 5, TailwindCSS, React Router v6 (`BrowserRouter`), TanStack Query v5 y Vitest + React Testing Library + `jsdom` (introducidos en `NPF-18.1`, archivado en `openspec/changes/archive/2026-12-16-npf-web-core-manager-npf-18-1/`). Actualmente existen `/login` y las vistas privadas (`/`, `/questions`, `/projects/:projectKey`, `/projects/:projectKey/kanban`, `/projects/:projectKey/changes`). `src/components/layout/Header.tsx` ya muestra el chip del usuario autenticado (`data-container="app-user-session"`) y el botón `"Cerrar sesión"` (`data-container="app-logout-button"`), pero el chip no enlaza a ninguna vista de perfil.

En `npf-svc-core-manager` ya están implementados y verificados los contratos reales requeridos por `NPF-19`:
- **`GET /api/v1/users/me`** (`app/users_api.py`): retorna `UserProfileResponse` con `id`, `username`, `email`, `full_name`, `primary_role`, `timezone`, `is_active`, `is_system_admin`, `notify_blocking_questions`, `confirm_on_design_approval`, `project_memberships: UserProjectMembershipSummary[]`, `created_at`, `updated_at`.
- **`PATCH /api/v1/users/me`** (`app/users_api.py`, `app/users.py`): acepta `UserProfileUpdateRequest` (`full_name?`, `email?`, `primary_role?`, `timezone?`, `notify_blocking_questions?`, `confirm_on_design_approval?`). Valida email único (`409 USER_ALREADY_EXISTS`), email/rol/timezone válidos (`422`) y retorna `UserProfileResponse`.
- **`POST /api/v1/auth/change-password`** (`app/auth_api.py`, `app/auth.py`): acepta `{ current_password, new_password }` (`min_length=12`), responde `200 { status: "password_updated" }`, revoca todas las demás sesiones activas (`UserSession.id != current_session.id`) manteniendo vigente la sesión actual, y responde **`401 INVALID_CREDENTIALS`** cuando `current_password` no coincide (y `422 VALIDATION_ERROR` si no cumple longitud mínima).
- **`GET /api/v1/users/me/sessions`** (`app/users_api.py`): retorna `UserSessionResponse[]` (`id`, `user_id`, `remember_me`, `is_current`, `expires_at`, `refresh_expires_at`, `revoked_at`, `created_at`, `updated_at`) solo de sesiones activas no revocadas y no expiradas.
- **`DELETE /api/v1/users/me/sessions/{session_id}`** (`app/users_api.py`): retorna `204 No Content` o `404 SESSION_NOT_FOUND`.
- **`POST /api/v1/auth/logout`** (`app/auth_api.py`): revoca la sesión actual y retorna `204 No Content`.

El proyecto `NPF` no tiene aún una Constitución indexada (`CONSTITUTION.md`). Tampoco se tocan `public/favicon.ico` ni `public/favicon.png` (con cambios locales preexistentes en el working tree).

## Goals / Non-Goals

**Goals:**
- Implementar la vista protegida `/profile` accesible desde el chip de usuario del `Header` (`app-user-session`), fiel en estructura y estética a `npf-web-core-manager` y al diseño Stitch `Perfil de Usuario - OpenData` (`node_7341083901830278410`).
- Permitir ver y editar `full_name`, `email`, `primary_role`, `timezone`, `notify_blocking_questions` y `confirm_on_design_approval` vía `GET/PATCH /api/v1/users/me` con feedback visual y sincronización inmediata del `Header`.
- Separar claramente el formulario de **Autenticación Local & Seguridad** (`POST /api/v1/auth/change-password`) del formulario de perfil/preferencias (`PATCH /api/v1/users/me`), con validación en vivo (`>= 12` caracteres y confirmación coincidente) y feedback independiente.
- Corregir el interceptor `src/services/apiClient.ts` para no confundir `401 INVALID_CREDENTIALS` en `auth/change-password` con expiración de token de acceso.
- Mostrar **Proyectos Asignados** con rol localizado y enlace al cockpit, listar y revocar **Sesiones Activas** distintas de la actual, y permitir cerrar la sesión actual vía `POST /api/v1/auth/logout`.
- Mantener cobertura completa de pruebas unitarias e integración con `Vitest` + React Testing Library.

**Non-Goals:**
- Gestión administrativa de usuarios (`/admin/users`, botón `"Administrar usuarios"` del mockup Stitch) ni flujo `must_change_password` (`NPF-20` / `NPF-20.2`).
- Construcción de la vista de Configuración del Proyecto (`/projects/:projectKey/settings`) y ajuste de etiqueta `(GitHub App)` → `Personal Access Token (GitHub PAT)` (criterio 4 de `NPF-19`), diferidos por decisión `c192cef0-2b6d-4f65-bdb0-428d5b0b7239` (`defer_to_settings_story`) a la historia/change de Configuración del Proyecto (`NPF-10` / UI Settings).
- Modificaciones en `npf-svc-core-manager` o uso de proveedores OAuth externos.
- Cambios en `public/favicon.ico` ni `public/favicon.png`.

### Decisión Aplicada — Alcance Diferido (AC4 — Etiqueta GitHub PAT)

El criterio 4 de `NPF-19` menciona ajustar una etiqueta en **Configuración del Proyecto** de `"(GitHub App)"` a `"Personal Access Token (GitHub PAT)"`. Al inspeccionar el workspace:
- No existe vista, ruta ni componente de Configuración del Proyecto en `npf-web-core-manager`, ni apariciones de `GitHub App` en `src/` o `public/`.
- `NPF-10.1` (`project_settings` en `npf-svc-core-manager`) está en fase `BLOCKED`, por lo que no hay API `/settings` disponible.
- En Stitch (`Configuración del Proyecto - OD`, `node_3813525605763018188`), el campo ya dice `"Personal Access Token (sincronización de repositorios)"` y no `"(GitHub App)"`.

**Resolución aplicada (`c192cef0-2b6d-4f65-bdb0-428d5b0b7239` — `defer_to_settings_story`)**: Se implementa `/profile` completo en `NPF-19.1` y se **difiere** el ajuste de etiqueta `(GitHub App)` → `Personal Access Token (GitHub PAT)` a la historia/change de Configuración del Proyecto (`NPF-10` / UI Settings), sin crear vista stub ni editar Stitch en `NPF-19.1`.

## Decisions

### 1. Exención explícita de `401 INVALID_CREDENTIALS` en `src/services/apiClient.ts`
- **Decisión**: Dentro de `executeRequest()` en `src/services/apiClient.ts`, cuando `response.status === 401` y `normalizeEndpointPath(endpoint) === 'auth/change-password'`, inspeccionar el JSON mediante `response.clone()` (sin consumir el stream principal antes de `buildApiError(response)`). Si el `code` extraído (raíz o anidado en `detail`) es exactamente `'INVALID_CREDENTIALS'`, lanzar `ApiError` directamente **sin** llamar a `performSingleFlightRefresh()`, **sin** limpiar `authStorage` y **sin** disparar `notifyAuthExpired()`. Si el `code` es `'UNAUTHORIZED'` (access token expirado), mantener el flujo normal de refresco *single-flight* y reintento único.
- **Racional**: `npf-svc-core-manager/app/auth.py` devuelve HTTP `401 INVALID_CREDENTIALS` cuando la contraseña actual es incorrecta. Sin esta exención, un error de digitación dispararía `/auth/refresh`, reintentaría el mismo password erróneo y en el segundo `401` expulsaría al usuario a `/login` con aviso de sesión expirada.
- **Alternativa descartada**: Añadir `'auth/change-password'` a `isAuthLifecycleEndpoint()` (impediría refrescar un `access_token` legítimamente vencido antes de cambiar contraseña).

### 2. Arquitectura modular, contratos TypeScript y sincronización con `AuthContext`
- **`src/types/index.ts`**:
  - Agregar `ProjectRole = 'OWNER' | 'ARCHITECT' | 'DEVELOPER' | 'VIEWER'`, `UserProjectMembershipSummary`, `UserProfileResponse`, `UserProfileUpdateRequest`, `UserSessionResponse`, `ChangePasswordRequest` y `ChangePasswordResponse`, alineados 1:1 con `npf-svc-core-manager/app/schemas.py`.
  - Extender `AuthUserSummary` con los campos opcionales `notify_blocking_questions?: boolean` y `confirm_on_design_approval?: boolean` (ya emitidos por `auth/login` y `auth/refresh`).
- **`src/services/usersService.ts`** (nuevo):
  - `getMyProfile()` → `GET users/me`
  - `updateMyProfile(payload: UserProfileUpdateRequest)` → `PATCH users/me`
  - `getMySessions()` → `GET users/me/sessions`
  - `revokeMySession(sessionId: string)` → `DELETE users/me/sessions/${encodeURIComponent(sessionId)}`
- **`src/services/authService.ts`**:
  - Agregar `changePassword(payload: ChangePasswordRequest)` → `POST auth/change-password` usando `request<ChangePasswordResponse>(...)` (pasa por `apiClient` con Bearer token y refresco selectivo).
- **`src/services/authStorage.ts` y `src/modules/auth/AuthContext.tsx`**:
  - Añadir `authStorage.updateUser(partialOrFullUser)` que actualiza `session.user` conservando tokens, fechas de expiración y tier `remember_me` (`localStorage` vs `sessionStorage`), retornando `null` si ya no existe sesión.
  - Exponer `updateUser(user: AuthUserSummary)` en `AuthContextValue` para que, tras `PATCH /api/v1/users/me` exitoso, el chip de usuario en `Header.tsx` actualice `full_name`/`email` sin esperar a un refresh o nuevo login.
- **`src/hooks/useUserProfileQuery.ts`** (nuevo):
  - `useUserProfileQuery()` con `queryKey: ['users', 'me']`.
  - `useUserSessionsQuery()` con `queryKey: ['users', 'me', 'sessions']`.
  - Mutaciones `useUpdateUserProfileMutation()`, `useRevokeUserSessionMutation()` y `useChangePasswordMutation()` que invalidan las claves correspondientes (`['users', 'me']`, `['users', 'me', 'sessions']`).

### 3. Separación estricta de formularios y alineación con Stitch (`node_7341083901830278410`)
- **`src/modules/profile/ProfileView.tsx`** (nuevo):
  - **Encabezado (`profile-header`)**: enlace `"Volver al Dashboard de Proyectos"` (`/`), avatar de iniciales calculado a partir de `full_name || username`, nombre, `primary_role`, `email`, badge `"Administrador del Sistema"` cuando `is_system_admin === true`.
  - **Formulario A — Datos de la Cuenta y Preferencias de Notificación (`profile-account-form`)**:
    - Inputs para `full_name`, `email`, `primary_role` (**editable**, siguiendo explícitamente AC1 de `NPF-19` y `UserProfileUpdateRequest`, en contraste con el `readonly` estático del mockup de Stitch) y `<select>` de `timezone` con opciones preset (`America/Santiago`, `America/Bogota`, `Europe/Madrid`, `UTC`) más la opción actual del backend si difiere, evitando sobreescrituras silenciosas.
    - Campo `username` mostrado como solo lectura con texto explicativo (no editable en `PATCH /api/v1/users/me`).
    - Checkboxes para `notify_blocking_questions` y `confirm_on_design_approval`.
    - Botón dedicado `"Guardar cambios"`, estado *loading* y banner/badge inline independiente de éxito (`"Perfil actualizado"`) o error (`409 USER_ALREADY_EXISTS`, `422`, red).
  - **Formulario B — Autenticación Local & Seguridad (`profile-password-form`)**:
    - Chip `"<username> · Sesión local"` con nota `"Usuario y contraseña local · Sin proveedores OAuth externos"`.
    - Sin enlace `"Administrar usuarios"` (se añadirá en `NPF-20.2` cuando exista `/admin/users`).
    - Tres inputs con toggle `Mostrar`/`Ocultar` consistente con `LoginView.tsx`: `current_password`, `new_password`, `confirm_password`.
    - Validación en vivo: muestra estado de `"Al menos 12 caracteres"` y `"Las contraseñas coinciden"`, deshabilitando `"Actualizar contraseña"` hasta que `current_password.length > 0 && new_password.length >= 12 && confirm_password === new_password`.
    - Envío exclusivo a `POST /api/v1/auth/change-password` con `{ current_password, new_password }` (sin enviar `confirm_password`).
    - Al responder `200`, limpia los 3 campos, invalida `['users', 'me', 'sessions']` (el backend revoca las demás sesiones) y muestra aviso de éxito independiente (`"Contraseña actualizada. Se cerraron las demás sesiones activas."`).
    - Al responder `401 INVALID_CREDENTIALS`, muestra error inline independiente sin cerrar sesión ni alterar cambios sin guardar del Formulario A.
  - **Proyectos Asignados (`profile-projects-card`)**:
    - Mapea `project_memberships` mostrando clave (`font-mono`), nombre, estado, etiqueta de rol (`OWNER` → `Owner`, `ARCHITECT` → `Arquitecto`, `DEVELOPER` → `Desarrollador`, `VIEWER` → `Lector`) y `<Link to="/projects/${m.project_key}">`. Estado vacío amigable cuando no hay proyectos asignados.
  - **Sesiones Activas (`profile-sessions-card`)**:
    - Lista `UserSessionResponse[]` formateando `created_at` y `expires_at`/`refresh_expires_at` con `Intl.DateTimeFormat('es', { timeZone })` (con fallback a zona del navegador si la cadena no es IANA válida).
    - Badge `"Sesión actual"` cuando `is_current === true` y badge `"Recordada"` / `"Temporal"` según `remember_me`.
    - Botón `"Revocar"` únicamente en sesiones donde `!session.is_current`, invocando `DELETE /api/v1/users/me/sessions/{id}` con estado de carga por fila, feedback inline y refresco de lista; ante `404 SESSION_NOT_FOUND`, informa que la sesión ya no estaba activa y refresca.
  - **Cierre de Sesión Actual (`profile-logout-card`)**:
    - Botón `"Cerrar sesión"` que llama a `AuthContext.logout()` (`POST /api/v1/auth/logout`), limpia almacenamiento + cache de TanStack Query y redirige a `/login`.

### 4. Navegación y `Header.tsx`
- En `src/App.tsx`: registrar `<Route path="/profile" element={<ProfileView />} />` dentro de `<Route element={<RequireAuth />}>`.
- En `src/components/layout/Header.tsx`: convertir el chip de identidad del usuario dentro de `data-container="app-user-session"` en `<Link to="/profile" data-container="app-profile-link" ...>` con estado activo cuando `location.pathname === '/profile'`, conservando intacto el botón `data-container="app-logout-button"`.

### 5. Mapa de Contenedores (`data-container`)
Alineado con `npf-doc-technical-design/docs/05-frontend-web.md` (§5):
- `Header.tsx`: `app-profile-link` (dentro de `app-user-session`).
- `ProfileView.tsx`: `profile-view`, `profile-header`, `profile-account-card`, `profile-account-form`, `profile-notifications-card`, `profile-security-card`, `profile-password-form`, `profile-projects-card`, `profile-sessions-card`, `profile-logout-card`.

### 6. Flujo de Interacción

```mermaid
sequenceDiagram
    participant U as Usuario
    participant H as Header / ProfileView
    participant AC as AuthContext + authStorage
    participant API as apiClient
    participant SVC as npf-svc-core-manager

    U->>H: Clic en chip de usuario (app-profile-link)
    H->>SVC: GET /api/v1/users/me
    H->>SVC: GET /api/v1/users/me/sessions
    SVC-->>H: UserProfileResponse + UserSessionResponse[]

    U->>H: Edita perfil/preferencias y pulsa "Guardar cambios"
    H->>SVC: PATCH /api/v1/users/me
    SVC-->>H: UserProfileResponse actualizado
    H->>AC: updateUser(summary) -> sincroniza storage y Header

    U->>H: Envía cambio de contraseña ("Actualizar contraseña")
    H->>API: POST /api/v1/auth/change-password
    alt Contraseña actual incorrecta (401 INVALID_CREDENTIALS)
        SVC-->>API: 401 INVALID_CREDENTIALS
        API-->>H: ApiError directo (sin refresh ni logout)
        H-->>U: Banner de error en profile-password-form
    else Actualización exitosa (200)
        SVC-->>API: { status: "password_updated" } (revoca otras sesiones)
        H->>SVC: Refetch GET /api/v1/users/me/sessions
        H-->>U: Limpia campos y muestra éxito independiente
    end

    U->>H: Pulsa "Revocar" en otra sesión
    H->>SVC: DELETE /api/v1/users/me/sessions/{id}
    SVC-->>H: 204 No Content
    H->>SVC: Refetch GET /api/v1/users/me/sessions

    U->>H: Pulsa "Cerrar sesión"
    H->>AC: logout() -> POST /api/v1/auth/logout + clearSession + queryClient.clear()
    AC-->>U: Redirige a /login
```

### 7. Estrategia de Testing
- **Unitarios (`apiClient.test.ts`, `authStorage.test.ts`, `usersService.test.ts`)**:
  - `401 INVALID_CREDENTIALS` en `auth/change-password` no refresca ni cierra sesión; `401 UNAUTHORIZED` sí refresca y reintenta una vez.
  - `authStorage.updateUser()` mantiene `access_token`, `refresh_token` y storage tier (`localStorage` vs `sessionStorage`).
  - `usersService` y `authService.changePassword` con `fetch` mockeado.
- **Integración (`AuthRouting.test.tsx`, `ProfileView.test.tsx`)**:
  - Redirección de `/profile` a `/login` sin sesión y navegación desde el chip del `Header` con sesión.
  - Carga y edición de `full_name`, `email`, `primary_role`, `timezone` (incluyendo valor no-preset), `notify_blocking_questions`, `confirm_on_design_approval` y sincronización en `Header`.
  - Manejo de `409 USER_ALREADY_EXISTS` y `422` en perfil.
  - Validación en vivo de contraseña (`>= 12` caracteres y confirmación), toggles `Mostrar`/`Ocultar`, `401 INVALID_CREDENTIALS` sin pérdida de sesión ni de cambios del perfil, y éxito limpiando campos + refrescando sesiones.
  - Render de `project_memberships` (con mapeo de roles y estado vacío), revisión/revocación de sesiones remotas (`204` y `404 SESSION_NOT_FOUND`) y `logout` actual (`POST /api/v1/auth/logout`).

## Risks / Trade-offs

- **[Risk] Confundir `401 INVALID_CREDENTIALS` con expiración de sesión en `apiClient.ts`** → **Mitigation**: Leer el `code` de `response.clone()` específicamente para `auth/change-password` y cubrir ambos casos (`INVALID_CREDENTIALS` vs `UNAUTHORIZED`) con tests unitarios.
- **[Risk] Desincronización de zona horaria si el backend almacena un valor IANA fuera del `<select>` preset** → **Mitigation**: Inyectar dinámicamente el valor actual `profile.timezone` en las opciones del selector y envolver `Intl.DateTimeFormat` con fallback seguro.
- **[Risk] Criterio 4 de `NPF-19` diferido fuera de `NPF-19.1` (vista de Configuración del Proyecto aún inexistente / `NPF-10`)** → **Mitigation**: Decisión aplicada (`c192cef0-2b6d-4f65-bdb0-428d5b0b7239`, `defer_to_settings_story`): no se crea ninguna vista stub especulativa en `NPF-19.1` y el ajuste de etiqueta queda diferido para verificarse en la historia/change de Configuración del Proyecto (`NPF-10` / UI Settings).

## Migration Plan

Sin migraciones de BD ni cambios en `npf-svc-core-manager`. Tras aplicar la decisión `c192cef0-2b6d-4f65-bdb0-428d5b0b7239` (`defer_to_settings_story`) y sin preguntas abiertas bloqueantes restantes, implementar `tasks.md`, validar con `npm test` y `npm run build`, y desplegar la imagen actualizada de `npf-web-core-manager`.
