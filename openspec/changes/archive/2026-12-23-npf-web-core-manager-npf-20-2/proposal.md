# Proposal — `npf-web-core-manager-npf-20-2` (`NPF-20.2`)

> **Historia padre**: `NPF-20` (`NPF-E1` — Módulo Local de Autenticación, Usuarios y RBAC)
> **Change**: `NPF-20.2` (`npf-web-core-manager`)
> **Dependencia transversal**: `NPF-20.1` (`npf-svc-core-manager`, **`ARCHIVED`**) — columna `users.must_change_password: bool`, `POST /api/v1/users` acepta `must_change_password: bool` (default backend `false`; UI envía explícito `true` por defecto), `POST /api/v1/users/{user_id}/reset-password` acepta `must_change_password: bool = true` y `AdminResetPasswordResponse` siempre devuelve `must_change_password: bool`, exposición en login / refresh / `/users/me` / endpoints admin, y `POST /api/v1/auth/change-password` rechaza `new_password == current_password` con HTTP `422 VALIDATION_ERROR` cuando `must_change_password=true` y limpia la bandera en la misma transacción
> **Dependencias cerradas**: `NPF-2` (`NPF-2.1` API de usuarios/sesiones/reset) y `NPF-18` (`NPF-18.1` vista `/login` y guarda de sesión); se apoya también en `NPF-19.1` (`/profile` y exención `401 INVALID_CREDENTIALS` en `change-password`) y `NPF-3.1` (`project_memberships`)
> **Constitución (`NPF` v1.1.0, `SHA-256: 0a66674ac4e6`)**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q2]`, `[Q3]`, `[Q4]`
> **Proyecto Google Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2 / REMIX`), Design System `node_assets_71a0c435e9a5496e9bed785e3e1c3a6a` (`assets/canvas_node_node_assets_71a0c435e9a5496e9bed785e3e1c3a6a`)
> **Pantallas Stitch referenciadas**:
> - `node_15332548888967770983` — *Gestión de Usuarios Locales y Roles - NP Factory* (`/admin/users`, `data-container="users-admin-view"`)
> - `node_7893429095460676738` — *Inicio de Sesión Local - NP Factory* (`/login`, `data-container="login-view"`)
> - **`node_7893429095460676738`** — *Inicio de Sesión Local - NP Factory* (`/login` y referencia vinculada de `/change-password` por decisión explícita del usuario ante la restricción de `DESIGN_V2 / REMIX`; borrador dedicado `force-password-change.html` conservado para carga opcional futura cuando exista nodo propio)

## Why

NP Factory opera con autenticación 100% local sin SMTP ni proveedores OAuth externos. Aunque `npf-svc-core-manager` ya dispone de los endpoints administrativos de gestión de usuarios locales (`GET/POST/PATCH /api/v1/users*` y `POST /api/v1/users/{user_id}/reset-password` de `NPF-2.1`), la consola web `npf-web-core-manager` carece todavía de:

1. Una interfaz administrativa (`/admin/users`) para que los **Administradores del Sistema** (`is_system_admin=true`) listen usuarios locales, creen cuentas, editen metadatos/privilegios, desactiven/reactiven cuentas y ejecuten el restablecimiento de contraseña local.
2. Un flujo obligatorio de cambio de contraseña en primer ingreso (o tras reset administrativo) cuando el servidor devuelve `must_change_password=true`, que impida acceder al Dashboard y al resto de las vistas privadas hasta que el usuario defina una nueva contraseña (`>= 12` caracteres).

## What Changes

