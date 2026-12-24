# Design — `npf-web-core-manager-npf-20-2` (`NPF-20.2`)

> **Historia padre**: `NPF-20` | **Change**: `NPF-20.2` (`npf-web-core-manager`)
> **Dependencia backend**: `NPF-20.1` (`npf-svc-core-manager`, **`ARCHIVED`**)
> **Constitución (`NPF` v1.1.0, `SHA-256: 0a66674ac4e6`)**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q2]`, `[Q3]`, `[Q4]`

---

## 1. Contexto y Principios de Diseño

Este cambio completa el extremo web de la Historia **`NPF-20`** (*Restablecimiento de contraseña por administrador y cambio obligatorio en primer ingreso*):

1. Extiende la autenticación local (`NPF-18.1` / `NPF-19.1`) para exigir cambio de contraseña (`>= 12` caracteres) en `/change-password` cuando `user.must_change_password === true`.
2. Implementa la vista administrativa `/admin/users` para que cuentas con `is_system_admin === true` gestionen **Usuarios Locales** (*Glosario `09-glosario.md`*), creen/desactiven cuentas y ejecuten el restablecimiento local de contraseñas sin SMTP ni OAuth.

Todas las operaciones pasan exclusivamente por HTTP REST `/api/v1` hacia `npf-svc-core-manager` (`[A1]`), preservando `PaginatedResponse[T]` y `ErrorResponse` (`[A3]`), sin persistir ni registrar contraseñas (`[S1]`) y aplicando validación *fail-closed* en rutas y controles (`[S2]`).

### 1.1. Decisiones Aplicadas (`/questions`)

| Question ID | Fase | Decisión Aplicada | Impacto en `NPF-20.2` |
| :--- | :---: | :--- | :--- |
| `9d87d3f8-484e-4adc-b734-76de8c815d38` | `DESIGN` (bloqueante) | **`create_placeholder_and_update`** *(actualizada en ejecución por aprobación explícita del usuario)* | Actualizadas `node_15332548888967770983` y `node_7893429095460676738` vía `stitch:update_screen`. Ante la ausencia de `create_screen` / `STITCH_API_KEY` en el proyecto `DESIGN_V2 / REMIX`, el usuario aprobó vincular `/change-password` (`ForcePasswordChangeView`) a **`node_7893429095460676738`** (*Inicio de Sesión Local - NP Factory*), conservando `force-password-change.html` listo para una carga opcional futura cuando exista un nodo dedicado en Stitch. |
| `d4eee49a-3234-4fe6-b5c6-44bc532c0318` | `DESIGN` (no bloqueante) | **`readonly_memberships_default_true`** | Mostrar `project_memberships` únicamente en solo lectura (sin CRUD) y mantener `must_change_password` marcado por defecto (`true`) tanto en `CreateUserPanel` (envío explícito porque backend default es `false`) como en `ResetPasswordDialog`. |

---

## 2. Contrato API Backend Alineado (Código vivo `NPF-2.1` + `NPF-20.1`)

> Inspeccionado contra `npf-svc-core-manager/app/{auth_api,users_api,auth,users,schemas,models}.py` y el Change **`NPF-20.1`** ya **`ARCHIVED`**.

| Método | Endpoint | Auth | Payload / Query | Respuesta clave |
| :--- | :--- | :---: | :--- | :--- |
| `POST` | `/api/v1/auth/login` | Pública | `{ identifier, password, remember_me }` | `AuthTokenResponse` con `user.must_change_password: boolean` (`NPF-20.1`) |
| `POST` | `/api/v1/auth/refresh` | `refresh_token` | `{ refresh_token }` | `AuthTokenResponse` con `user.must_change_password: boolean` (`NPF-20.1`) |
| `POST` | `/api/v1/auth/change-password` | Bearer | `{ current_password, new_password (>= 12) }` | `{ status: "password_updated" }`; cuando `must_change_password === true` rechaza `new_password == current_password` con HTTP `422 VALIDATION_ERROR`; limpia `must_change_password=false` en la misma transacción y revoca otras sesiones. Exento de refresh/logout en `401 INVALID_CREDENTIALS`. |
| `POST` | `/api/v1/auth/logout` | Bearer | `{ refresh_token? }` | `204 No Content` |
| `GET` | `/api/v1/users/me` | Bearer | — | `UserProfileResponse` con `must_change_password: boolean` (`NPF-20.1`) |
| `GET` | `/api/v1/users` | `is_system_admin` | `?limit=50&offset=0&q=&is_active=` | `PaginatedResponse[UserResponse]` (`items`, `total`, `limit`, `offset`) |
| `GET` | `/api/v1/users/{user_id}` | `is_system_admin` | — | `UserResponse` |
| `POST` | `/api/v1/users` | `is_system_admin` | `AdminUserCreateRequest`: `username`, `email`, `password (>= 12)`, `full_name`, `primary_role`, `timezone`, `is_active`, `is_system_admin`, `must_change_password?: boolean` *(default backend `false`; UI envía explícito `true` por defecto)* | `201 Created` (`UserResponse`) o `409 USER_ALREADY_EXISTS` / `422 VALIDATION_ERROR` |
| `PATCH` | `/api/v1/users/{user_id}` | `is_system_admin` | `AdminUserUpdateRequest`: `full_name?`, `email?`, `primary_role?`, `timezone?`, `notify_blocking_questions?`, `confirm_on_design_approval?`, `is_active?`, `is_system_admin?` | `200 OK` (`UserResponse`) o `409 CANNOT_DEACTIVATE_SELF` / `409 LAST_SYSTEM_ADMIN_REQUIRED` / `409 USER_ALREADY_EXISTS` |
| `POST` | `/api/v1/users/{user_id}/reset-password` | `is_system_admin` | `AdminResetPasswordRequest`: `{ new_password (>= 12), must_change_password?: boolean }` *(default backend `true`; UI marcado por defecto `true`)* | `AdminResetPasswordResponse`: `{ status: "password_reset", user_id, revoked_sessions_count, must_change_password: boolean }` *(siempre incluido en `NPF-20.1`)* |

### Compatibilidad hacia atrás en cliente TypeScript

- `AuthUserSummary.must_change_password?: boolean` se define opcional para no romper sesiones persistidas previas ni fixtures de tests existentes (`AuthRouting.test.tsx`, `apiClient.test.ts`, `AppAuthIntegration.test.tsx`). Toda evaluación de guarda usa `Boolean(user?.must_change_password)`.
- `UserProfileResponse.must_change_password?: boolean` y `UserResponse.must_change_password?: boolean` se tratan de la misma manera en renderizado, mostrando la insignia `"Cambio pendiente"` únicamente cuando sea `true`.
- `AdminResetPasswordResponse.must_change_password: boolean` se tipa como campo **obligatorio**, alineado al contrato archivado de `NPF-20.1`.

---

## 3. Trazabilidad Google Stitch (`[A4]`) y Reconciliación con el Contrato Real

- **Proyecto Stitch canónico**: `projects/17060361252442863318` (**`np-factory`**) — `projectType: DESIGN_V2`, `origin: REMIX`.
- **Design System**: `node_assets_71a0c435e9a5496e9bed785e3e1c3a6a` (`assets/canvas_node_node_assets_71a0c435e9a5496e9bed785e3e1c3a6a`, fuentes `Inter` y `JetBrains Mono`, tokens `primary #00396f` / `primary-container #035096` / `secondary #006c49` / `tertiary #684000` / `surface #f9f9ff` — alineados al tema Tailwind `indigo/slate/emerald/amber` vigente en `npf-web-core-manager`).

