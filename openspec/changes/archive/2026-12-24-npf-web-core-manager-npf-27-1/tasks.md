# Tasks — npf-web-core-manager-npf-27-1 (`NPF-27.1`)

## 1. Tipos y Contratos de Cliente REST/SSE
- [x] 1.1 Extender `src/types/index.ts` con tipos exactos de Notificaciones y SSE
  > Agregar `NotificationCategory`, `NotificationSeverity`, `NotificationItem`, `NotificationCounts`, `NotificationOperationalSummary`, `NotificationsListResponse`, `NotificationReadAllResponse`, `ListNotificationsParams`, `SseEventType`, `SseEnvelope`, `StreamTicketResponse` y `RealtimeConnectionState` alineados a `npf-svc-core-manager/app/{schemas,events,events_api,notifications_api}.py`.
- [x] 1.2 Crear `src/services/eventsService.ts`
  > Implementar `requestStreamTicket(projectKey?)` (`POST /api/v1/events/stream-ticket`) y `buildEventsStreamUrl({ ticket, projectKey?, lastEventId? })` sobre `BASE_URL` sin persistir el ticket en almacenamiento ni logs (`[S1]`).
- [x] 1.3 Crear `src/services/notificationsService.ts`
  > Implementar `getProjectNotifications(projectRef, params)` (`GET /api/v1/projects/{project_ref}/notifications`), `markNotificationRead(notificationId)` (`PATCH /api/v1/notifications/{notification_id}/read`) y `markAllNotificationsRead(projectRef, category?)` (`POST /api/v1/projects/{project_ref}/notifications/read-all`).

## 2. Cliente SSE Reactivo e Integración con TanStack Query
- [x] 2.1 Crear `src/modules/realtime/RealtimeEventsContext.tsx`
  > Implementar `RealtimeEventsProvider`, `useRealtimeEvents()` y `useRealtimeRefetchInterval(fallbackMs)`: ciclo de vida atado a `isAuthenticated && !user?.must_change_password`, cierre inmediato de `EventSource` en `onerror` para pedir ticket nuevo con backoff exponencial (`1s..30s`), preservación de `last_event_id`, manejo de `stream.reset`, detención de reintentos ante `403`, degradación automática a polling y matriz de invalidación para `openspec.sync.completed`, `story.updated`, `change.updated`, `question.created` y `notification.created`.
- [x] 2.2 Montar `RealtimeEventsProvider` en `src/App.tsx` y migrar los hooks de polling a `useRealtimeRefetchInterval`
  > Actualizar `useProjectDashboardQuery.ts`, `useProjectsListQuery.ts`, `useProjectsSummaryQuery.ts`, `useQuestionsInboxQuery.ts`, `useStoriesBoardQuery.ts`, `useUngroupedChangesQuery.ts`, `useRepositoryGraphQuery.ts` y las consultas inline de `changes`/`change_detail` en `src/App.tsx` para usar `useRealtimeRefetchInterval(4000)` / `(8000)`.
- [x] 2.3 Crear `src/hooks/useNotificationsQuery.ts`
  > Implementar `useProjectNotificationsQuery(projectKey, params)` (con `useRealtimeRefetchInterval(4000)`), `useMarkNotificationReadMutation(projectKey)` y `useMarkAllNotificationsReadMutation(projectKey)`.

## 3. Centro de Notificaciones (`/projects/:projectKey/notifications`)
- [x] 3.1 Crear `src/modules/notifications/notificationUtils.ts`
  > Implementar agrupación temporal local (`Hoy`, `Ayer`, `YYYY-MM-DD` descendente), formato relativo en español, sanitización de URLs externas (`http:`/`https:` únicamente, `[S1]`) y resolución de enlaces internos válidos por categoría/evento (`GITHUB_PR`, `OPENSPEC_CHANGE`, `QUESTION`, `SYSTEM`).
