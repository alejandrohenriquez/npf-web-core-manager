# Tasks — `npf-web-core-manager-npf-20-2` (`NPF-20.2`)

> **Historia padre**: `NPF-20` (`NPF-E1` — Módulo Local de Autenticación, Usuarios y RBAC)
> **Dependencias y decisiones resueltas**:
> - Preguntas Abiertas aplicadas: `9d87d3f8-484e-4adc-b734-76de8c815d38` (`create_placeholder_and_update` — `[A4]`) y `d4eee49a-3234-4fe6-b5c6-44bc532c0318` (`readonly_memberships_default_true`).
> - Contrato backend `NPF-20.1` (`npf-svc-core-manager`) **`ARCHIVED`** y disponible para verificación E2E.

## 1. Alineación de Diseño Google Stitch y Documentación Canónica (`[A4]`)
- [x] 1.1 Crear placeholder en Stitch para `/change-password` y subir su HTML final
  > Decisión aprobada `9d87d3f8-484e-4adc-b734-76de8c815d38` (`create_placeholder_and_update`): crear la pantalla placeholder *Cambio Obligatorio de Contraseña - NP Factory* en `projects/17060361252442863318`, registrar su ID exacto en `design.md` y subir su HTML final con `data-container="force-password-change-*"` vía `stitch:update_screen`.
- [x] 1.2 Actualizar HTML de `node_15332548888967770983` y `node_7893429095460676738` vía `stitch:update_screen`
  > Alinear *Gestión de Usuarios Locales y Roles - NP Factory* con el contrato real (`email`, `password`, `must_change_password`, `is_active`, `is_system_admin`, diálogo de reset, sin datos simulados de sesiones) y añadir atributos `data-container` faltantes en *Inicio de Sesión Local - NP Factory*, verificando metadata completa tras la carga (`stitch-v2-workflow`).
- [x] 1.3 Actualizar `npf-doc-technical-design/docs/05-frontend-web.md` (§5.1 y §5.2)
  > Documentar la nueva pantalla/estado de `/change-password`, actualizar el estado de `/admin/users` y registrar todos los `data-container` en `kebab-case` (`app-admin-users-link`, `profile-admin-users-link`, `force-password-change-*`, `users-*`).

## 2. Tipos, Servicios HTTP y Estado de Autenticación (`[A1]`, `[A3]`, `[S1]`)
- [x] 2.1 Extender `src/types/index.ts` con tipos de usuarios administrativos y `must_change_password`
  > Añadir `must_change_password?: boolean` en `AuthUserSummary` y `UserProfileResponse`, más `PaginatedResponse<T>`, `UserResponse`, `ListUsersParams`, `AdminUserCreateRequest` (con `must_change_password?: boolean`, default backend `false`), `AdminUserUpdateRequest`, `AdminResetPasswordRequest` y `AdminResetPasswordResponse` (con `must_change_password: boolean` obligatorio, alineado a `NPF-20.1`).
- [x] 2.2 Preservar `must_change_password` en `src/services/authStorage.ts` y `AuthContext.tsx`
  > Actualizar `pickAuthUserSummary` para conservar `must_change_password` booleano sin romper sesiones previas donde pueda omitirse, y sincronizar el flag desde `GET /api/v1/users/me` en `useUserProfileQuery` / `ProfileView`.
- [x] 2.3 Extender `src/services/usersService.ts` con métodos administrativos
  > Implementar `listUsers`, `getUser`, `createUser`, `updateUser` y `resetUserPassword` sobre `apiClient.request` (`GET/POST /api/v1/users`, `GET/PATCH /api/v1/users/{user_id}`, `POST /api/v1/users/{user_id}/reset-password`).
- [x] 2.4 Crear `src/hooks/useAdminUsersQuery.ts`
  > Definir `useAdminUsersQuery(params, enabled)`, `useAdminActiveUsersCountQuery(enabled)` (solo KPI real `is_active=true&limit=1`), `useCreateLocalUserMutation`, `useUpdateLocalUserMutation` y `useResetUserPasswordMutation` invalidando `['admin', 'users']`.

## 3. Flujo Obligatorio de Cambio de Contraseña (`/change-password`) (`[S1]`, `[S2]`, `[A4]`)
- [x] 3.1 Crear `src/modules/auth/ForcePasswordChangeView.tsx` fiel al diseño Stitch aprobado
  > Implementar contenedor `force-password-change-view` con banner informativo, `force-password-change-error-banner`, formulario `force-password-change-form` (`current_password`, `new_password >= 12`, `confirm_password`, validación `new_password !== current_password`, toggles `Mostrar`/`Ocultar`), envío a `POST /api/v1/auth/change-password` (sin persistir contraseñas en claro, manejando `401 INVALID_CREDENTIALS` y `422 VALIDATION_ERROR` sin logout), limpieza de `must_change_password=false`, invalidación de perfil/sesiones y navegación al destino seguro o `/`.
- [x] 3.2 Actualizar guardas de ruta y navegación en `RequireAuth.tsx`, `RedirectIfAuthenticated.tsx`, `LoginView.tsx` y `App.tsx`
  > Redirigir a `/change-password` cuando `Boolean(user?.must_change_password)` sea `true` tras login, recarga o acceso directo a rutas privadas (`/`, `/profile`, `/admin/users`, `/questions`, `/projects/*`), preservando el destino seguro; redirigir a `/` si el usuario ya no tiene cambio pendiente y accede a `/change-password`.
