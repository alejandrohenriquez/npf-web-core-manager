# Design — `npf-web-core-manager-npf-27-1` (`NPF-27.1`)

> **Historia padre**: `NPF-27` (`NPF-E4` — Centro de Notificaciones, Streaming SSE y Webhooks Salientes)
> **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`)
> **Pantalla Stitch vinculada**: `node_6434122153811613878` (*Centro de Notificaciones - OD*)
> **Principios constitucionales**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A2]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q3]`, `[Q4]`

---

## 1. Contexto y Verificación de Contratos Vivos (`npf-svc-core-manager`)

Se inspeccionó el código vivo de `npf-svc-core-manager` (`app/events_api.py`, `app/events.py`, `app/notifications_api.py`, `app/notifications.py`, `app/schemas.py`, `app/domain.py`, `app/github_sync.py`, `app/api.py`, `app/config.py`, `app/main.py`) para garantizar coincidencia exacta de rutas, tipos y semántica (`[D1]`, `[A3]`):

### 1.1. Streaming SSE (`app/events_api.py`, `app/events.py`)

| Endpoint | Auth / RBAC | Entrada | Respuesta |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/events/stream-ticket` | `get_optional_principal` (en la SPA siempre viaja `Authorization: Bearer`) + `VIEWER` si se envía `project_key` | Body JSON opcional `{ project_key?: string \| null }` | `201 Created` `{ ticket: string, expires_at: string, ttl_seconds: number }` (TTL por defecto `60 s`, **ticket opaco de un solo uso**) |
| `GET /api/v1/events/openspec-sync` | `ticket` de un solo uso (o principal HTTP directo cuando no se usa `ticket`) | Query: `ticket`, `project_key?`, `last_event_id?` (el header `Last-Event-ID` tiene prioridad, pero `EventSource` nativo del navegador no permite enviar headers personalizados en la conexión inicial) | `text/event-stream; charset=utf-8` con comentarios `: keepalive\n\n` cada `25 s` |

- **Envelope JSON exacto de cada frame SSE**:
  ```ts
  export type SseEventType =
    | 'openspec.sync.completed'
    | 'story.updated'
    | 'change.updated'
    | 'question.created'
    | 'notification.created'
    | 'stream.reset';

  export interface SseEnvelope<T = Record<string, unknown>> {
    id: string | null; // "<epoch>-<seq>" para eventos de dominio; null para "stream.reset"
    event: SseEventType;
    project_key: string | null;
    project_id: string | null;
    timestamp: string; // ISO-8601 UTC con sufijo "Z"
    data: T;
  }
  ```
- **Payloads de dominio emitidos por el backend**:
  - `openspec.sync.completed`: `{ project_key, project_id, openspec_version, has_changes, diff_counters, last_synced_at }`
  - `story.updated`: `{ story_id, story_key, action, status, pipeline_stage, prev_status, prev_pipeline_stage }`
  - `change.updated`: `{ change_id, change_key, change_slug, story_id, repository_name, action, phase, prev_phase, tasks_completed, tasks_total }`
  - `question.created`: `{ question_id, story_id, change_id, story_key, change_key, phase, question_type, is_blocking, status }`
  - `notification.created`: `{ notification_id, category, event_type, severity, title, badge_label, story_key, change_key, change_slug, repository_name }`
  - `stream.reset` (`id: null`, fuera del buffer de replay): `{ reason: 'last_event_id_expired' | 'slow_consumer_overflow' }`

### 1.2. Notificaciones (`app/notifications_api.py`, `app/schemas.py`, `app/notifications.py`)

> **Nota contractual verificada**: los endpoints reales de listado y marcado masivo llevan prefijo `/projects/{project_ref}/` (a diferencia del resumen abreviado de la historia). El frontend consumirá **exclusivamente** las rutas reales:

| Endpoint | Auth / RBAC | Entrada | Respuesta |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/projects/{project_ref}/notifications` | `require_project_role("VIEWER")` | Query: `category?` (`GITHUB_PR \| OPENSPEC_CHANGE \| QUESTION \| SYSTEM`), `unread_only?: boolean`, `q?: string`, `limit?: number` (`1..200`, default `50`), `offset?: number` (`>= 0`) | `200 OK` `NotificationsListResponse` |
| `PATCH /api/v1/notifications/{notification_id}/read` | `get_current_user` + `VIEWER` sobre el proyecto de la notificación | Sin body | `200 OK` `NotificationResponse` (`404 NOTIFICATION_NOT_FOUND` si no existe) |
| `POST /api/v1/projects/{project_ref}/notifications/read-all` | `require_project_role("VIEWER", require_user=True)` | Body JSON opcional `{ category?: NotificationCategory \| null }` | `200 OK` `{ project_key, marked_read_count, read_at }` |