- **Vista administrativa `/admin/users` (`UsersAdminView`, `src/modules/users/`)**:
  - Protegida por `RequireAuth` y validación fail-closed de `is_system_admin=true` (`[S2]`); los usuarios sin privilegio global ven un estado explícito de acceso restringido (`users-admin-forbidden`) y no disparan llamadas administrativas.
  - Basada visualmente en `node_15332548888967770983` (*Gestión de Usuarios Locales y Roles - NP Factory*), reconciliando las brechas detectadas frente al contrato real de `npf-svc-core-manager`:
    - Listado paginado (`PaginatedResponse[UserResponse]` per `[A3]`) con búsqueda por `q` (`username`/`email`/`full_name`), filtro `is_active`, estados `loading`/`empty`/`error` y acción de recarga.
    - Indicadores reales de estado de cuenta (`Activa` / `Inactiva`) y bandera `Cambio pendiente` (`must_change_password=true`), más `Administrador del Sistema` (`is_system_admin`) y chips de solo lectura de `project_memberships` (decisión `d4eee49a-3234-4fe6-b5c6-44bc532c0318`: `readonly_memberships_default_true`).
    - Panel colapsable de creación (`POST /api/v1/users`) con todos los campos requeridos por `AdminUserCreateRequest` (`username`, `email`, `full_name`, `primary_role`, `timezone`, `password >= 12` con confirmación, `is_system_admin`, `must_change_password` marcado por defecto en `true` y enviado explícitamente, dado que el default backend en `NPF-20.1` es `false`).
    - Diálogo de edición de metadatos y privilegio global (`PATCH /api/v1/users/{user_id}`), contemplando `409 USER_ALREADY_EXISTS` y `409 LAST_SYSTEM_ADMIN_REQUIRED`.
    - Diálogo de restablecimiento de contraseña local (`POST /api/v1/users/{user_id}/reset-password`) con campo `new_password` (`>= 12` caracteres), confirmación, toggle `Mostrar`/`Ocultar`, generador local opcional CSPRNG (`crypto.getRandomValues` + copiar al portapapeles sin persistir ni loguear `[S1]`), y checkbox `must_change_password` marcado por defecto (`true`). Muestra `revoked_sessions_count` y confirma el valor `must_change_password: bool` devuelto siempre por `AdminResetPasswordResponse`.
    - Desactivación/reactivación de cuentas (`PATCH /api/v1/users/{user_id}` con `{ is_active }`) con confirmación al desactivar (advirtiendo revocación de sesiones activas) y bloqueo de auto-desactivación (`CANNOT_DEACTIVATE_SELF`) o eliminación del último administrador activo (`LAST_SYSTEM_ADMIN_REQUIRED`).
  - Puntos de entrada visibles exclusivamente para `is_system_admin=true`: enlace `"Usuarios"` en `Header.tsx` (`app-admin-users-link`) y acción `"Administrar usuarios"` en `ProfileView.tsx` (`profile-admin-users-link`, diferida desde `NPF-19.1`).
- **Flujo obligatorio `/change-password` (`ForcePasswordChangeView`, `src/modules/auth/`)**:
  - Guarda de rutas en `RequireAuth` y `RedirectIfAuthenticated` que redirige a `/change-password` (preservando la ruta de retorno validada) siempre que `user.must_change_password === true` — tanto tras `POST /api/v1/auth/login` como al recargar el navegador con una sesión persistida en `localStorage`/`sessionStorage`.
  - Cabecera minimalista (`Header` en modo `forcePasswordChange`: sin enlaces de navegación privada, manteniendo el chip de host backend y el botón `"Cerrar sesión"` para permitir abandonar la sesión sin cambiar la clave).
  - Formulario alineado visualmente con `node_7893429095460676738` (*Inicio de Sesión Local - NP Factory*), solicitando explícitamente contraseña temporal/actual, nueva contraseña (`>= 12` caracteres) y confirmación con toggles `Mostrar`/`Ocultar`, sin almacenar jamás contraseñas en claro en estado persistente ni `storage` (`[S1]`).
  - Envío a `POST /api/v1/auth/change-password` (reutilizando la exención de `apiClient.ts` ante `401 INVALID_CREDENTIALS`), con validación cliente que rechaza `new_password === current_password` y manejo defensivo de `422 VALIDATION_ERROR` alineado a `NPF-20.1`; al responder `200 OK`, limpia `must_change_password=false` en `AuthContext` y `authStorage`, invalida `['users', 'me']` y `['users', 'me', 'sessions']`, y navega al destino seguro previo o `/`.
  - Sincronización de `must_change_password` en `AuthContext.updateUser` / `authStorage.updateUser` (conservando compatibilidad opcional con sesiones/tests previos donde la propiedad pueda omitirse).
