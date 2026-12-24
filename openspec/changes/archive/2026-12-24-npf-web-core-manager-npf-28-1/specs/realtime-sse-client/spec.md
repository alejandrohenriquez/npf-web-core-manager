## MODIFIED Requirements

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