- [x] 3.2 Implementar `src/modules/notifications/NotificationsView.tsx` fiel a Stitch `node_6434122153811613878`
  > Construir el layout de 2 columnas con todos los `data-container` en `kebab-case` (`notifications-view`, `notifications-header`, `notifications-sse-status`, `notifications-sidebar`, `notifications-filters`, `notifications-summary-card`, `notifications-telegram-card`, `notifications-feed`, `notifications-search-bar`, `notifications-feedback`, `notifications-group`, `notification-item`, `notifications-pagination`, `notifications-empty-state`, `notifications-error-state`), filtros con contadores reales, soporte `GITHUB_PR` (`CI_FAILED`, `PR_READY`), búsqueda con debounce `250 ms`, acciones `Marcar como leída` y `Marcar todo como leído`, tarjeta `Canal Telegram` vía `useProjectSettingsQuery`, enlaces `#sec-webhooks`, paginación y estados `loading`, `empty` (global y filtrado con `Limpiar filtros`) y `error` con `Reintentar`.
- [x] 3.3 Registrar ruta y accesos cruzados
  > Agregar `<Route path="/projects/:projectKey/notifications" element={<NotificationsRouteView />} />` bajo `<RequireAuth />` en `src/App.tsx`, botón `Notificaciones` en `cockpit-header` (`ProjectOperationsDashboard.tsx`), icono de campana condicional `app-notifications-link` en `Header.tsx` (solo en `/projects/:projectKey/*` y sin afectar rutas `minimal`/`forcePasswordChange`), y scroll automático hacia `location.hash` (`#sec-webhooks`) en `ProjectSettingsView.tsx`.

## 4. Pruebas Automatizadas
- [x] 4.1 Crear `src/services/__tests__/eventsService.test.ts` y `src/services/__tests__/notificationsService.test.ts`
  > Cubrir solicitud de ticket, URL SSE, query params de listado, `markNotificationRead` y `markAllNotificationsRead`.
- [x] 4.2 Crear `src/modules/realtime/__tests__/RealtimeEventsContext.test.tsx`
  > Cubrir `onopen`, invalidaciones por los 5 eventos de dominio (con y sin `project_key`), `stream.reset`, cierre + ticket nuevo en reconexión con `last_event_id`, detención ante `403`, degradación a polling (`useRealtimeRefetchInterval`) y bloqueo sin autenticación / `must_change_password`.
- [x] 4.3 Crear `src/modules/notifications/__tests__/NotificationsView.test.tsx`
  > Cubrir agrupación temporal (`Hoy`, `Ayer`, anteriores), filtros con contadores, categoría `GITHUB_PR` y sanitización de URLs, búsqueda con debounce, paginación, acciones de lectura, tarjeta `Canal Telegram`, enlaces `#sec-webhooks`, badge SSE, estados `loading`/`empty`/`error` con `Reintentar` y atributos `data-container`.
- [x] 4.4 Verificar suites existentes y build de producción
  > Ajustar `src/__tests__/AppAuthIntegration.test.tsx` solo si su mock requiere manejar `POST /events/stream-ticket`, y ejecutar `npm test` (`vitest run`) y `npm run build` (`tsc && vite build`).

## 5. Sincronización Stitch y Documentación Técnica (`[A4]`)
- [x] 5.1 Sincronizar pantalla `node_6434122153811613878` en Stitch (`projects/17060361252442863318`)
  > Actualizar el HTML mediante `stitch:update_screen` (no usar `stitch:edit_screens` en `DESIGN_V2`) incorporando los `data-container` canónicos (`notifications-header`, `notifications-sse-status`, `notifications-sidebar`, `notifications-filters`, `notifications-summary-card`, `notifications-telegram-card`, `notifications-feed`, `notifications-search-bar`, `notifications-group`, `notification-item`, `notifications-pagination`, `notifications-empty-state`, `notifications-error-state`, `app-notifications-link`) y retirando datos ficticios (`@npf_opendata_ops`, IP fija, badge de entrega Telegram). *(Verificado en descarga fresca: `44773` bytes, SHA-256 `ae468c31e45d0b21d365c8d1c7717613372d3488a681fa69ebb133327eaae0e7`, 18/18 `data-container` presentes, `@npf_opendata_ops` y `192.168.31.30` eliminados, `ConfiguracionProyecto.html#sec-webhooks` presente; nota menor: clave no usada `'space-lg'` quedó como `'lg'` y Stitch quita `data-stitch-original-src` de `<script id="tailwind-config">` del lado servidor).*
- [x] 5.2 Actualizar `npf-doc-technical-design/docs/05-frontend-web.md`
  > Documentar la implementación de `/projects/:projectKey/notifications` y del cliente SSE en §3.8, §4, §5.1 (fila 17) y §5.2 (`data-container`).
