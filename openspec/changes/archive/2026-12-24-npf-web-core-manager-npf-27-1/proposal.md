# Proposal

> **Historia padre**: `NPF-27` (`NPF-E4` — Centro de Notificaciones, Streaming SSE y Webhooks Salientes)
> **Change**: `NPF-27.1` (`npf-web-core-manager`)
> **Dependencias cerradas**: `NPF-13` / `NPF-13.1` (`DONE` — persistencia y API del Centro de Notificaciones), `NPF-14` / `NPF-14.1` (`DONE` — canal de streaming SSE con tickets efímeros y replay), `NPF-17` / `NPF-17.1` (`DONE` — conector GitHub, sync de PRs/CI y emisión de alertas `GITHUB_PR`), `NPF-25` / `NPF-25.1` (`DONE` — configuración de Telegram y ancla `#sec-webhooks` en `/projects/:projectKey/settings`)
> **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`)
> **Pantalla Stitch de referencia**: `node_6434122153811613878` (*Centro de Notificaciones - OD*)
> **Referencias de diseño**: `npf-doc-technical-design/docs/05-frontend-web.md` (§2, §3.8, §3.9, §4, §5), `npf-doc-technical-design/docs/09-glosario.md` (§1, §3.5) y contratos vivos en `npf-svc-core-manager/app/{events,events_api,notifications,notifications_api,schemas,domain,github_sync,api}.py`
> **Principios constitucionales aplicables**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A2]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q3]`, `[Q4]`

## Why

`npf-web-core-manager` todavía carece tanto del **Centro de Notificaciones (`/projects/:projectKey/notifications`)** como del **cliente SSE en tiempo real** sobre `npf-svc-core-manager`:

1. Todos los hooks de lectura (`useProjectDashboardQuery`, `useProjectsListQuery`, `useProjectsSummaryQuery`, `useQuestionsInboxQuery`, `useStoriesBoardQuery`, `useUngroupedChangesQuery`, `useRepositoryGraphQuery` y las consultas inline de `changes`/`change_detail` en `App.tsx`) dependen exclusivamente de polling fijo cada `4000 ms` (`8000 ms` en grafo), generando tráfico redundante y latencia artificial aunque `NPF-14.1` ya expone streaming SSE autenticado por ticket de un solo uso con replay por `Last-Event-ID`.
2. Las alertas persistidas por `NPF-13.1` y `NPF-17.1` (`GITHUB_PR`, `OPENSPEC_CHANGE`, `QUESTION`, `SYSTEM`) no tienen interfaz humana en la SPA: el enlace cruzado hacia `/projects/:projectKey/settings#sec-webhooks` y la gestión de lectura (`is_read` por usuario) siguen sin conectarse.

Implementar el cliente SSE reactivo integrado con TanStack Query y la ruta `/projects/:projectKey/notifications` fiel a la pantalla Stitch **`node_6434122153811613878` (*Centro de Notificaciones - OD*)** cierra las capacidades de observabilidad en tiempo real definidas en `NPF-27` y respeta `[D1]`, `[A1]`, `[A3]`, `[A4]`, `[S1]` y `[S2]`.

## What Changes

- **Verificación y alineación con los contratos reales de `npf-svc-core-manager` (`[D1]`, `[A3]`)**:
  - La descripción de la historia resume las rutas de lectura/escritura como `GET /notifications` y `POST /notifications/read-all`; en el backend vivo (`app/notifications_api.py`), los endpoints reales son:
    - `GET /api/v1/projects/{project_ref}/notifications` (query: `category`, `unread_only`, `q`, `limit`, `offset`; RBAC `VIEWER`; respuesta `NotificationsListResponse` con `items`, `total`, `limit`, `offset`, `counts`, `summary`).
    - `PATCH /api/v1/notifications/{notification_id}/read` (requiere usuario autenticado + `VIEWER`; respuesta `NotificationResponse`).
    - `POST /api/v1/projects/{project_ref}/notifications/read-all` (body opcional `{ category?: NotificationCategory }`; requiere usuario autenticado + `VIEWER`; respuesta `NotificationReadAllResponse` con `project_key`, `marked_read_count`, `read_at`).
    - `POST /api/v1/events/stream-ticket` (`201 Created`, body opcional `{ project_key?: string }`; respuesta `StreamTicketResponse` con `ticket`, `expires_at`, `ttl_seconds`).
    - `GET /api/v1/events/openspec-sync` (query: `ticket`, `project_key?`, `last_event_id?`; también acepta header `Last-Event-ID`).
  - No se modifica `npf-svc-core-manager` ni el esquema de base de datos.