- **Esquemas exactos**:
  ```ts
  export type NotificationCategory = 'GITHUB_PR' | 'OPENSPEC_CHANGE' | 'QUESTION' | 'SYSTEM';
  export type NotificationSeverity = 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';

  export interface NotificationItem {
    id: string;
    project_id: string;
    story_id: string | null;
    change_id: string | null;
    repository_id: string | null;
    question_id: string | null;
    category: NotificationCategory;
    event_type: string;
    severity: NotificationSeverity | string;
    title: string;
    message: string;
    badge_label: string | null;
    story_key: string | null;
    change_key: string | null;
    change_slug: string | null;
    repository_name: string | null;
    metadata: Record<string, unknown>;
    is_read: boolean;
    read_at: string | null;
    created_at: string;
  }

  export interface NotificationCounts {
    all: number;
    unread: number;
    GITHUB_PR: number;
    OPENSPEC_CHANGE: number;
    QUESTION: number;
    SYSTEM: number;
  }

  export interface NotificationOperationalSummary {
    active_blockers_count: number;
    pending_prs_count: number;
    last_synced_at: string | null;
  }

  export interface NotificationsListResponse extends PaginatedResponse<NotificationItem> {
    counts: NotificationCounts;
    summary: NotificationOperationalSummary;
  }

  export interface NotificationReadAllResponse {
    project_key: string;
    marked_read_count: number;
    read_at: string;
  }
  ```
- **Metadata real emitida para `GITHUB_PR` (`app/github_sync.py`)**:
  - `CI_FAILED`: `dedup_key`, `workflow_name`, `commit_sha`, `conclusion`, `external_check_id`, `check_url`.
  - `PR_READY`: `dedup_key`, `pr_number`, `pr_url`, `artifact_version`, `target_branch`, `head_sha`.

### 1.3. Estado de Canal Telegram (`GET /api/v1/projects/{project_ref}/settings`)

La tarjeta `Canal Telegram` en `node_6434122153811613878` reutiliza `useProjectSettingsQuery(projectKey)` (RBAC `VIEWER`), leyendo exclusivamente `telegram_chat_id`, `has_telegram_bot_token` y los toggles `alert_human_blockers` / `telegram_notify_*` (`[S1]`, sin exponer nunca tokens en claro ni inventar handles como `@npf_opendata_ops`).

---

## 2. Arquitectura Frontend y Flujo SSE

```mermaid
sequenceDiagram
    participant App as App / RealtimeEventsProvider
    participant API as npf-svc-core-manager (/api/v1)
    participant ES as EventSource
    participant QC as TanStack Query Cache
    participant UI as Views & NotificationsView

    App->>API: POST /events/stream-ticket {} (Bearer via apiClient)
    API-->>App: 201 { ticket, expires_at, ttl_seconds }
    App->>ES: new EventSource(/events/openspec-sync?ticket=...&last_event_id=...)
    ES-->>App: onopen (state = CONNECTED, polling paused)
    ES-->>App: event: notification.created / change.updated / ...
    App->>App: Guardar lastEventId = envelope.id
    App->>QC: invalidateQueries (acotado por project_key si existe)
    QC-->>UI: Refetch automático de queries activas
    alt stream.reset (id = null)
        ES-->>App: event: stream.reset { reason }
        App->>App: Limpiar lastEventId + invalidateQueries activas
    else onerror (red / ticket expirado / 5xx)
        ES-->>App: onerror
        App->>ES: es.close() (no reutilizar ticket gastado)
        App->>App: state = RECONNECTING -> POLLING fallback
        App->>API: Backoff exponencial -> POST /events/stream-ticket (ticket nuevo)
    end
```

### 2.1. Decisiones Clave de Diseño

