# Design

## Context

`npf-web-core-manager` es una SPA construida con React 18, TypeScript, Vite 5, TailwindCSS, React Router v6 (`BrowserRouter`) y TanStack Query v5 (`refetchInterval: 4000` en vistas activas). Actualmente todas las rutas definidas en `src/App.tsx` (`/`, `/questions`, `/projects/:projectKey`, `/projects/:projectKey/kanban`, `/projects/:projectKey/changes`) son abiertas y todas las llamadas HTTP convergen en `request<T>()` dentro de `src/services/apiClient.ts`, sin inyección de credenciales, sin parseo estructurado de `ErrorResponse` y sin suite de pruebas automatizadas en `package.json`.

El servicio backend `npf-svc-core-manager` ya implementa (`NPF-1.1` / `add-local-authentication`) autenticación 100% local en `/api/v1/auth/{login,refresh,logout,change-password}` con tokens opacos, rotación en `refresh` y bandera `NPF_AUTH_ENABLED`. Ver `proposal.md` para la motivación y alcance de `NPF-18.1`, y `specs/local-web-authentication/spec.md` para el contrato normativo.

## Goals / Non-Goals

**Goals:**
- Implementar la pantalla pública `/login` fiel en estructura, textos y flujos a Stitch **Inicio de Sesión Local - NP Factory** (`node_7893429095460676738`), adaptada al sistema visual Tailwind + `lucide-react` + `data-container` de `npf-web-core-manager`.
- Soportar ciclo de vida completo de sesión local en cliente (`login`, `refresh` con rotación, `logout`) con persistencia diferenciada según `remember_me` (`localStorage` vs `sessionStorage`).
- Garantizar inyección de `Authorization: Bearer <access_token>` y refresco *single-flight* sin condiciones de carrera ante respuestas `401` concurrentes de TanStack Query.
- Proteger todas las vistas privadas con redirección automática a `/login` (preservando la ruta destino) y exponer cierre de sesión explícito en el `Header`.
- Establecer suite de pruebas unitarias y de integración frontend (`Vitest` + React Testing Library + `jsdom` con `fetch` mockeado) cubriendo login exitoso, error `401`, `remember_me` y redirección por sesión expirada.

**Non-Goals:**
- Vista de perfil (`/users/me`), cambio voluntario de contraseña y listado/revocación de sesiones activas (`NPF-19`, dependiente de `NPF-2` y `NPF-3`).
- Flujo `must_change_password` ni gestión administrativa de usuarios (`NPF-20`).
- Cambios en `npf-svc-core-manager` o uso de proveedores OAuth externos.

## Decisions

### 1. Persistencia dual (`localStorage` vs `sessionStorage`) controlada por `remember_me`
- **Decisión**: Almacenar la sesión serializada (`StoredAuthSession`: `access_token`, `refresh_token`, `token_type`, `expires_at`, `refresh_expires_at`, `remember_me`, `user`) bajo la clave `npf.auth.session` en `localStorage` cuando `remember_me === true`, y en `sessionStorage` cuando `remember_me === false`. Cada escritura limpia explícitamente el almacenamiento contrario; al inicializar `AuthProvider`, se lee primero `sessionStorage` y luego `localStorage`, descartando entradas corruptas o cuyo `refresh_expires_at` ya expiró.
- **Racional**: Permite que las sesiones estándar (`remember_me=false`) sobrevivan recargas `F5` en la misma pestaña y se limpien al cerrarla, mientras las sesiones recordadas (`remember_me=true`) persisten entre reinicios del navegador durante la vigencia extendida emitida por el backend (`NPF_REMEMBER_ME_TTL_DAYS`).
- **Alternativa descartada**: Mantener `remember_me=false` únicamente en memoria React (rompe la navegación tras una recarga `F5`).

### 2. Interceptor HTTP con refresco *single-flight* y error tipado `ApiError`
- **Decisión**: Extender `src/services/apiClient.ts`:
  - Definir la clase `ApiError extends Error` con propiedades `status`, `code`, `message` y `detail` extraídas de `ErrorResponse` (`{ code, message, detail }`), manteniendo el formato legible `API Error [<status>]: <message>` para compatibilidad con llamadores existentes.
  - Adjuntar `Authorization: Bearer <access_token>` en toda petición distinta de `auth/login` y `auth/refresh`.
  - Si una petición autenticada recibe HTTP `401` (y no es un reintento ya refrescado), coordinar la llamada a `POST /api/v1/auth/refresh` mediante un lock de promesa única a nivel de módulo (`inFlightRefresh`). Si el refresco emite nuevos tokens rotados, persistirlos en el mismo almacenamiento activo (`remember_me`) y reintentar la petición original una sola vez con el nuevo `access_token`.
  - Si el refresco falla (`401 INVALID_REFRESH_TOKEN`, `403 USER_INACTIVE`) o no existe `refresh_token`, limpiar la sesión almacenada, invocar el callback de expiración registrado por `AuthProvider` (que ejecuta `queryClient.clear()` y fija `sessionNotice` de sesión expirada) y propagar el error para que `RequireAuth` redirija a `/login`.