- **Cliente SSE en tiempo real e integración con TanStack Query (`[A1]`, `[S1]`, `[S2]`)**:
  - Crear `src/services/eventsService.ts` (solicitud de ticket vía `apiClient` y construcción segura de la URL de `EventSource` con `ticket`, `project_key?` y `last_event_id?`).
  - Crear `src/modules/realtime/RealtimeEventsContext.tsx` montado en `src/App.tsx` (únicamente activo cuando `isAuthenticated === true` y `user?.must_change_password !== true`, preservando intactos los tests aislados que montan `<AuthProvider>` sin `App`).
  - Como cada ticket es **efímero y de un solo uso**, el cliente **cierra inmediatamente** la instancia de `EventSource` en `onerror` y ejecuta reconexión con *backoff* exponencial pidiendo un **ticket nuevo** por `POST /api/v1/events/stream-ticket` junto con `last_event_id`.
  - Procesa `stream.reset` (`last_event_id_expired` / `slow_consumer_overflow`) limpiando el cursor `last_event_id` e invalidando las cachés activas para resincronización REST.
  - Invalida de forma selectiva (acotada por `project_key` cuando el envelope lo incluye) las queries de TanStack Query ante `openspec.sync.completed`, `story.updated`, `change.updated`, `question.created` y `notification.created`.
  - Expone `connectionState` (`IDLE` | `CONNECTING` | `CONNECTED` | `RECONNECTING` | `POLLING`) y el helper `useRealtimeRefetchInterval(fallbackMs)` para que los hooks degraden automáticamente a polling cuando SSE no está `CONNECTED` y eviten polling duplicado cuando SSE está `CONNECTED`.
- **Centro de Notificaciones (`/projects/:projectKey/notifications`) fiel a Stitch `node_6434122153811613878` (`[A4]`)**:
  - Crear tipos `NotificationCategory`, `NotificationSeverity`, `NotificationItem`, `NotificationCounts`, `NotificationOperationalSummary`, `NotificationsListResponse`, `NotificationReadAllResponse`, `ListNotificationsParams`, `StreamTicketResponse`, `SseEnvelope`, `SseEventType` en `src/types/index.ts`.
  - Crear `src/services/notificationsService.ts` y `src/hooks/useNotificationsQuery.ts` (consulta paginada + mutaciones `markNotificationRead` y `markAllNotificationsRead`).
  - Crear `src/modules/notifications/NotificationsView.tsx` (y helpers/subcomponentes acotados) respetando la disposición de 2 columnas de `node_6434122153811613878`:
    - **Franja de contexto (`notifications-header`)**: enlace de regreso al Cockpit, clave del proyecto, `<h1>Centro de Notificaciones</h1>`, subtítulo, badge del estado SSE (`notifications-sse-status`), botón `Preferencias` hacia `/projects/:projectKey/settings#sec-webhooks` y botón `Marcar todo como leído`.
    - **Sidebar izquierdo (`notifications-sidebar`)**: filtros con contadores reales (`Todas`, `No leídas`, `GitHub & PRs`, `Changes OpenSpec`, `Preguntas`, `Sistema`), tarjeta `Resumen operativo` (`notifications-summary-card`: `active_blockers_count`, `pending_prs_count`, `last_synced_at`, estado live SSE) y tarjeta `Canal Telegram` (`notifications-telegram-card`) alimentada por `GET /api/v1/projects/{projectKey}/settings` (sin secretos ni valores fijos de ejemplo, `[S1]`, `[D1]`) con enlace `Configurar canal` hacia `/projects/:projectKey/settings#sec-webhooks`.
    - **Feed derecho (`notifications-feed`)**: barra de búsqueda (`notifications-search-bar`, `q` con *debounce* `250 ms`), feedback inline (`notifications-feedback`), agrupación temporal determinista (**`Hoy`**, **`Ayer`**, fechas anteriores), tarjetas `notification-item` con soporte completo de categoría `GITHUB_PR` (`CI_FAILED`, `PR_READY`, URLs externas sanitizadas `http:`/`https:`), acciones `Marcar como leída` y paginación (`notifications-pagination`).
    - **Estados UI obligatorios (`05-frontend-web.md` §3.9)**: `loading`, `empty` (global vs filtrado con `Limpiar filtros`) y `error` con botón `Reintentar`.
- **Navegación y ancla `#sec-webhooks`**:
  - Registrar la ruta protegida `/projects/:projectKey/notifications` bajo `RequireAuth` en `src/App.tsx`.
  - Agregar desplazamiento automático hacia `location.hash` (`#sec-webhooks`) en `src/modules/settings/ProjectSettingsView.tsx` una vez cargados los datos para que el enlace cruzado funcione tras navegación SPA.
  - Añadir acceso `Notificaciones` en `cockpit-header` (`ProjectOperationsDashboard.tsx`) e icono de campana condicional (`app-notifications-link`) en `Header.tsx` únicamente en rutas `/projects/:projectKey/*` (respetando `minimal` y `forcePasswordChange`).
