# Tasks — npf-web-core-manager-npf-19-1 (`NPF-19.1`)

> **Nota**: La pregunta abierta `c192cef0-2b6d-4f65-bdb0-428d5b0b7239` para el Criterio 4 de `NPF-19` fue resuelta con `defer_to_settings_story`: el ajuste de etiqueta `(GitHub App)` → `Personal Access Token (GitHub PAT)` se difiere a la historia/change de Configuración del Proyecto (`NPF-10` / UI Settings). Estas tareas cubren exclusivamente `/profile` y la exención en `apiClient.ts`. No modificar `public/favicon.ico` ni `public/favicon.png`.

## 1. Tipos, Cliente HTTP y Servicios

- [x] 1.1 Ampliar tipos TypeScript de perfil, membresías, sesiones y cambio de contraseña en `src/types/index.ts`
  > Añadir `ProjectRole`, `UserProjectMembershipSummary`, `UserProfileResponse`, `UserProfileUpdateRequest`, `UserSessionResponse`, `ChangePasswordRequest` y `ChangePasswordResponse` alineados 1:1 con `npf-svc-core-manager/app/schemas.py`, más campos opcionales `notify_blocking_questions` y `confirm_on_design_approval` en `AuthUserSummary`.
- [x] 1.2 Eximir `401 INVALID_CREDENTIALS` en `POST /api/v1/auth/change-password` dentro de `src/services/apiClient.ts`
  > Inspeccionar `response.clone()` solo en `auth/change-password` ante HTTP `401`: propagar `ApiError` directamente si `code === 'INVALID_CREDENTIALS'` (sin refrescar ni cerrar sesión), manteniendo el refresco *single-flight* si `code === 'UNAUTHORIZED'`. Cubrir ambos escenarios con tests en `src/services/__tests__/apiClient.test.ts`.
- [x] 1.3 Implementar `src/services/usersService.ts`, añadir `changePassword` en `src/services/authService.ts` y crear `src/hooks/useUserProfileQuery.ts`
  > Conectar `GET/PATCH /api/v1/users/me`, `GET /api/v1/users/me/sessions`, `DELETE /api/v1/users/me/sessions/{session_id}` y `POST /api/v1/auth/change-password`; configurar queries y mutaciones de TanStack Query con invalidación de `['users', 'me']` y `['users', 'me', 'sessions']`. Validar con pruebas unitarias de API mockeada en `src/services/__tests__/usersService.test.ts`.
- [x] 1.4 Añadir actualización parcial de usuario en `src/services/authStorage.ts` y `src/modules/auth/AuthContext.tsx`
  > Exponer `authStorage.updateUser()` y `AuthContext.updateUser()` preservando tokens, expiraciones y tier `remember_me` (`localStorage` vs `sessionStorage`), con pruebas unitarias en `src/services/__tests__/authStorage.test.ts`.

## 2. Vista de Perfil de Usuario y Navegación

- [x] 2.1 Construir `src/modules/profile/ProfileView.tsx` con secciones de cuenta, preferencias, seguridad/contraseña independiente, proyectos asignados, sesiones activas y cierre de sesión
  > Implementar los atributos `data-container` definidos en `design.md`: formulario `profile-account-form` (`username` solo lectura; `full_name`, `email`, `primary_role` editable, `timezone` preservando valor del backend; `notify_blocking_questions`, `confirm_on_design_approval`; manejo de `409 USER_ALREADY_EXISTS` / `422` y sincronización con `Header`), formulario independiente `profile-password-form` (`<username> · Sesión local` sin OAuth, validación en vivo `>= 12` caracteres y confirmación, toggles `Mostrar`/`Ocultar`, feedback y errores independientes, limpieza e invalidación de sesiones en éxito), `profile-projects-card` (roles localizados, enlace a `/projects/:projectKey` y estado vacío), `profile-sessions-card` (`is_current`, `remember_me`, fechas en zona horaria, `"Revocar"` en sesiones no actuales y manejo de `404 SESSION_NOT_FOUND`), y `profile-logout-card` (`AuthContext.logout()`).
- [x] 2.2 Registrar la ruta protegida `/profile` en `src/App.tsx` y enlazar el chip de usuario en `src/components/layout/Header.tsx`
  > Envolver `/profile` con `RequireAuth` y convertir el chip de identidad dentro de `app-user-session` en `<Link to="/profile" data-container="app-profile-link">` manteniendo separado `app-logout-button`.

## 3. Pruebas Automatizadas y Verificación Final

- [x] 3.1 Añadir pruebas de integración para `/profile` y navegación protegida en `src/modules/profile/__tests__/ProfileView.test.tsx` y `src/modules/auth/__tests__/AuthRouting.test.tsx`
  > Cubrir redirección de `/profile` sin sesión, navegación desde el chip del `Header`, carga y guardado de perfil y preferencias con sincronización del `Header`, errores `409`/`422`, validación en vivo de contraseña (`>= 12` caracteres y confirmación), `401 INVALID_CREDENTIALS` sin pérdida de sesión ni de ediciones en perfil, éxito de cambio de contraseña limpiando campos y refrescando sesiones, proyectos asignados (roles + estado vacío), revocación de sesión remota (`204` y `404`) y cierre de sesión actual (`POST /api/v1/auth/logout`).
- [x] 3.2 Ejecutar `npm test` y `npm run build` en `npf-web-core-manager` y confirmar ausencia de cambios en `public/favicon.{ico,png}`
  > Verificar 100% de tests en verde y build TypeScript/Vite sin errores.