- [x] 3.3 Extender `src/components/layout/Header.tsx` para modo `forcePasswordChange` y enlace admin
  > Ocultar `app-nav` y chip de perfil durante `forcePasswordChange` manteniendo `app-backend-status` y `app-logout-button`; en modo autenticado normal, mostrar `app-admin-users-link` (`/admin/users`) solo si `user.is_system_admin === true`.

## 4. Vista Administrativa de Usuarios Locales (`/admin/users`) (`[A4]`, `[S1]`, `[S2]`)
- [x] 4.1 Implementar `src/modules/users/passwordGenerator.ts`
  > Generador local CSPRNG (`crypto.getRandomValues`, `>= 16` caracteres con mezcla de clases) para contraseña temporal sin logging ni persistencia.
- [x] 4.2 Implementar `src/modules/users/CreateUserPanel.tsx` (`users-create-panel`, `users-create-form`)
  > Formulario colapsable alineado a `node_15332548888967770983` con todos los campos de `AdminUserCreateRequest`, validación `>= 12`, confirmación, generador opcional, `is_system_admin`, `must_change_password` marcado por defecto (`true`) y enviado explícitamente en `POST /api/v1/users` (`d4eee49a-3234-4fe6-b5c6-44bc532c0318`; default backend `false`), limpieza de contraseñas tras éxito y manejo de `409 USER_ALREADY_EXISTS` / `422`.
- [x] 4.3 Implementar `src/modules/users/EditUserDialog.tsx` (`users-edit-dialog`)
  > Edición de `full_name`, `email`, `primary_role`, `timezone` e `is_system_admin` vía `PATCH /api/v1/users/{user_id}` con manejo de `409 USER_ALREADY_EXISTS` y `409 LAST_SYSTEM_ADMIN_REQUIRED`.
- [x] 4.4 Implementar `src/modules/users/ResetPasswordDialog.tsx` (`users-reset-password-dialog`)
  > Modal para `POST /api/v1/users/{user_id}/reset-password` con `new_password >= 12`, confirmación, toggles `Mostrar`/`Ocultar`, generador CSPRNG + copiar, checkbox `must_change_password` marcado por defecto (`true`), limpieza inmediata al éxito/cierre y feedback con `revoked_sessions_count` y el booleano obligatorio `must_change_password` de `AdminResetPasswordResponse`.
- [x] 4.5 Implementar `src/modules/users/DeactivateUserDialog.tsx` (`users-status-confirm-dialog`) y `UsersAdminView.tsx` (`users-admin-view`)
  > Guard fail-closed `users-admin-forbidden` para no-admin (sin llamadas API), KPIs reales, filtros (`q`, `is_active`), tabla paginada con badges `Activa`/`Inactiva`, `Cambio pendiente` (`must_change_password`), `Admin` y `project_memberships` solo lectura sin controles CRUD (`d4eee49a-3234-4fe6-b5c6-44bc532c0318`), acciones `Editar`, `Clave`, `Desactivar`/`Activar` (bloqueando auto-desactivación y manejando `409 CANNOT_DEACTIVATE_SELF` / `LAST_SYSTEM_ADMIN_REQUIRED`), y estados `loading`/`empty`/`error`.
- [x] 4.6 Registrar ruta `/admin/users` en `App.tsx` y añadir `profile-admin-users-link` en `ProfileView.tsx`
  > Enlazar `"Administrar usuarios"` en el encabezado de `/profile` únicamente cuando `profile.is_system_admin === true`.

## 5. Pruebas Automatizadas y Verificación de Calidad (`[Q3]`)
- [x] 5.1 Añadir pruebas unitarias para `authStorage`, `usersService` y `passwordGenerator`
  > Cubrir persistencia/actualización de `must_change_password`, serialización de filtros/paginación y contratos HTTP de `usersService`, y garantías de longitud/entropía CSPRNG del generador.
- [x] 5.2 Añadir pruebas de componente `ForcePasswordChangeView.test.tsx`
  > Verificar validación `>= 12`, coincidencia de confirmación, rechazo de `new_password === current_password` (validación cliente y `422 VALIDATION_ERROR` sin logout), toggles de visibilidad, error `401 INVALID_CREDENTIALS` sin logout, y éxito limpiando `must_change_password` + inputs + redirección al destino seguro.
- [x] 5.3 Añadir pruebas de componente `UsersAdminView.test.tsx`
  > Cubrir bloqueo fail-closed para no-admin sin llamadas fetch, listado paginado y filtros, `project_memberships` en solo lectura sin controles CRUD, creación con `must_change_password` marcado por defecto (`true`, enviado explícito) y `409`, edición con `LAST_SYSTEM_ADMIN_REQUIRED`, reset de contraseña con `must_change_password` marcado por defecto (`true`), `revoked_sessions_count`, lectura de `AdminResetPasswordResponse.must_change_password` y generador, desactivación/reactivación con confirmación y bloqueo de auto-desactivación, y estados `loading`/`empty`/`error`.
- [x] 5.4 Ampliar pruebas de enrutamiento e integración (`AuthRouting.test.tsx`, `LoginView.test.tsx`, `AppAuthIntegration.test.tsx`, `ProfileView.test.tsx`)
  > Cubrir login con `must_change_password=true`, recarga de sesión bloqueada, logout desde `/change-password`, visibilidad condicional de `app-admin-users-link` y `profile-admin-users-link`, y sincronización del flag desde `/users/me`.
- [x] 5.5 Ejecutar `npm test`, `npm run build` (`tsc && vite build`) y `openspec validate "npf-web-core-manager-npf-20-2" --strict`
  > Confirmar 0 errores de TypeScript, suite Vitest en verde, build de producción limpio y validación OpenSpec estricta aprobada.
