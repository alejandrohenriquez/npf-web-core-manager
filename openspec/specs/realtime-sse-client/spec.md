# realtime-sse-client Specification

## Purpose

TBD - created by archiving change npf-web-core-manager-npf-27-1. Update Purpose after archive.

## Requirements

### Requirement: Emisión de ticket efímero y conexión EventSource segura
El cliente SSE de `npf-web-core-manager` (`RealtimeEventsProvider` / `eventsService`) SHALL solicitar un ticket efímero de un solo uso mediante `POST /api/v1/events/stream-ticket` a través de `apiClient` (adjuntando `Authorization: Bearer`) y abrir `EventSource` hacia `GET /api/v1/events/openspec-sync?ticket=<ticket>[&project_key=<key>][&last_event_id=<id>]` sin persistir el ticket ni el `access_token` en URLs almacenadas o logs (`[S1]`, `[S2]`).

#### Scenario: Apertura de stream global al existir sesión autenticada válida
- **GIVEN** un usuario autenticado con `must_change_password` distinto de `true`
- **WHEN** se monta `App` con `RealtimeEventsProvider`
- **THEN** el cliente invoca `POST /api/v1/events/stream-ticket` con cuerpo `{}`
- **AND** abre una instancia de `EventSource` hacia `/api/v1/events/openspec-sync?ticket=<ticket>`
- **AND** al dispararse `onopen`, el estado del canal pasa a `CONNECTED` y no almacena el ticket en `localStorage` ni `sessionStorage`

#### Scenario: No apertura de stream sin sesión o durante cambio obligatorio de contraseña
- **GIVEN** el usuario no está autenticado o tiene `must_change_password: true`
- **WHEN** se renderiza `RealtimeEventsProvider`
- **THEN** no se invoca `POST /api/v1/events/stream-ticket` ni se instancia `EventSource`

### Requirement: Reconexión con ticket fresco, Last-Event-ID y manejo de stream.reset
Dado que los tickets SSE en `npf-svc-core-manager` son de un solo uso, ante cualquier error de transporte (`onerror`) el cliente SHALL cerrar inmediatamente la instancia de `EventSource` y reconectar con *backoff* exponencial solicitando un nuevo ticket e incluyendo `last_event_id` cuando haya recibido un evento de dominio previo.

#### Scenario: Reconexión tras error de red preservando last_event_id
- **GIVEN** el stream SSE recibió previamente un evento `notification.created` con `id: "1735000000-4"`
- **WHEN** se dispara `onerror` en el `EventSource` activo
- **THEN** el cliente invoca `close()` sobre la instancia fallida para evitar reutilizar el ticket consumido
- **AND** solicita un nuevo ticket vía `POST /api/v1/events/stream-ticket` tras el retardo de backoff exponencial
- **AND** abre un nuevo `EventSource` incluyendo `ticket=<nuevo_ticket>&last_event_id=1735000000-4`

#### Scenario: Resincronización limpia ante evento stream.reset
- **GIVEN** una conexión SSE activa recibe un frame `event: stream.reset` con `id: null` y `data: { "reason": "last_event_id_expired" }` (o `"slow_consumer_overflow"`)
- **WHEN** el cliente procesa el evento de control
- **THEN** limpia el cursor `last_event_id` almacenado en memoria
- **AND** invalida las cachés principales de TanStack Query (`projects`, `projects_summary`, `project_dashboard`, `stories`, `changes`, `questions`, `notifications`, `repositories_summary`, `repository_detail`) para resincronizar el estado desde REST

### Requirement: Invalidación reactiva de TanStack Query por evento de dominio
El cliente SSE SHALL procesar los 5 eventos de dominio publicados por `npf-svc-core-manager` (`openspec.sync.completed`, `story.updated`, `change.updated`, `question.created` y `notification.created`) e invalidar de forma selectiva las claves de TanStack Query correspondientes, acotándolas por `project_key` cuando el envelope lo incluya.

#### Scenario: Invalidación ante openspec.sync.completed
- **GIVEN** una conexión SSE activa recibe `openspec.sync.completed` con `id: "1735000000-5"` y `project_key: "NPF"`
- **WHEN** se procesa el envelope
- **THEN** actualiza `last_event_id` a `"1735000000-5"`
- **AND** invalida `['projects']`, `['projects_summary']`, `['project', 'NPF']`, `['project_dashboard', 'NPF']`, `['changes', 'NPF']`, `['stories', 'NPF']`, `['repositories', 'NPF']`, `['repositories_summary', 'NPF']`, `['repository_detail', 'NPF']`, `['repository_graph', 'NPF']`, `['project_constitution', 'NPF']` y `['notifications', 'NPF']`

#### Scenario: Invalidación ante story.updated, change.updated, question.created y notification.created
- **GIVEN** una conexión SSE activa recibe eventos para `project_key: "NPF"`
- **WHEN** llega `story.updated`
- **THEN** invalida `['stories', 'NPF']`, `['project_dashboard', 'NPF']`, `['projects']`, `['projects_summary']`, `['project', 'NPF']` y `['notifications', 'NPF']`
- **WHEN** llega `change.updated`
- **THEN** invalida `['changes', 'NPF']`, `['change_detail']`, `['stories', 'NPF']`, `['project_dashboard', 'NPF']`, `['projects']`, `['projects_summary']`, `['repositories', 'NPF']`, `['repositories_summary', 'NPF']`, `['repository_detail', 'NPF']` y `['notifications', 'NPF']`
- **WHEN** llega `question.created`
- **THEN** invalida `['questions']`, `['stories', 'NPF']`, `['changes', 'NPF']`, `['project_dashboard', 'NPF']`, `['projects']`, `['projects_summary']` y `['notifications', 'NPF']`
- **WHEN** llega `notification.created`
- **THEN** invalida `['notifications', 'NPF']`, `['project_dashboard', 'NPF']`, `['projects']` y `['projects_summary']`

### Requirement: Fallback automático a polling degradado
El contexto SSE SHALL exponer `useRealtimeRefetchInterval(fallbackMs)` para que las consultas periódicas desactiven polling redundante cuando el canal está `CONNECTED` y retomen automáticamente `fallbackMs` cuando el canal se degrada o no está disponible.

#### Scenario: Alternancia entre SSE conectado y polling degradado
- **GIVEN** un hook de consulta solicita `useRealtimeRefetchInterval(4000)`
- **WHEN** el estado SSE es `CONNECTED`
- **THEN** el hook retorna `false` (sin polling periódico)
- **WHEN** el navegador no define `EventSource`, falla `POST /api/v1/events/stream-ticket` o el stream cae a `RECONNECTING` / `POLLING`
- **THEN** el hook retorna `4000` para mantener actualizadas las vistas mediante polling degradado

#### Scenario: Respuesta 403 al solicitar stream-ticket detiene reintentos agresivos
- **GIVEN** `POST /api/v1/events/stream-ticket` responde `403 FORBIDDEN`
- **WHEN** el cliente procesa el error
- **THEN** pasa a estado `POLLING` sin programar bucles de reintento infinitos
- **AND** mantiene disponibles los datos mediante polling degradado
