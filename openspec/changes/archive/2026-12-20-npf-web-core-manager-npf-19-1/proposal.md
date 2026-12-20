# Proposal

> **Historia padre**: `NPF-19` (`NPF-E1` — Módulo Local de Autenticación, Usuarios y RBAC)
> **Change**: `NPF-19.1` (`npf-web-core-manager`)
> **Dependencias cerradas**: `NPF-2` / `NPF-2.1` (`npf-svc-core-manager`: perfil, preferencias y sesiones locales), `NPF-3` / `NPF-3.1` (`npf-svc-core-manager`: membresías y RBAC por proyecto) y `NPF-18` / `NPF-18.1` (`npf-web-core-manager`: login local y guarda de sesión)
> **Referencias de diseño**: `npf-doc-technical-design/docs/05-frontend-web.md` (§3.6, §5), contratos vivos en `npf-svc-core-manager/app/{auth_api,users_api,memberships_api,auth,users,schemas}.py`, pantalla Stitch `Perfil de Usuario - OpenData` (`node_7341083901830278410`) y pantalla Stitch `Configuración del Proyecto - OD` (`node_3813525605763018188`).
> **Constitución**: El proyecto `NPF` aún no tiene una Constitución indexada (`CONSTITUTION.md`); no existen reglas `[D*]`/`[A*]` aplicables todavía.

## Why

El backend `npf-svc-core-manager` ya expone el perfil de usuario autenticado (`GET/PATCH /api/v1/users/me`), el cambio de contraseña local con política de 12 caracteres (`POST /api/v1/auth/change-password`), las membresías por proyecto (`project_memberships`) y la revisión/revocación de sesiones activas (`GET /api/v1/users/me/sessions`, `DELETE /api/v1/users/me/sessions/{session_id}`), mientras que `npf-web-core-manager` solo dispone de `/login` y cierre de sesión desde el `Header` (`NPF-18.1`). Los usuarios necesitan una vista de Perfil de Usuario (`/profile`) para gestionar sus datos, preferencias de notificación, contraseña local, proyectos asignados y sesiones activas sin depender de OAuth externo.

## What Changes

- Incorporar la ruta privada `/profile` (protegida por `RequireAuth`) y enlazar el chip del usuario autenticado en `src/components/layout/Header.tsx` hacia `/profile`, manteniendo separado el botón **Cerrar sesión**.
- Implementar `ProfileView` (`src/modules/profile/ProfileView.tsx`) alineada al layout y sistema visual de `npf-web-core-manager` y al diseño Stitch `node_7341083901830278410`, organizada en secciones claras con atributos `data-container`:
  - **Datos de la Cuenta**: visualización de `username` (solo lectura) y rol global si aplica (`is_system_admin`), y edición de `full_name`, `email`, `primary_role` y `timezone` contra `GET/PATCH /api/v1/users/me` con feedback visual de guardado y manejo de errores (`409 USER_ALREADY_EXISTS`, `422`, red).
  - **Preferencias de Notificación**: toggles/checkboxes para `notify_blocking_questions` y `confirm_on_design_approval` persistidos junto con el formulario de perfil mediante `PATCH /api/v1/users/me` y feedback visual de guardado.
  - **Autenticación Local & Seguridad**: muestra la cuenta local activa (`<username> · Sesión local`, sin referencias a GitHub OAuth ni proveedores externos) y un formulario **independiente** de cambio de contraseña (contraseña actual, nueva contraseña con validación en vivo `>= 12` caracteres y confirmación, toggles `Mostrar`/`Ocultar`) con botón dedicado **Actualizar contraseña** conectado a `POST /api/v1/auth/change-password` y feedback independiente.
  - **Proyectos Asignados**: listado de `project_memberships` devueltos por `GET /api/v1/users/me` con clave, nombre, estado, etiqueta de rol (`Owner`, `Arquitecto`, `Desarrollador`, `Lector`), enlace al cockpit `/projects/:projectKey` y estado vacío cuando el usuario no tiene membresías.
  - **Sesiones Activas y Cierre de Sesión**: revisión de sesiones desde `GET /api/v1/users/me/sessions` (diferenciando la sesión actual `is_current` y persistencia `remember_me`), revocación de otras sesiones activas vía `DELETE /api/v1/users/me/sessions/{session_id}` y cierre de la sesión actual vía `POST /api/v1/auth/logout`.