### 3.1. Pantallas Stitch Inspeccionadas

| Stitch Screen ID | Nombre exacto en Stitch | Ruta Web | Estado respecto a `NPF-20.2` |
| :--- | :--- | :--- | :--- |
| `node_15332548888967770983` | *Gestión de Usuarios Locales y Roles - NP Factory* | `/admin/users` | Actualizada vía `stitch:update_screen` en `NPF-20.2` (23 `data-container`, alineada al contrato real sin datos simulados de sesiones). |
| `node_7893429095460676738` | *Inicio de Sesión Local - NP Factory* | `/login` y `/change-password` | Actualizada vía `stitch:update_screen` en `NPF-20.2` (coincidencia exacta verificada con `download_file`; 11 `data-container`). Vinculada además como pantalla de referencia aprobada de `/change-password` (`ForcePasswordChangeView`) por decisión explícita del usuario en `NPF-20.2` ante la restricción de `DESIGN_V2 / REMIX` sin `create_screen`/`STITCH_API_KEY`. Borrador dedicado `force-password-change.html` conservado para carga opcional futura cuando exista nodo propio en Stitch. |

### 3.2. Brechas detectadas en `node_15332548888967770983` vs backend real (`[D1]`, `[A4]`)

| Elemento en mockup Stitch | Contrato real (`npf-svc-core-manager`) | Resolución de diseño en `NPF-20.2` |
| :--- | :--- | :--- |
| KPI `"Sesiones activas: 3"` y columna `"Sesión local"` (`Activa hoy` / `Sin sesión`) | `GET /api/v1/users` NO expone conteo de sesiones activas ni `last_login_at`; expone `is_active: bool` y `must_change_password: bool`. | KPIs reales: `Cuentas locales` (`total`), `Cuentas activas` (consulta `is_active=true&limit=1` o conteo server `total`) y `Autenticación` (`Local · CORE MANAGER`). Columna `"Estado"`: badges `Activa`/`Inactiva` + `Cambio pendiente` si `must_change_password=true`. |
| Formulario crear usuario: solo `Nombre completo`, `Usuario local`, `Rol asignado` | `AdminUserCreateRequest` exige `username`, `email`, `password (>= 12)` y soporta `full_name`, `primary_role`, `timezone`, `is_active`, `is_system_admin`, `must_change_password`. | Incluir todos los campos requeridos en `users-create-form`, con toggle `Mostrar`/`Ocultar`, validación en vivo `>= 12`, checkbox `Administrador del Sistema` y checkbox `Requerir cambio de contraseña en el próximo ingreso` (`must_change_password`, default `true`). |
| Select único de rol (`Admin`, `Arquitecto Técnico`, `Reviewer`) | `is_system_admin: bool` (privilegio global), `primary_role: str` (rol descriptivo libre) y `project_memberships` (`OWNER`, `ARCHITECT`, `DEVELOPER`, `VIEWER`). | Mostrar columna `"Rol / Privilegio"` (`primary_role` + badge `"Admin"` si `is_system_admin=true`), columna `"Proyectos"` con badges solo lectura de `project_memberships` sin CRUD (confirmado por `d4eee49a-3234-4fe6-b5c6-44bc532c0318`), y modal `users-edit-dialog` para editar `primary_role`, `full_name`, `email`, `timezone` e `is_system_admin`. |
| Botón `"Clave"` con toast inmediato `"Contraseña temporal generada"` | `POST /api/v1/users/{user_id}/reset-password` requiere `new_password (>= 12)` y `must_change_password`. | Abrir `users-reset-password-dialog` con `new_password`, confirmación, toggle `Mostrar`/`Ocultar`, generador CSPRNG opcional (`crypto.getRandomValues`) + copiar, y checkbox `must_change_password` (default `true`). |
| Botón `"Revocar"` de sesión individual | No existe endpoint admin para revocar sesiones individuales de otro usuario; `PATCH { is_active: false }` revoca todas sus sesiones activas. | Botón `"Desactivar"` / `"Activar"` con confirmación (`users-status-confirm-dialog`) que advierte revocación inmediata de sesiones activas. Deshabilitado en la propia fila (`CANNOT_DEACTIVATE_SELF`). |
| IP fija `192.168.31.30:8010` y versión fija `v1.4.0` | La app real renderiza `getBackendDisplayHost()` y `APP_VERSION`. | Mantener valores dinámicos reales en `Header.tsx`. |