- **Racional**: `npf-svc-core-manager` rota y revoca inmediatamente el `refresh_token` anterior en `POST /api/v1/auth/refresh`. Como las vistas activas disparan múltiples queries en paralelo con `refetchInterval: 4000`, sin coalescencia *single-flight* la segunda petición concurrente enviaría el `refresh_token` ya rotado y forzaría un falso cierre de sesión.
- **Alternativa descartada**: Refrescar de forma independiente por cada petición fallida (provoca carrera de rotación) o forzar `window.location.href = '/login'` (pierde estado SPA de React Router y dificulta pruebas en `jsdom`).

### 3. Arquitectura modular en `npf-web-core-manager` y contratos HTTP
- **`src/types/index.ts`**: Agregar `AuthUserSummary`, `AuthTokenResponse`, `LoginRequest`, `RefreshRequest`, `LogoutRequest` y `ApiErrorPayload` alineados 1:1 con `npf-svc-core-manager/app/schemas.py`.
- **`src/services/authStorage.ts`**: Lectura/escritura/limpieza segura sobre `localStorage` y `sessionStorage` + validación de expiración de `refresh_expires_at`.
- **`src/services/authService.ts`**: Métodos `login(payload)`, `refresh(refreshToken)`, `logout(accessToken?, refreshToken?)` contra `auth/login`, `auth/refresh`, `auth/logout`. En `logout`, el `finally` limpia el almacenamiento local aunque el backend devuelva `401` o falle la red.
- **`src/modules/auth/AuthContext.tsx`**: Proveedor global (`AuthProvider`, hook `useAuth`) montado sobre `QueryClientProvider` y `BrowserRouter`. Expone `{ user, isAuthenticated, isLoading, sessionNotice, login, logout, clearSessionNotice }`.
- **`src/modules/auth/RequireAuth.tsx` y `RedirectIfAuthenticated.tsx`**: Guardas declarativas en `src/App.tsx`:
  - Rutas privadas (`/`, `/questions`, `/projects/:projectKey`, `/projects/:projectKey/kanban`, `/projects/:projectKey/changes`) envueltas en `RequireAuth`, redirigiendo a `/login` con `state={{ from: location }}`.
  - Ruta pública `/login` envuelta en `RedirectIfAuthenticated`, redirigiendo a la ruta `from` validada (ruta relativa que inicia con `/` y no `//`) o `/`.
- **`src/modules/auth/LoginView.tsx`**: Implementación de la pantalla de Stitch (`node_7893429095460676738`) usando `Input`, `Button` e iconos de `lucide-react` (`LogIn`, `ShieldCheck`, `AlertCircle`, `Eye`, `EyeOff`, `Loader2`), con campos inicialmente vacíos (`identifier=""`, `password=""`, `remember_me=false`) para no heredar valores demostrativos del mockup estático (`atorres`), banner de error inline mapeando `INVALID_CREDENTIALS` (`401`) y `USER_INACTIVE` (`403`), toggle `Mostrar`/`Ocultar`, aviso inline `¿Olvidaste tu contraseña?`, botón `Entrar al Dashboard` deshabilitado durante carga y pie de sesión local sin OAuth.
- **`src/components/layout/Header.tsx`**: Soportar modo minimalista en `/login` (`minimal` sin enlaces de navegación ni acciones de usuario) y mostrar en rutas autenticadas el chip del usuario actual (`user.full_name || user.username`) junto al botón `"Cerrar sesión"` (`data-container="app-user-session"`), preparando el punto de anclaje que luego extenderá `NPF-19` hacia el perfil de usuario.

### 4. Mapa de Contenedores (`data-container`)
En coherencia con `npf-doc-technical-design/docs/05-frontend-web.md` (§5):
- `login-view`, `login-card`, `login-form`, `login-error-banner`, `login-forgot-hint`, `login-security-footer` en `LoginView.tsx`.
- `app-user-session`, `app-logout-button` en `Header.tsx`.

