# Proposal

> **Historia padre**: `NPF-18` (`NPF-E1` — Módulo Local de Autenticación, Usuarios y RBAC)
> **Change**: `NPF-18.1` (`npf-web-core-manager`)
> **Dependencia cerrada**: `NPF-1` / `NPF-1.1` (`npf-svc-core-manager`: `add-local-authentication`)
> **Referencias de diseño**: `npf-doc-technical-design/docs/01-arquitectura.md` (§4.1), `docs/03-backend-api.md` (§4.6), `docs/05-frontend-web.md` (§5) y pantalla Stitch `Inicio de Sesión Local - NP Factory` (`node_7893429095460676738`).

## Why

El backend `npf-svc-core-manager` ya implementa autenticación local propia con Argon2id y sesiones opacas persistidas (`NPF-1.1`), pero `npf-web-core-manager` aún carece de vista de inicio de sesión, manejo de tokens locales, interceptor HTTP y protección de rutas privadas. Sin esta capacidad en la consola web no es posible activar `NPF_AUTH_ENABLED=true` en el despliegue ni ofrecer un acceso autenticado 100% local libre de proveedores OAuth externos.

## What Changes

- Implementar la vista pública `/login` alineada al diseño de Stitch **Inicio de Sesión Local - NP Factory**, usando los componentes y paleta Tailwind/Lucide existentes de `npf-web-core-manager` junto con atributos `data-container` normalizados:
  - Cabecera minimalista de marca (`NP Factory · CORE MANAGER`) con indicador de host backend y sin enlaces de navegación privada.
  - Formulario con campo unificado **Usuario o correo electrónico**, campo **Contraseña** con toggle **Mostrar** / **Ocultar**, enlace **¿Olvidaste tu contraseña?** con aviso inline de restablecimiento por administrador, checkbox **Recordar sesión** (`remember_me`), banner de error inline para credenciales inválidas (`401`) o cuenta desactivada (`403`), estado *loading*/deshabilitado en el botón **Entrar al Dashboard** y nota inferior de sesión emitida localmente sin OAuth externo.
- Incorporar el servicio `authService` y el proveedor de estado `AuthProvider` / `useAuth` conectados a `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh` y `POST /api/v1/auth/logout`, persistiendo tokens y resumen de usuario en `localStorage` cuando `remember_me=true` y en `sessionStorage` cuando `remember_me=false`.
- Actualizar `apiClient.ts` para inyectar `Authorization: Bearer <access_token>`, preservar códigos estructurados de `ErrorResponse`, ejecutar refresco *single-flight* automático ante respuestas `401` (respetando la rotación de `refresh_token` del backend) y limpiar sesión, caché de TanStack Query y redirigir a `/login` cuando la sesión expira o es revocada.
- Proteger todas las vistas privadas (`/`, `/questions`, `/projects/:projectKey`, `/projects/:projectKey/kanban`, `/projects/:projectKey/changes`) mediante un componente guarda (`RequireAuth`) que redirige automáticamente a `/login` preservando la ruta solicitada, e incorporar en `Header.tsx` la identidad del usuario autenticado y la acción **Cerrar sesión** conectada a `POST /api/v1/auth/logout`.
- Incorporar infraestructura de pruebas frontend (Vitest + React Testing Library + `jsdom`) y pruebas unitarias/integración con API mockeada que cubran login exitoso, error `401`, comportamiento de `remember_me` y redirección automática por sesión expirada.

## Capabilities

### New Capabilities
- `local-web-authentication`: Flujo completo de autenticación local en la SPA (pantalla `/login` sin OAuth, persistencia diferenciada de sesión por `remember_me`, inyección Bearer y refresco *single-flight* en el cliente HTTP, cierre de sesión y guarda de rutas privadas).

### Modified Capabilities
<!-- Sin capacidades existentes en npf-web-core-manager; esta es la primera especificación registrada en el repositorio. -->

## Impact

- **Dependencias (`package.json`)**: Incorporación de `devDependencies` de testing (`vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `jsdom`) y script `"test": "vitest run"`.
- **Frontend (`npf-web-core-manager`)**: `src/types/index.ts` (o `src/types/auth.ts`), `src/services/apiClient.ts`, nuevo `src/services/authService.ts`, nuevo módulo `src/modules/auth/` (`AuthContext`, `RequireAuth`, `LoginView`), `src/components/layout/Header.tsx`, `src/App.tsx`, `src/main.tsx` y suite de pruebas automatizadas.
- **Integración con Backend (`npf-svc-core-manager`)**: Consume exclusivamente los endpoints ya desplegados en `NPF-1.1` (`POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`) y códigos `ErrorResponse` (`INVALID_CREDENTIALS`, `USER_INACTIVE`, `INVALID_REFRESH_TOKEN`, `UNAUTHORIZED`, `SESSION_REVOKED`). No requiere cambios en backend.
- **Non-goals**: Vista de perfil de usuario (`/users/me`), edición de preferencias y cambio de contraseña voluntario (`NPF-19`), cambio obligatorio `must_change_password` ni CRUD/reset administrativo de usuarios (`NPF-20`), RBAC por proyecto (`NPF-3`) ni integración con proveedores OAuth externos.