### 3.3. Mapa Completo de Contenedores (`data-container`, `kebab-case`)

| Vista / Componente | `data-container` | Estado | Archivo origen (`npf-web-core-manager/src/`) |
| :--- | :--- | :---: | :--- |
| **Header Global** | `app-admin-users-link` | Nuevo | `components/layout/Header.tsx` *(solo `is_system_admin` sin cambio pendiente)* |
| **Perfil (`/profile`)** | `profile-admin-users-link` | Nuevo | `modules/profile/ProfileView.tsx` *(solo `is_system_admin`)* |
| **Cambio Obligatorio (`/change-password`)** | `force-password-change-view`, `force-password-change-card`, `force-password-change-banner`, `force-password-change-error-banner`, `force-password-change-form`, `force-password-change-footer` | Nuevo | `modules/auth/ForcePasswordChangeView.tsx` |
| **Admin Usuarios (`/admin/users`)** | `users-admin-view` *(canónico)*, `users-admin-header`, `users-admin-forbidden`, `users-admin-feedback`, `users-admin-kpis`, `users-create-panel`, `users-create-form`, `users-filter-bar`, `users-table-card`, `users-table`, `users-pagination`, `users-edit-dialog`, `users-reset-password-dialog`, `users-status-confirm-dialog` | Nuevo | `modules/users/*.tsx` |