### 5. Flujo de Autenticación y Refresco *Single-Flight*

```mermaid
sequenceDiagram
    participant U as Usuario
    participant G as RequireAuth / LoginView
    participant AC as AuthContext + authStorage
    participant API as apiClient (fetch)
    participant SVC as npf-svc-core-manager

    U->>G: Visita /projects/NPF/kanban (sin sesión)
    G-->>U: Redirige a /login (state.from=/projects/NPF/kanban)
    U->>G: Envía identifier, password, remember_me
    G->>SVC: POST /api/v1/auth/login
    alt Credenciales inválidas (401) o usuario inactivo (403)
        SVC-->>G: ErrorResponse (INVALID_CREDENTIALS | USER_INACTIVE)
        G-->>U: Renderiza banner de error inline
    else Login exitoso (200)
        SVC-->>AC: { access_token, refresh_token, expires_at, refresh_expires_at, user }
        AC->>AC: Persiste en localStorage (remember_me=true) o sessionStorage (false)
        G-->>U: Redirige a /projects/NPF/kanban
    end

    Note over API,SVC: Token de acceso expira durante polling
    API->>SVC: GET /api/v1/projects (Bearer old_access)
    SVC-->>API: 401 UNAUTHORIZED
    API->>SVC: POST /api/v1/auth/refresh (single-flight lock)
    alt Refresh válido (200)
        SVC-->>API: Tokens rotados (new_access, new_refresh)
        API->>AC: Actualiza almacenamiento activo
        API->>SVC: Reintenta GET /api/v1/projects (Bearer new_access)
        SVC-->>API: 200 OK
    else Refresh inválido o revocado (401/403)
        SVC-->>API: 401 INVALID_REFRESH_TOKEN
        API->>AC: Limpia storage + queryClient.clear() + sessionNotice
        G-->>U: Redirige automáticamente a /login con aviso de sesión expirada
    end
```

### 6. Estrategia de Testing Frontend
- **Decisión**: Incorporar `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event` y `jsdom` como `devDependencies`, configurar `test: { environment: 'jsdom', setupFiles: './src/test/setup.ts' }` (compatible con `vite build` excluyendo tests de `tsconfig.json` o usando `vitest/config`) y añadir `"test": "vitest run"` en `package.json`.
- **Cobertura mínima requerida**: Login exitoso con redirección, rechazo `401 INVALID_CREDENTIALS` y `403 USER_INACTIVE`, toggle Mostrar/Ocultar y aviso "¿Olvidaste tu contraseña?", persistencia en `localStorage` vs `sessionStorage` según `remember_me`, refresco *single-flight* ante `401` concurrentes, redirección automática a `/login` por sesión expirada/inexistente y logout limpiando sesión.

## Risks / Trade-offs

- **[Risk] Despliegue de la Web Console con guarda obligatoria antes de inicializar un usuario local en `npf-svc-core-manager`** → **Mitigation**: Aunque el backend opere temporalmente con `NPF_AUTH_ENABLED=false`, sus endpoints `/api/v1/auth/*` ya están activos; documentar como paso previo al despliegue ejecutar `python -m app.auth_bootstrap` (o configurar `NPF_BOOTSTRAP_ADMIN_*`) antes de publicar la nueva imagen `npf-web-core-manager`.
- **[Risk] Peticiones en segundo plano (`refetchInterval: 4000`) disparando refrescos tras expirar la sesión** → **Mitigation**: `RequireAuth` desmonta las vistas privadas inmediatamente al perder autenticación, `queryClient.clear()` cancela/limpia cachés activas, y `apiClient` solo intenta `/auth/refresh` si existe `refresh_token` en storage.
- **[Risk] Open Redirect en parámetro/estado de retorno tras login** → **Mitigation**: Validar que la ruta de retorno sea interna (`pathname` que comience con `/` y no con `//` ni protocolo externo), cayendo a `/` en caso contrario.

## Migration Plan

1. Verificar en el entorno destino (`npf-svc-core-manager`) que existe al menos un usuario administrador local creado vía `auth_bootstrap`.
2. Construir y validar la imagen/bundle de `npf-web-core-manager` (`npm test` + `npm run build`).
3. Desplegar `npf-web-core-manager` y posteriormente habilitar `NPF_AUTH_ENABLED=true` en `npf-svc-core-manager` junto con `NPF_SERVICE_API_KEY` en `npf-watcher` y `npf-mcp-core-manager` (alineado con `NPF-1.1`).