- **Alineación Stitch (`[A4]`) y documentación viva**:
  - Por decisión explícita del usuario durante la ejecución de `NPF-20.2` (ante la restricción de `DESIGN_V2 / REMIX`, donde `stitch:generate_screen_from_text` retorna `Precondition check failed.`, el CLI `stitch` carece de `STITCH_API_KEY` y el MCP no expone `create_screen`), `/change-password` (`ForcePasswordChangeView`) queda vinculada a la pantalla existente **`node_7893429095460676738`** (*Inicio de Sesión Local - NP Factory*) ya actualizada vía `stitch:update_screen`, mientras **`node_15332548888967770983`** (/admin/users) quedó actualizada vía `stitch:update_screen`. El borrador HTML dedicado `force-password-change.html` se conserva listo para carga opcional futura cuando exista un nodo dedicado en Stitch.
  - Se incluyen tareas explícitas para actualizar el mapa de pantallas (§5.1) y contenedores `data-container` (§5.2) en `npf-doc-technical-design/docs/05-frontend-web.md`.

### Non-goals

- Cambios en `npf-svc-core-manager` (cubiertos por `NPF-20.1`, incluyendo migración SQL numerada e idempotente `[S3]`).
- Recuperación de contraseña por correo/SMTP o proveedores OAuth externos.
- Gestión CRUD de membresías por proyecto (`POST/PATCH/DELETE /api/v1/projects/{ref}/members`) dentro de `/admin/users` (se muestran `project_memberships` en solo lectura por decisión confirmada `d4eee49a-3234-4fe6-b5c6-44bc532c0318`: `readonly_memberships_default_true`).
- Inspección o revocación granular de sesiones de terceros (el backend `GET /api/v1/users` no expone `active_sessions_count`; la desactivación o el reset de contraseña ya revocan sesiones activas en servidor).

## Capabilities

### New Capabilities
- `local-users-admin`: Vista administrativa `/admin/users` exclusiva de `is_system_admin` para listar/filtrar/paginar usuarios locales, crear cuentas con `must_change_password`, editar metadatos/privilegio global, desactivar/reactivar cuentas (con protecciones `409`) y ejecutar restablecimiento local de contraseña.

### Modified Capabilities
- `local-web-authentication`: Enrutamiento obligatorio hacia `/change-password` cuando `user.must_change_password === true` (tras login y en recargas), nueva vista `ForcePasswordChangeView`, limpieza de la bandera tras `POST /api/v1/auth/change-password`, y enlace administrativo condicional en `Header`.
- `local-user-profile`: Enlace `"Administrar usuarios"` visible únicamente cuando `is_system_admin=true` y sincronización de `must_change_password` en la sesión desde `GET /api/v1/users/me`.

## Impact

- **Frontend (`npf-web-core-manager`)**: `src/types/index.ts`, `src/services/authStorage.ts`, `src/services/usersService.ts`, nuevo `src/hooks/useAdminUsersQuery.ts`, `src/modules/auth/{AuthContext,LoginView,RequireAuth,RedirectIfAuthenticated}.tsx`, nuevo `src/modules/auth/ForcePasswordChangeView.tsx`, nuevos componentes en `src/modules/users/`, `src/components/layout/Header.tsx`, `src/modules/profile/ProfileView.tsx`, `src/App.tsx`, y pruebas Vitest/RTL bajo `src/**/__tests__/`.
- **Google Stitch & Documentación**: `projects/17060361252442863318` (`node_15332548888967770983`, `node_7893429095460676738` y nuevo screen de `/change-password`) y `npf-doc-technical-design/docs/05-frontend-web.md` (§5.1 y §5.2).
- **Dependencia externa**: `NPF-20.1` en `npf-svc-core-manager` ya está **`ARCHIVED`** con el contrato `must_change_password` disponible para verificación E2E.
- **Riesgos y mitigación**:
  - *Alineación `[A4]` en `DESIGN_V2 / REMIX`*: resuelta por decisión `9d87d3f8-484e-4adc-b734-76de8c815d38` (`create_placeholder_and_update`); ejecutar la creación del placeholder `/change-password` y la actualización de `node_15332548888967770983` y `node_7893429095460676738` en las tareas `1.1` y `1.2` antes de cerrar la implementación.
  - *Divergencia mockup vs backend*: documentada explícitamente en `design.md` (sin datos simulados de sesiones activas ni roles inventados; uso de `is_active`, `must_change_password`, `is_system_admin`, `primary_role` y `project_memberships` reales).
  - *Seguridad `[S1]`/`[S2]`*: ninguna contraseña se persiste en storage; `/admin/users` es fail-closed en cliente y protegido por `require_system_admin` en backend.