*(Los contenedores existentes de `login-view` y `profile-view` documentados en `05-frontend-web.md` §5.2 se mantienen sin cambios).*

---

## 4. Arquitectura Frontend y Flujo de Datos

### 4.1. Enrutamiento y Máquina de Estados de Guardas (`App.tsx`)

```mermaid
flowchart TD
    REQ["Petición de ruta"] --> AUTH{"¿isAuthenticated?"}
    AUTH -->|"No"| TO_LOGIN["Redirigir a /login\n(state.from = location)"]
    AUTH -->|"Sí"| MCP{"¿user.must_change_password === true?"}
    MCP -->|"Sí"| IS_CP{"¿Ruta === /change-password?"}
    IS_CP -->|"No"| TO_CP["Redirigir a /change-password\n(preservar state.from)"]
    IS_CP -->|"Sí"| RENDER_CP["ForcePasswordChangeView\n(Header minimal + Cerrar sesión)"]
    MCP -->|"No"| IS_CP2{"¿Ruta === /change-password o /login?"}
    IS_CP2 -->|"Sí"| TO_HOME["Redirigir a destino seguro o /"]
    IS_CP2 -->|"No"| IS_ADMIN{"¿Ruta === /admin/users?"}
    IS_ADMIN -->|"No"| RENDER_PRIV["Vista privada solicitada"]
    IS_ADMIN -->|"Sí"| SYS{"¿user.is_system_admin === true?"}
    SYS -->|"No"| RENDER_403["users-admin-forbidden\n(sin fetch a /api/v1/users)"]
    SYS -->|"Sí"| RENDER_ADMIN["UsersAdminView"]
```

- `Header` acepta props `minimal?: boolean` (sin nav ni logout en `/login`) y `forcePasswordChange?: boolean` (sin nav ni chip de perfil, pero **con** botón `"Cerrar sesión"` para que un usuario bloqueado en `/change-password` pueda salir limpiamente).
- `RequireAuth` acepta prop opcional `allowPasswordChange?: boolean` (o se define `RequirePasswordChange` dedicado dentro de `src/modules/auth/`). Si `allowPasswordChange` es `true`, solo renderiza `/change-password` cuando `must_change_password === true`; en caso contrario redirige a `/`. Si es `false` (resto de rutas privadas), redirige a `/change-password` cuando `must_change_password === true`.
- `RedirectIfAuthenticated` redirige a `/change-password` (pasando `state.from`) cuando `isAuthenticated && Boolean(user?.must_change_password)`.
- `LoginView`: tras `await login(...)`, inspecciona el `StoredAuthSession` devuelto (`stored.user.must_change_password === true`): si es `true`, navega a `/change-password` con `{ state: { from: target }, replace: true }`; si es `false`, navega directamente a `target`.
- **Resincronización desde `/users/me`**: en `ProfileView` (y opcionalmente en `useUserProfileQuery` / `AuthProvider` tras eventos `auth`), si `GET /api/v1/users/me` retorna un valor booleano `must_change_password` distinto al cacheado en `AuthContext`, llama a `updateUser({ must_change_password: profile.must_change_password })`.

### 4.2. Servicios, Tipos y Hooks