1. **Una sola conexión SSE global por sesión autenticada (no por ruta)**:
   - Se monta `<RealtimeEventsProvider>` dentro de `src/App.tsx` (no dentro de `AuthProvider`), para evitar churn de tickets al navegar entre vistas y **sin romper `AuthRouting.test.tsx`** (que espera `fetch` sin invocaciones al montar `<AuthProvider><Header /></AuthProvider>` en tests unitarios).
   - Se activa únicamente cuando `isAuthenticated === true` y `user?.must_change_password !== true`.
   - Solicita un ticket sin `project_key` (`{}`): `npf-svc-core-manager` filtra automáticamente los eventos a las membresías del usuario (`_get_allowed_project_ids`). `eventsService.requestStreamTicket(projectKey?)` acepta `projectKey` opcional para reutilización futura.
2. **Prohibición de auto-reconexión nativa con ticket gastado**:
   - Los tickets en `StreamTicketStore` se consumen con `pop()` (un solo uso). Si `EventSource` reintentara automáticamente la misma URL `?ticket=<usado>`, el backend respondería `401 UNAUTHORIZED` indefinidamente.
   - Por tanto, en `onerror`: se invoca `eventSource.close()` de inmediato, se pasa a estado `RECONNECTING` (o `POLLING` tras agotar el umbral inicial o cuando `typeof EventSource === 'undefined'`), se programa un reintento con *backoff* exponencial acotado (`1000 ms`, `2000 ms`, `4000 ms`, `8000 ms`, `15000 ms`, tope `30000 ms`, con *reset* del contador al recibir `onopen`) pidiendo un **ticket fresco** vía `POST /api/v1/events/stream-ticket` y enviando `last_event_id` si existe.
   - Si `stream-ticket` responde `403`, se detienen reintentos automáticos en esa sesión y se mantiene modo `POLLING` degradado. Si responde `401` tras el *single-flight refresh* de `apiClient`, `AuthContext` cierra sesión y el desmontaje/efecto cancela el stream.
3. **Fallback automático a polling degradado**:
   - `RealtimeEventsContext` expone `useRealtimeRefetchInterval(fallbackMs: number): number | false`.
   - Cuando `connectionState === 'CONNECTED'`, retorna `false` (cero polling duplicado).
   - En cualquier otro estado (`IDLE`, `CONNECTING`, `RECONNECTING`, `POLLING`), retorna `fallbackMs` (ej. `4000 ms` en notificaciones, dashboard, cockpit, kanban, changes y preguntas; `8000 ms` en grafo de repositorios).
   - Cuando no existe proveedor montado (p. ej. render aislado en pruebas unitarias de un componente), el hook devuelve `fallbackMs` de forma segura.
4. **Matriz de invalidación TanStack Query**:
   Todas las invalidaciones verifican si `envelope.project_key` es string no vacío para acotar la clave cuando aplica (y preservan coincidencia por prefijo de TanStack Query):

   | Evento SSE | Claves invalidadas (`project_key = pk`) |
   | :--- | :--- |
   | `openspec.sync.completed` | `['projects']`, `['projects_summary']`, `['project', pk]`, `['project_dashboard', pk]`, `['changes', pk]`, `['stories', pk]`, `['repositories', pk]`, `['repository_graph', pk]`, `['project_constitution', pk]`, `['notifications', pk]` |
   | `story.updated` | `['stories', pk]`, `['project_dashboard', pk]`, `['projects']`, `['projects_summary']`, `['project', pk]`, `['notifications', pk]` |
   | `change.updated` | `['changes', pk]`, `['change_detail']`, `['stories', pk]`, `['project_dashboard', pk]`, `['projects']`, `['projects_summary']`, `['notifications', pk]` |
   | `question.created` | `['questions']`, `['stories', pk]`, `['changes', pk]`, `['project_dashboard', pk]`, `['projects']`, `['projects_summary']`, `['notifications', pk]` |
   | `notification.created` | `['notifications', pk]`, `['project_dashboard', pk]`, `['projects']`, `['projects_summary']` |
   | `stream.reset` | Limpia `lastEventIdRef.current = null` e invalida `['projects']`, `['projects_summary']`, `['project_dashboard']`, `['stories']`, `['changes']`, `['questions']`, `['notifications']` |

   *(Si `envelope.project_key` es `null` o vacío, las claves por proyecto se invalidan por prefijo global `['stories']`, `['changes']`, `['notifications']`, etc.)*