- Extender `src/services/apiClient.ts` para no disparar refresco de tokens ni cierre forzado de sesión cuando `POST /api/v1/auth/change-password` responda HTTP `401` con `code: "INVALID_CREDENTIALS"` (contraseña actual incorrecta).
- Añadir `src/services/usersService.ts`, `changePassword` en `src/services/authService.ts`, hooks TanStack Query para perfil/sesiones y el helper `updateUser` en `AuthContext` / `authStorage` para mantener sincronizados nombre y correo en el `Header`.
- Ampliar la suite de pruebas automatizadas (`Vitest` + React Testing Library) cubriendo los flujos de perfil, preferencias, cambio de contraseña independiente, proyectos asignados, sesiones activas, `401 INVALID_CREDENTIALS` en `change-password` y navegación protegida a `/profile`.

### Decisión Aplicada (Criterio 4 de `NPF-19` — Etiqueta GitHub PAT Diferida)

El cuarto criterio de aceptación de `NPF-19` solicita: *"Incluye ajuste de etiqueta en Configuración del Proyecto para mostrar «Personal Access Token (GitHub PAT)» en lugar de «(GitHub App)»"*. Al verificar el estado real del repositorio y del diseño:
- `npf-web-core-manager` **no tiene todavía** ninguna pantalla ni ruta de Configuración del Proyecto (`/projects/:projectKey/settings`), ni contiene la cadena `GitHub App` en `src/` o `public/`.
- El backend `NPF-10.1` (`project_settings`) permanece en fase `BLOCKED` con preguntas abiertas, por lo que aún no existe `GET/PATCH /api/v1/projects/{project_ref}/settings`.
- En Stitch (`Configuración del Proyecto - OD`, `node_3813525605763018188`), la etiqueta actual ya dice `"Personal Access Token (sincronización de repositorios)"` y no `"(GitHub App)"`.

**Resolución aplicada (`c192cef0-2b6d-4f65-bdb0-428d5b0b7239` — `defer_to_settings_story`)**: Se difiere el ajuste de etiqueta `(GitHub App)` → `Personal Access Token (GitHub PAT)` a la historia/change de **Configuración del Proyecto** (`NPF-10` / UI Settings), una vez que dicha vista exista en `npf-web-core-manager`. No se crea vista stub ni se realizan ediciones en Stitch dentro de `NPF-19.1`.

## Capabilities

### New Capabilities
- `local-user-profile`: Vista privada `/profile` para consultar y editar datos de cuenta y preferencias de notificación, cambiar la contraseña local de forma independiente con política de 12 caracteres, listar proyectos asignados con su rol, revisar/revocar sesiones activas y cerrar la sesión local actual.

### Modified Capabilities
- `local-web-authentication`: Exención de `401 INVALID_CREDENTIALS` en `POST /api/v1/auth/change-password` dentro del interceptor HTTP para no refrescar ni cerrar la sesión activa ante contraseña actual incorrecta, y acceso a `/profile` desde la sesión de usuario en el `Header` bajo `RequireAuth`.

## Impact

- **Frontend (`npf-web-core-manager`)**: `src/types/index.ts`, `src/services/apiClient.ts`, `src/services/authService.ts`, `src/services/authStorage.ts`, nuevo `src/services/usersService.ts`, `src/modules/auth/AuthContext.tsx`, `src/components/layout/Header.tsx`, nuevo `src/modules/profile/ProfileView.tsx`, nuevos hooks en `src/hooks/useUserProfileQuery.ts`, `src/App.tsx` y pruebas unitarias/integración bajo `src/**/__tests__/`.
- **Backend (`npf-svc-core-manager`)**: Sin cambios requeridos. Consume `GET/PATCH /api/v1/users/me`, `GET /api/v1/users/me/sessions`, `DELETE /api/v1/users/me/sessions/{session_id}`, `POST /api/v1/auth/change-password` y `POST /api/v1/auth/logout`.
- **Archivos preservados**: No se modifican `public/favicon.ico` ni `public/favicon.png`.
- **Non-goals**: Gestión administrativa de usuarios (`/admin/users` y botón `"Administrar usuarios"` del mockup Stitch, cubiertos en `NPF-20.2`), flujo `must_change_password` (`NPF-20`), construcción de la vista de Configuración del Proyecto y el ajuste de etiqueta `«Personal Access Token (GitHub PAT)»` del criterio 4 de `NPF-19` (diferido por decisión `c192cef0-2b6d-4f65-bdb0-428d5b0b7239` / `defer_to_settings_story` a la historia de Configuración del Proyecto / `NPF-10`), ni cambios en `npf-svc-core-manager`.