- `src/types/index.ts`:
  - Añadir `must_change_password?: boolean` a `AuthUserSummary` y `UserProfileResponse`.
  - Añadir `PaginatedResponse<T>` (`items`, `total`, `limit`, `offset`), `UserResponse`, `ListUsersParams` (`limit?`, `offset?`, `q?`, `is_active?`), `AdminUserCreateRequest` (con `must_change_password?: boolean`), `AdminUserUpdateRequest`, `AdminResetPasswordRequest`, `AdminResetPasswordResponse` (con `must_change_password: boolean` obligatorio).
- `src/services/authStorage.ts`:
  - En `pickAuthUserSummary`, preservar `must_change_password` cuando sea `boolean`.
- `src/services/usersService.ts`:
  - `listUsers(params?: ListUsersParams): Promise<PaginatedResponse<UserResponse>>`
  - `getUser(userId: string): Promise<UserResponse>`
  - `createUser(payload: AdminUserCreateRequest): Promise<UserResponse>`
  - `updateUser(userId: string, payload: AdminUserUpdateRequest): Promise<UserResponse>`
  - `resetUserPassword(userId: string, payload: AdminResetPasswordRequest): Promise<AdminResetPasswordResponse>`
- `src/hooks/useAdminUsersQuery.ts`:
  - `ADMIN_USERS_QUERY_KEY = ['admin', 'users'] as const`
  - `useAdminUsersQuery(params, enabled)` (con `enabled: isSystemAdmin`)
  - `useAdminActiveUsersCountQuery(enabled)` (`limit=1&offset=0&is_active=true` para mostrar KPI real `"Cuentas activas"` sin inventar datos)
  - `useAdminPendingResetCountQuery` (solo si el backend expone filtro `must_change_password`; si no, omitir KPI de conteo global pendiente y mostrar KPI `"Administradores"` o `"Cuentas activas"` exacto para no inventar métricas `[D1]`).
  - Mutaciones: `useCreateLocalUserMutation`, `useUpdateLocalUserMutation`, `useResetUserPasswordMutation`, todas invalidando `ADMIN_USERS_QUERY_KEY` en éxito (`onSuccess`).
- `src/modules/users/passwordGenerator.ts`:
  - Función pura `generateTemporaryPassword(length = 16): string` usando exclusivamente `crypto.getRandomValues` (sin `Math.random()`), garantizando mezcla de mayúsculas, minúsculas, dígitos y símbolos y longitud `>= 12`. Nunca loguea ni persiste el valor (`[S1]`).
- Componentes de `src/modules/users/`:
  - `UsersAdminView.tsx`: orquestador de vista, fail-closed RBAC, KPIs, filtro `q`/`is_active`, paginación, tabla y modales.
  - `CreateUserPanel.tsx`: panel colapsable alineado a `node_15332548888967770983` con todos los campos de `AdminUserCreateRequest`, `must_change_password` marcado por defecto (`true`) y enviado explícitamente en el payload (decisión `d4eee49a-3234-4fe6-b5c6-44bc532c0318`; el backend `NPF-20.1` usa default `false`).
  - `EditUserDialog.tsx`: modal de edición basado en `src/components/ui/dialog.tsx`.
  - `ResetPasswordDialog.tsx`: modal de reset con política `>= 12`, toggle visibilidad, generador CSPRNG + copiar, checkbox `must_change_password` marcado por defecto (`true`), y feedback basado en `revoked_sessions_count` y `must_change_password: boolean` de `AdminResetPasswordResponse`.
  - `DeactivateUserDialog.tsx`: modal de confirmación para desactivar una cuenta (informa revocación de sesiones activas).
- Nota de reutilización: extraer o mantener simple el mapeo de errores `ApiError` en helpers locales sin sobre-abstraer (`[A3]`). Reutilizar `Button`, `Input`, `Badge`, `Card`, `Dialog` existentes en `src/components/ui/`.

### 4.3. Seguridad y Casos Borde (`[S1]`, `[S2]`)