5. **Preservación de seguridad (`[S1]`, `[S2]`)**:
   - No se persisten tickets SSE en `localStorage` ni `sessionStorage`; viven únicamente en memoria efímera del closure de conexión.
   - No se registran tokens ni tickets completos en `console.log` o mensajes de error UI.
   - Las URLs externas (`metadata.check_url`, `metadata.pr_url`) se validan mediante helper `resolveSafeExternalUrl(raw)` que solo permite esquemas `https:` y `http:` (descartando `javascript:`, `data:`, etc.).
   - Si el servidor devuelve `401`/`403` o `5xx` al consultar o marcar notificaciones, se presenta un mensaje sanitizado vía `ApiError` sin exponer stack traces.

---

## 3. Diseño de `NotificationsView` y Fidelidad Stitch (`[A4]`)

- **Proyecto Stitch**: `projects/17060361252442863318` (*np-factory*, `DESIGN_V2`)
- **Pantalla Stitch**: `node_6434122153811613878` (*Centro de Notificaciones - OD*)
- **Ruta SPA**: `/projects/:projectKey/notifications` (bajo `<RequireAuth />` en `src/App.tsx`).

### 3.1. Mapa de Contenedores (`data-container`, `kebab-case`)

| Contenedor | Rol en UI |
| :--- | :--- |
| `notifications-view` | Raíz de la vista de notificaciones (ya referenciado en `node_6434122153811613878` y `05-frontend-web.md`). |
| `notifications-header` | Franja superior con botón de retorno al Cockpit, clave del proyecto, `<h1>Centro de Notificaciones</h1>`, subtítulo, badge SSE, `Preferencias` (`#sec-webhooks`) y `Marcar todo como leído`. |
| `notifications-sse-status` | Indicador en tiempo real del canal SSE (`Live` / `Reconectando` / `Polling`). |
| `notifications-sidebar` | Columna izquierda (`lg:col-span-3`): filtros, resumen operativo y canal Telegram. |
| `notifications-filters` | 6 filtros con contadores reales desde `response.counts`: `Todas` (`all`), `No leídas` (`unread`), `GitHub & PRs` (`GITHUB_PR`), `Changes OpenSpec` (`OPENSPEC_CHANGE`), `Preguntas` (`QUESTION`), `Sistema` (`SYSTEM`). |
| `notifications-summary-card` | Resumen operativo respaldado por `response.summary`: `active_blockers_count`, `pending_prs_count`, `last_synced_at` y estado del stream. |
| `notifications-telegram-card` | Estado real del canal Telegram (`useProjectSettingsQuery`): badge `Activo` (si `telegram_chat_id` y `has_telegram_bot_token`) vs `Inactivo` / `Sin configurar`, `telegram_chat_id` y enlace `Configurar canal` hacia `/projects/:projectKey/settings#sec-webhooks`. |
| `notifications-feed` | Columna derecha (`lg:col-span-9`): búsqueda, feedback, grupos temporales, paginación y estados vacío/error. |
| `notifications-search-bar` | Input `q` con *debounce* `250 ms` y etiqueta `${items.length} de ${total}` (o `${total} eventos mostrados`). |
| `notifications-feedback` | Banner inline accesible (`role="alert"` / `role="status"`) para errores o confirmaciones de `read` / `read-all`. |
| `notifications-group` | Bloque temporal con `data-group="today" \| "yesterday" \| "YYYY-MM-DD"` (`Hoy`, `Ayer` y fechas anteriores en español). |
| `notification-item` | Tarjeta de notificación con `data-category` y `data-unread`, icono/estilo por severidad/categoría, punto azul de no leída, `badge_label`, metadatos `GITHUB_PR` (`workflow_name`, `commit_sha` corto, `pr_number`, `artifact_version`), acciones navegables y botón `Marcar como leída`. |
| `notifications-pagination` | Controles `Anterior` / `Siguiente` cuando `total > limit`. |
| `notifications-empty-state` | Estado vacío global vs filtrado (con botón `Limpiar filtros`). |
| `notifications-error-state` | Banner de error accionable con botón `Reintentar`. |
| `app-notifications-link` | Enlace de campana en `Header.tsx` (visible solo en rutas `/projects/:projectKey/*` cuando `!minimal && !forcePasswordChange`). |

