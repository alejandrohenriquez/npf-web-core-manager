# Tasks — npf-web-core-manager-npf-18-1 (`NPF-18.1`)

## 1. Tipos, Infraestructura de Testing y Almacenamiento de Sesión

- [x] 1.1 Configurar Vitest, React Testing Library y `jsdom` en `package.json` y `vite.config.ts`
  > Instalar `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event` y `jsdom`; añadir script `"test": "vitest run"`, crear `src/test/setup.ts` y verificar que `npm test` y `npm run build` ejecutan sin errores.
- [x] 1.2 Definir tipos de autenticación (`src/types/index.ts`) y almacenamiento dual (`src/services/authStorage.ts`)
  > Añadir `AuthUserSummary`, `AuthTokenResponse`, `LoginRequest`, `RefreshRequest`, `LogoutRequest` y `StoredAuthSession`; implementar lectura/escritura en `localStorage` (`remember_me=true`) vs `sessionStorage` (`remember_me=false`) con limpieza cruzada y validar mediante tests unitarios en `src/services/__tests__/authStorage.test.ts` (`npm test`).

## 2. Servicio de Autenticación e Interceptor HTTP

- [x] 2.1 Implementar `authService` (`src/services/authService.ts`) para `/api/v1/auth/login`, `/refresh` y `/logout`
  > Conectar con los endpoints de `npf-svc-core-manager` sin acoplamiento OAuth y asegurar limpieza del almacenamiento local en `logout`; verificar con pruebas unitarias de API mockeada (`fetch`) mediante `npm test`.
- [x] 2.2 Extender `src/services/apiClient.ts` con `ApiError`, inyección Bearer y refresco *single-flight* ante `401`
  > Parsear `ErrorResponse` en `ApiError`, adjuntar `Authorization: Bearer <access_token>`, coalescer respuestas `401` concurrentes en una sola llamada a `POST /api/v1/auth/refresh` actualizando tokens rotados, reintentar una vez y disparar expiración de sesión si el refresco falla; verificar en `src/services/__tests__/apiClient.test.ts` con `npm test`.

## 3. Contexto de Autenticación, Vista Login y Protección de Rutas

- [x] 3.1 Implementar `AuthProvider` / `useAuth` (`src/modules/auth/AuthContext.tsx`) y guardas `RequireAuth` / `RedirectIfAuthenticated`
  > Gestionar hidratación inicial de sesión, callback de expiración en `apiClient` (limpieza de `queryClient` + aviso de sesión expirada), redirección a `/login` preservando ruta destino y retorno automático tras login; verificar con tests de integración de rutas en `npm test`.
- [x] 3.2 Implementar `LoginView` (`src/modules/auth/LoginView.tsx`) alineada al diseño de Stitch
  > Construir `/login` con cabecera minimalista, campo unificado `"Usuario o correo electrónico"`, campo `"Contraseña"` con toggle `"Mostrar"`/`"Ocultar"`, enlace `"¿Olvidaste tu contraseña?"` con aviso inline de restablecimiento por administrador, checkbox `"Recordar sesión"` (`remember_me`), banner de error inline (`401 INVALID_CREDENTIALS`, `403 USER_INACTIVE` y errores de red), botón `"Entrar al Dashboard"` con estado loading/deshabilitado, nota inferior de sesión local sin OAuth y atributos `data-container`; verificar en `src/modules/auth/__tests__/LoginView.test.tsx` (`npm test`).
- [x] 3.3 Integrar rutas en `src/App.tsx` / `src/main.tsx` y añadir sesión activa + `"Cerrar sesión"` en `src/components/layout/Header.tsx`
  > Montar `AuthProvider`, registrar la ruta pública `/login`, envolver las rutas privadas (`/`, `/questions`, `/projects/:projectKey*`) con `RequireAuth`, mostrar usuario autenticado y botón `"Cerrar sesión"` conectado a `POST /api/v1/auth/logout` en `Header.tsx`, y verificar los flujos de navegación protegida y redirección en `npm test`.

## 4. Verificación Integral y Build

- [x] 4.1 Ejecutar la suite completa de pruebas (`npm test`) y compilación TypeScript/Vite (`npm run build`) en `npf-web-core-manager`
  > Confirmar 100% de tests en verde cubriendo login exitoso, error `401`, `remember_me`, refresco de token, logout y redirección por sesión expirada, junto con `npm run build` sin errores.
- [x] QA.1 Sincronizar tokens rotados tras `performSingleFlightRefresh()` en `AuthContext` (`src/modules/auth/AuthContext.tsx` / `src/services/apiClient.ts`) para que `logout()` envíe los tokens activos vigentes y pase la suite `npm test`
  > Tras un refresco *single-flight* (`POST /api/v1/auth/refresh`), `apiClient` actualiza `authStorage` pero `AuthContext` conserva el `session` inicial en estado React y `logout()` pasa `session?.access_token` / `session?.refresh_token` obsoletos a `authService.logout()`, causando que el backend rechace `POST /api/v1/auth/logout` con `401` y no revoque la sesión activa en BD (fallo reproducido en `src/__tests__/AppAuthIntegration.test.tsx`). Leer la sesión vigente desde `authStorage.getSession()` en `logout()` y registrar un callback de refresco en `apiClient` para actualizar `session` en `AuthContext`, luego confirmar `npm test` (33/33) y `npm run build` en verde.
