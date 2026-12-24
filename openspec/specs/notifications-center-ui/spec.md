# notifications-center-ui Specification

## Purpose

TBD - created by archiving change npf-web-core-manager-npf-27-1. Update Purpose after archive.

## Requirements

### Requirement: Ruta protegida /projects/:projectKey/notifications alineada a Stitch
La aplicación SHALL exponer la ruta protegida `/projects/:projectKey/notifications` bajo `RequireAuth` renderizando `NotificationsView` (`data-container="notifications-view"`), fiel al diseño canónico Google Stitch **`node_6434122153811613878` (*Centro de Notificaciones - OD*)** en `projects/17060361252442863318`, con todos sus contenedores `data-container` nombrados en `kebab-case` (`[A4]`).

#### Scenario: Renderizado de la vista con datos vivos y contadores reales
- **GIVEN** un usuario autenticado con acceso al proyecto `NPF` navega a `/projects/NPF/notifications`
- **AND** `GET /api/v1/projects/NPF/notifications` responde con `NotificationsListResponse` (`items`, `total`, `limit`, `offset`, `counts`, `summary`)
- **WHEN** termina la carga
- **THEN** se renderizan `notifications-header`, `notifications-sse-status`, `notifications-sidebar`, `notifications-filters`, `notifications-summary-card`, `notifications-telegram-card`, `notifications-feed` y `notifications-search-bar`
- **AND** los contadores de los 6 filtros (`Todas`, `No leídas`, `GitHub & PRs`, `Changes OpenSpec`, `Preguntas`, `Sistema`) reflejan exactamente `counts.all`, `counts.unread`, `counts.GITHUB_PR`, `counts.OPENSPEC_CHANGE`, `counts.QUESTION` y `counts.SYSTEM`
- **AND** `notifications-summary-card` muestra `summary.active_blockers_count`, `summary.pending_prs_count`, `summary.last_synced_at` y el estado del canal SSE (`Live` / `Reconectando` / `Polling`)

#### Scenario: Navegación desde Cockpit y enlace cruzado a #sec-webhooks
- **GIVEN** el usuario se encuentra en `/projects/NPF` o `/projects/NPF/notifications`
- **WHEN** hace clic en `Notificaciones` en `cockpit-header` o en `app-notifications-link` en `Header`
- **THEN** navega a `/projects/NPF/notifications`
- **AND** dentro de `notifications-header` (*Preferencias*) y `notifications-telegram-card` (*Configurar canal*) los enlaces apuntan a `/projects/NPF/settings#sec-webhooks`
- **AND** `ProjectSettingsView` desplaza suavemente la sección `sec-webhooks` a la vista cuando `location.hash === '#sec-webhooks'`

### Requirement: Filtros, búsqueda, paginación y categoría GITHUB_PR
La vista `NotificationsView` SHALL consultar `GET /api/v1/projects/{project_ref}/notifications` pasando `category`, `unread_only`, `q`, `limit` y `offset`, y SHALL soportar la categoría `GITHUB_PR` (`CI_FAILED` y `PR_READY`) sanitizando cualquier URL externa (`[S1]`, `[D1]`).

#### Scenario: Filtrado por categoría GITHUB_PR y No leídas
- **GIVEN** el usuario pulsa el filtro `GitHub & PRs`
- **WHEN** se actualiza la consulta
- **THEN** se invoca `GET /api/v1/projects/NPF/notifications` con `category=GITHUB_PR`, `unread_only=false` y `offset=0`
- **AND** al pulsar `No leídas`, se invoca con `unread_only=true`, sin `category`, y `offset=0`

#### Scenario: Renderizado seguro de eventos GITHUB_PR (CI_FAILED y PR_READY)
- **GIVEN** una notificación tiene `category: "GITHUB_PR"`, `event_type: "CI_FAILED"` y `metadata` con `workflow_name`, `commit_sha: "a8f3d1209"`, `conclusion: "failure"` y `check_url: "https://github.com/org/repo/actions/runs/1"`
- **WHEN** se renderiza su `notification-item`
- **THEN** muestra el título, `badge_label`, workflow, SHA corto (`a8f3d12`), enlace externo seguro con `rel="noopener noreferrer"` y enlace interno hacia `/projects/NPF/changes`
- **AND** si `metadata.check_url` o `metadata.pr_url` usa un esquema distinto de `http:`/`https:` (p. ej. `javascript:`), no se renderiza el enlace externo