### 3.2. Acciones y Navegación Real por Categoría (Sin Rutas Rotas)

| Categoría / `event_type` | Acciones internas válidas | Acción externa sanitizada (si existe) |
| :--- | :--- | :--- |
| `QUESTION` / `BLOCKING_QUESTION_CREATED` | `Responder en Preguntas` -> `/questions?project=${encodedKey}` | — |
| `GITHUB_PR` / `CI_FAILED` | `Ver en Changes & Repos` -> `/projects/${encodedKey}/changes` | `Ver check CI` (`metadata.check_url`) |
| `GITHUB_PR` / `PR_READY` | `Ver en Changes & Repos` -> `/projects/${encodedKey}/changes` | `Ver PR #${pr_number}` (`metadata.pr_url`) |
| `OPENSPEC_CHANGE` / `STORY_STATUS_CHANGED` | `Abrir en Kanban` -> `/projects/${encodedKey}/kanban` | — |
| `OPENSPEC_CHANGE` (otros) | `Inspeccionar ${change_key \|\| change_slug \|\| 'changes'}` -> `/projects/${encodedKey}/changes` | — |
| `SYSTEM` | `Ir al Cockpit` -> `/projects/${encodedKey}` (o `Changes` si trae `change_key`/`change_slug`) | — |

### 3.3. Reglas de Filtrado, Marcado de Lectura y Agrupación Temporal

- **Filtros**:
  - `ALL`: sin `category`, sin `unread_only`.
  - `UNREAD`: `unread_only=true`, sin `category`.
  - `GITHUB_PR` / `OPENSPEC_CHANGE` / `QUESTION` / `SYSTEM`: `category=<VAL>`, `unread_only=false`.
  - Cambiar filtro o búsqueda resetea `offset` a `0`.
- **Marcar como leída**: `PATCH /api/v1/notifications/{id}/read` (deshabilita el botón mientras muta; al éxito invalida `['notifications', projectKey]`).
- **Marcar todo como leído**: `POST /api/v1/projects/{projectKey}/notifications/read-all` con `{}` (marca todas las no leídas del proyecto para el usuario actual, coherente con el texto del botón; se deshabilita cuando `counts.unread === 0` o durante la mutación; al éxito muestra feedback breve con `marked_read_count` e invalida `['notifications', projectKey]`).
- **Agrupación temporal (`notificationUtils.ts`)**:
  - Compara el día calendario **local** de `created_at` contra la fecha de referencia (`now` inyectable en tests):
    - mismo día -> `{ key: 'today', label: 'Hoy', dateLabel: '<dd mmm yyyy>' }`
    - día anterior -> `{ key: 'yesterday', label: 'Ayer', dateLabel: '<dd mmm yyyy>' }`
    - días previos -> `{ key: 'YYYY-MM-DD', label: '<dd mmm yyyy>', dateLabel: 'Anterior' }` (ordenados descendente).
  - Tiempo relativo en español (`hace unos segundos`, `hace N min`, `hace N h`, o `Ayer · HH:MM` / `dd mmm · HH:MM`).

### 3.4. Diferencias Declaradas respecto al Mockup Stitch (`[D1]`, `[A4]`)

- El mockup contiene valores estáticos de demostración (`OD`, `@npf_opendata_ops`, `192.168.31.30:8010`, `CORE MANAGER v1.4.0`, `94% Cobertura`, `12ms`, badge `Telegram · @npf_opendata_ops` en ítems) y enlaces HTML a páginas estáticas aún no enrutadas en la SPA (`DetalleRepositorio.html`, `MapaDeRepositorios.html`). La implementación usa exclusivamente datos vivos del backend y rutas reales de `App.tsx`, omitiendo cualquier recibo simulado de entrega Telegram por ítem.
- La sincronización del mockup en Stitch se realizará **únicamente** con `stitch:update_screen` (en `DESIGN_V2`, `stitch:edit_screens` falla con `Precondition check failed.`).

### 3.5. Scroll de Ancla `#sec-webhooks` en `ProjectSettingsView.tsx`