1. **No persistencia de contraseñas en claro**: en `ForcePasswordChangeView`, `CreateUserPanel` y `ResetPasswordDialog`, los campos `password`/`new_password`/`confirm_password`/`current_password` viven solo en estado local efímero de React y se limpian (`''`) inmediatamente tras respuesta exitosa o cierre del modal. Jamás se guardan en `localStorage`, `sessionStorage`, `TanStack Query` ni `console.*`.
2. **Error `401 INVALID_CREDENTIALS` y validación `new_password === current_password` en `/change-password`**:
   - `apiClient.ts` ya exime `POST /api/v1/auth/change-password` cuando `code === 'INVALID_CREDENTIALS'`, evitando refresh o cierre forzado. Si en cambio recibe `401 UNAUTHORIZED` (access token vencido), sí realiza *single-flight refresh* y reintenta una vez.
   - En `/change-password`, cuando `must_change_password === true`, la validación cliente impide enviar si `new_password === current_password` (mensaje en español indicando que la nueva contraseña debe ser distinta a la temporal/actual). Si el servidor responde HTTP `422 VALIDATION_ERROR` (contrato archivado de `NPF-20.1`), `force-password-change-error-banner` muestra el mensaje sin cerrar sesión ni limpiar `must_change_password`.
3. **Resolución de conflictos `409`**:
   - `USER_ALREADY_EXISTS` -> mensaje claro de correo o usuario duplicado.
   - `CANNOT_DEACTIVATE_SELF` -> botón deshabilitado en UI para `user.id === currentUser.id` + manejo defensivo si el servidor responde `409`.
   - `LAST_SYSTEM_ADMIN_REQUIRED` -> mensaje claro explicando que debe permanecer al menos un administrador del sistema activo.
4. **Cierre de modal o cancelación en `/admin/users`**: limpia estados de error y contraseñas temporales.
5. **Respuestas `403` si un admin perdió privilegio en servidor**: muestra banner de acceso denegado sin reintentos en bucle.

---

## 5. Estrategia de Pruebas (`[Q3]`)

- **Unitarias**:
  - `src/services/__tests__/authStorage.test.ts`: persistencia/restauración y `updateUser` preservando `must_change_password`.
  - `src/services/__tests__/usersService.test.ts`: `listUsers` (query params `limit`, `offset`, `q`, `is_active`), `createUser`, `updateUser`, `resetUserPassword`.
  - `src/modules/users/__tests__/passwordGenerator.test.ts`: longitud `>= 12`, uso de CSPRNG y variedad de caracteres.
- **Componentes**:
  - `src/modules/auth/__tests__/ForcePasswordChangeView.test.tsx`: validación en vivo (`>= 12`, coincidencia y `new_password !== current_password`), toggles `Mostrar`/`Ocultar`, `401 INVALID_CREDENTIALS` y `422 VALIDATION_ERROR` sin logout ni limpieza del flag, y éxito limpiando `must_change_password`, limpiando inputs y redirigiendo al destino seguro.
  - `src/modules/users/__tests__/UsersAdminView.test.tsx`: guard fail-closed para no-admin (sin llamadas fetch), listado paginado con badges `is_active`/`must_change_password`/`is_system_admin`/`project_memberships` solo lectura (sin controles CRUD), búsqueda/filtro, creación con `must_change_password` marcado y enviado explícitamente como `true` por defecto y manejo de `409`, edición con `LAST_SYSTEM_ADMIN_REQUIRED`, reset de contraseña con `must_change_password` marcado por defecto (`true`), `revoked_sessions_count`, lectura de `AdminResetPasswordResponse.must_change_password` y generador, desactivación/reactivación con confirmación y bloqueo de auto-desactivación, estados `loading`/`empty`/`error`.
- **Integración y Regresión**:
  - `src/modules/auth/__tests__/AuthRouting.test.tsx`, `LoginView.test.tsx`, `src/__tests__/AppAuthIntegration.test.tsx`, `src/modules/profile/__tests__/ProfileView.test.tsx`: verificar redirecciones por `must_change_password=true` (login, reload, visita directa a `/`, `/profile`, `/admin/users`, logout desde `/change-password`), visibilidad condicional de `app-admin-users-link` y `profile-admin-users-link`, y no regresión de flujos existentes.
- **Comandos de calidad**: `npm test`, `npm run build` (`tsc && vite build`), `openspec validate "npf-web-core-manager-npf-20-2" --strict`.