- **Pruebas automatizadas (`[Q3]`, `[Q4]`)**:
  - Suites Vitest + React Testing Library para `eventsService`, `RealtimeEventsContext`, `notificationsService` y `NotificationsView`, verificando además compatibilidad con las pruebas existentes (`AppAuthIntegration.test.tsx`, `AuthRouting.test.tsx`, `ProjectSettingsView.test.tsx`).
- **Sincronización Stitch y documentación técnica (`[A4]`)**:
  - Actualizar `node_6434122153811613878` en `projects/17060361252442863318` mediante `stitch:update_screen` (nunca `stitch:edit_screens`, que falla en `DESIGN_V2` con `Precondition check failed.`) para documentar los `data-container` canónicos y retirar datos de ejemplo no respaldados (`@npf_opendata_ops`, IP fija, badge falso de entrega Telegram).
  - Actualizar `npf-doc-technical-design/docs/05-frontend-web.md` (§3.8, §4, §5.1 fila 17 y §5.2).

### Alcance Diferido / No-Objetivos

- **Modificaciones al backend `npf-svc-core-manager`**: todos los endpoints SSE, notificaciones y `GITHUB_PR` ya están implementados (`NPF-13.1`, `NPF-14.1`, `NPF-17.1`, `NPF-25.1`).
- **Recibos de entrega Telegram por notificación**: `NotificationResponse.metadata` no persiste estado de envío de Telegram; no se fabrican badges de confirmación de envío por ítem (`[D1]`).
- **Rutas dedicadas `/projects/:projectKey/repositories` o `/projects/:projectKey/changes/:ref`**: no existen aún en `App.tsx`; las acciones internas enlazan exclusivamente a rutas reales (`/projects/:projectKey`, `/projects/:projectKey/kanban`, `/projects/:projectKey/changes`, `/questions?project=:projectKey`, `/projects/:projectKey/settings#sec-webhooks`).
- **Filtro `?project=` en `/questions`**: si `QuestionsView` aún muestra todas las preguntas, este Change conserva el enlace compatible `/questions?project=<KEY>` sin reescribir la bandeja de preguntas.
- **Notificaciones toast / push del navegador o centro global multi-proyecto sin `:projectKey`**: fuera del alcance de `NPF-27`.

## Capabilities

### New Capabilities
- `realtime-sse-client`: Cliente SSE (`EventSource`) con tickets efímeros de un solo uso (`POST /api/v1/events/stream-ticket`), reconexión controlada con `last_event_id`, manejo de `stream.reset`, invalidación reactiva de TanStack Query y fallback automático a polling degradado.
- `notifications-center-ui`: Vista `/projects/:projectKey/notifications` (`notifications-view`) fiel a Stitch `node_6434122153811613878` con filtros y contadores reales, soporte de categoría `GITHUB_PR`, agrupación temporal (`Hoy`, `Ayer`, anteriores), búsqueda y paginación server-side, acciones `Marcar como leída` y `Marcar todo como leído`, tarjeta `Canal Telegram`, enlace a `/projects/:projectKey/settings#sec-webhooks`, estados `loading`/`empty`/`error` y trazabilidad `data-container`.

### Modified Capabilities
- *(Ninguna — no se alteran las especificaciones `local-web-authentication`, `local-user-profile`, `local-users-admin`, `multi-project-dashboard-ui` ni `project-settings-and-telegram-ui`.)*

## Impact

- **`npf-web-core-manager`**:
  - Nuevos: `src/services/eventsService.ts`, `src/services/notificationsService.ts`, `src/modules/realtime/RealtimeEventsContext.tsx`, `src/hooks/useNotificationsQuery.ts`, `src/modules/notifications/NotificationsView.tsx`, `src/modules/notifications/notificationUtils.ts`, más pruebas en `src/services/__tests__/`, `src/modules/realtime/__tests__/` y `src/modules/notifications/__tests__/`.
  - Modificados: `src/types/index.ts`, `src/App.tsx`, `src/components/layout/Header.tsx`, `src/modules/projects/ProjectOperationsDashboard.tsx`, `src/modules/settings/ProjectSettingsView.tsx`, hooks de polling (`useProjectDashboardQuery.ts`, `useProjectsListQuery.ts`, `useProjectsSummaryQuery.ts`, `useQuestionsInboxQuery.ts`, `useStoriesBoardQuery.ts`, `useUngroupedChangesQuery.ts`, `useRepositoryGraphQuery.ts`) y ajuste puntual en `src/__tests__/AppAuthIntegration.test.tsx` si corresponde.
- **Google Stitch (`projects/17060361252442863318`)**: sincronización de `node_6434122153811613878` vía `stitch:update_screen` durante la implementación (`[A4]`).
- **`npf-doc-technical-design`**: actualización de `docs/05-frontend-web.md` (§3.8, §4, §5.1 fila 17 y §5.2).
- **`npf-svc-core-manager`**: sin cambios.