- En `ProjectSettingsView.tsx`, añadir un `useEffect` que observe `location.hash` y el estado de carga de `settings`: cuando `location.hash` apunta a un ID existente (`#sec-webhooks`, etc.) y la sección ya está montada en el DOM, invocar `scrollIntoView({ behavior: 'smooth', block: 'start' })` (con guarda `typeof el.scrollIntoView === 'function'` para compatibilidad con `jsdom`).

---

## 4. Plan de Archivos

### Nuevos en `npf-web-core-manager`
- `src/services/eventsService.ts`
- `src/services/notificationsService.ts`
- `src/modules/realtime/RealtimeEventsContext.tsx`
- `src/hooks/useNotificationsQuery.ts`
- `src/modules/notifications/notificationUtils.ts`
- `src/modules/notifications/NotificationsView.tsx`
- `src/services/__tests__/eventsService.test.ts`
- `src/services/__tests__/notificationsService.test.ts`
- `src/modules/realtime/__tests__/RealtimeEventsContext.test.tsx`
- `src/modules/notifications/__tests__/NotificationsView.test.tsx`

### Modificados en `npf-web-core-manager`
- `src/types/index.ts`
- `src/App.tsx`
- `src/components/layout/Header.tsx`
- `src/modules/projects/ProjectOperationsDashboard.tsx`
- `src/modules/settings/ProjectSettingsView.tsx`
- `src/hooks/useProjectDashboardQuery.ts`
- `src/hooks/useProjectsListQuery.ts`
- `src/hooks/useProjectsSummaryQuery.ts`
- `src/hooks/useQuestionsInboxQuery.ts`
- `src/hooks/useStoriesBoardQuery.ts`
- `src/hooks/useUngroupedChangesQuery.ts`
- `src/hooks/useRepositoryGraphQuery.ts`
- `src/__tests__/AppAuthIntegration.test.tsx` *(solo si requiere responder a `POST /events/stream-ticket` en su mock)*

### Externos (documentación / Stitch)
- Google Stitch `projects/17060361252442863318` / pantalla `node_6434122153811613878` (vía `stitch:update_screen`)
- `npf-doc-technical-design/docs/05-frontend-web.md` (§3.8, §4, §5.1 fila 17 y §5.2)

---

## 5. Estrategia de Verificación (`[Q3]`, `[Q4]`)

- **Tests unitarios/integración Vitest**:
  - `eventsService.test.ts`: solicitud de ticket con y sin `project_key`, construcción de URL de `EventSource` con `ticket`/`project_key`/`last_event_id` y codificación segura.
  - `RealtimeEventsContext.test.tsx`: conexión exitosa con `EventSource` fake, actualización de `lastEventId`, invalidaciones exactas para los 5 eventos de dominio (acotados por `project_key` y fallback global), limpieza de cursor + invalidación en `stream.reset`, cierre de `EventSource` y nuevo ticket en reconexión con backoff, degradación a polling (`useRealtimeRefetchInterval`) ante fallo de ticket / ausencia de `EventSource` / `403`, y pausa cuando no está autenticado o `must_change_password === true`.
  - `notificationsService.test.ts`: query params (`category`, `unread_only`, `q`, `limit`, `offset`), `markRead` (`PATCH /notifications/{id}/read`) y `markAllRead` (`POST /projects/{ref}/notifications/read-all`).
  - `NotificationsView.test.tsx`: agrupación temporal (`Hoy`, `Ayer`, anteriores), filtros con contadores reales incluyendo `GITHUB_PR` (`CI_FAILED`, `PR_READY`, sanitización de `check_url`/`pr_url`), búsqueda con debounce, paginación, `Marcar como leída` y `Marcar todo como leído` (con deshabilitado y errores inline), tarjeta `Canal Telegram`, enlaces `#sec-webhooks`, badge SSE (`Live` / `Polling`), estados `loading`, `empty` (global y filtrado con `Limpiar filtros`) y `error` con `Reintentar`, además de presencia de todos los `data-container` documentados.
- **Checks globales**:
  - `npm test` (`vitest run`) en verde.
  - `npm run build` (`tsc && vite build`) sin errores.
  - `openspec validate npf-web-core-manager-npf-27-1 --strict` en verde.
  - Sincronización verificada en `npf-watcher` (`POST http://127.0.0.1:6001/sync`).