#### Scenario: Búsqueda con debounce y paginación
- **GIVEN** el usuario escribe `PR #142` en `notifications-search-bar`
- **WHEN** transcurre el debounce de búsqueda
- **THEN** se invoca `GET /api/v1/projects/NPF/notifications` con `q=PR #142` y `offset=0`
- **AND** cuando `total > limit`, `notifications-pagination` permite avanzar y retroceder mediante `Anterior` y `Siguiente`

### Requirement: Agrupación temporal y acciones de lectura persistidas
La vista `NotificationsView` SHALL agrupar las notificaciones recibidas por fecha calendario local (**`Hoy`**, **`Ayer`** y grupos de fechas anteriores en orden descendente) y persistir el estado de lectura mediante `PATCH /api/v1/notifications/{id}/read` y `POST /api/v1/projects/{project_ref}/notifications/read-all`.

#### Scenario: Agrupación temporal en Hoy, Ayer y anteriores
- **GIVEN** existen notificaciones creadas hoy, ayer y hace 5 días
- **WHEN** se renderiza `notifications-feed`
- **THEN** se muestran encabezados `notifications-group` diferenciados para `Hoy` (`data-group="today"`), `Ayer` (`data-group="yesterday"`) y la fecha anterior (`data-group="YYYY-MM-DD"`) en orden cronológico descendente

#### Scenario: Marcar notificación individual como leída y marcar todo como leído
- **GIVEN** existen 2 notificaciones no leídas (`is_read: false`)
- **WHEN** el usuario pulsa `Marcar como leída` en una notificación
- **THEN** se invoca `PATCH /api/v1/notifications/{id}/read` y se invalida `['notifications', 'NPF']`
- **WHEN** el usuario pulsa `Marcar todo como leído` en `notifications-header`
- **THEN** se invoca `POST /api/v1/projects/NPF/notifications/read-all` con `{}`
- **AND** se muestra confirmación en `notifications-feedback` con `marked_read_count` y se invalida `['notifications', 'NPF']`
- **AND** cuando `counts.unread === 0`, el botón `Marcar todo como leído` permanece deshabilitado

### Requirement: Tarjeta Canal Telegram sin secretos ni datos simulados
La tarjeta `notifications-telegram-card` SHALL consumir `GET /api/v1/projects/{project_ref}/settings` (RBAC `VIEWER`) mostrando únicamente estado booleano (`has_telegram_bot_token`), `telegram_chat_id` y enlace hacia `/projects/:projectKey/settings#sec-webhooks`, sin exponer secretos ni inventar confirmaciones de envío por notificación (`[S1]`, `[D1]`).

#### Scenario: Proyecto con Telegram configurado vs sin configurar
- **GIVEN** `GET /api/v1/projects/NPF/settings` retorna `has_telegram_bot_token: true` y `telegram_chat_id: "-100123456"`
- **WHEN** se renderiza `notifications-telegram-card`
- **THEN** muestra el badge `Activo` y `-100123456` sin mostrar ningún token ni texto fijo de ejemplo
- **AND** si `has_telegram_bot_token: false` o `telegram_chat_id: null`, muestra `Sin configurar` y el enlace `Configurar canal` hacia `/projects/NPF/settings#sec-webhooks`

### Requirement: Estados UI loading, empty y error con Reintentar
La vista `NotificationsView` SHALL implementar los estados obligatorios de carga, vacío y error (`05-frontend-web.md` §3.9) preservando el shell y la navegación del proyecto.

#### Scenario: Estados loading, vacío global, vacío filtrado y error de red
- **GIVEN** la consulta `GET /api/v1/projects/NPF/notifications` está en progreso
- **WHEN** se renderiza la vista
- **THEN** se muestra un indicador/esqueleto de carga sin desmontar `notifications-header`
- **GIVEN** la consulta responde `items: []` y `counts.all: 0`
- **THEN** `notifications-empty-state` muestra el mensaje de bandeja sin notificaciones aún
- **GIVEN** la consulta responde `items: []` con un filtro o búsqueda activa
- **THEN** `notifications-empty-state` muestra un mensaje de cero coincidencias y un botón `Limpiar filtros`
- **GIVEN** la consulta falla con error HTTP o de red
- **THEN** `notifications-error-state` muestra un mensaje sanitizado sin trazas ni secretos y un botón `Reintentar` que relanza la consulta
