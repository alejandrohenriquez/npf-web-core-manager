# questions-inbox-ui Specification

## Purpose

TBD - created by archiving change npf-web-core-manager-npf-31-1. Update Purpose after archive.

## Requirements

### Requirement: Consulta y contadores reales en Bandeja Global de Preguntas (`/questions`)
La vista `/questions` (`questions-view`) SHALL consultar `GET /api/v1/questions` y `/questions/summary` enviando `status` (solo listado), `project_key`, `repository_name`, `is_blocking`, `phase` y `q`, omitiendo vacíos o `ALL` (`[A1]`, `[A3]`, `[D1]`). Ambas usan `['questions']` y `useRealtimeRefetchInterval(4000)`.

#### Scenario: Carga inicial con filtro por defecto OPEN y contadores del servidor
- **GIVEN** un usuario autenticado navega a `/questions` sin query params
- **WHEN** `QuestionsInboxView` se monta
- **THEN** invoca `GET /api/v1/questions?status=OPEN`
- **AND** invoca `GET /api/v1/questions/summary` sin el parámetro `status`
- **AND** `questions-filter-bar` muestra los 5 chips (`Todas`, `Pendientes (OPEN)`, `Por aplicar (ANSWERED)`, `Aplicadas (APPLIED)`, `Descartadas (DISMISSED)`) con sus contadores exactos devueltos por `/questions/summary`

#### Scenario: Cambio a estado APPLIED o DISMISSED consulta el servidor
- **GIVEN** la bandeja está mostrando preguntas `OPEN`
- **WHEN** el usuario selecciona el chip `Aplicadas (APPLIED)`
- **THEN** la URL se actualiza con `?status=APPLIED` usando `replace`
- **AND** se invoca `GET /api/v1/questions?status=APPLIED` manteniendo sincronizado el resto de filtros activos incluyendo `phase` y `q`

### Requirement: Filtros multi-criterio y sincronización con `?project=` y `?status=`
`questions-filter-bar` SHALL ofrecer filtros por **Estado**, **Proyecto** (desde `GET /api/v1/projects?limit=200`, sincronizado con `?project=`), **Repositorio** (desde `GET /api/v1/projects/{projectKey}/repositories` con proyecto activo o derivado de las filas en vista global sin N+1), **Fase** (`DISCOVERY`, `PROPOSAL`, `SPECS`, `DESIGN`, `TASKS`, `APPLY`), switch **Solo Bloqueantes**, búsqueda `q` (*debounce* `250 ms`) y `Limpiar filtros` (`[D1]`, `[A3]`).

#### Scenario: Navegación entrante con `?project=NPF&status=OPEN` desde Dashboard, Cockpit, Notificaciones o Telegram
- **GIVEN** el usuario abre `/questions?project=NPF&status=OPEN`
- **WHEN** se renderiza la bandeja
- **THEN** el selector de Proyecto queda fijado en `NPF` y el chip de estado en `OPEN`
- **AND** `questions-header` muestra contexto de `NPF` y enlace para volver a `/projects/NPF`
- **AND** se invocan `GET /api/v1/questions?status=OPEN&project_key=NPF`, `GET /api/v1/questions/summary?project_key=NPF` y `GET /api/v1/projects/NPF/repositories`

#### Scenario: Cambio de proyecto limpia el filtro de repositorio y actualiza la URL
- **GIVEN** la vista tiene `?project=NPF` y `repository_name=npf-web-core-manager`
- **WHEN** el usuario cambia el selector de Proyecto a `P12NT` (o a `Todos los proyectos`)
- **THEN** `repository_name` se reinicia a vacío para evitar filtros huérfanos
- **AND** la URL refleja `?project=P12NT` (o elimina `project` al volver a `Todos los proyectos`)

#### Scenario: Limpiar filtros restaura vista amplia
- **GIVEN** existen filtros activos (`project`, `repository_name`, `phase`, `is_blocking` o `q`) que arrojan 0 coincidencias
- **WHEN** el usuario hace clic en `Limpiar filtros`
- **THEN** se reinician `project_key`, `repository_name`, `phase`, `is_blocking`, `q` y `status` pasa a `ALL` (actualizando la URL) para evitar permanecer en una vista vacía filtrada

### Requirement: Tarjeta `question-card` con claves legibles, autoría y recomendaciones
Cada `question-card` SHALL mostrar `project_key`, `story_key`, `change_key` y `repository_name` enlazados a rutas SPA URL-encoded (incluyendo `/projects/:key/stories/:story`), `phase`, badge `Bloqueante`, estado, `asked_by`, fecha, contexto vía `SafeMarkdownContent` (con modo compacto y Mermaid SVG seguro `[S1]`) y respuesta con etiquetas resueltas, `answered_by` y `answered_at` (`[D1]`, `[D2]`, `[A4]`).

#### Scenario: Renderizado de pregunta OPEN con jerarquía completa y opción recomendada
- **GIVEN** una pregunta `OPEN` con `project_key: "NPF"`, `story_key: "NPF-49"`, `change_key: "NPF-49.1"`, `repository_name: "npf-web-core-manager"`, `phase: "DESIGN"`, `is_blocking: true`, `asked_by: "ANTIGRAVITY"` y una opción con `is_recommended: true`
- **WHEN** se renderiza `question-card`
- **THEN** muestra enlaces hacia `/projects/NPF`, `/projects/NPF/stories/NPF-49`, `/projects/NPF/changes/NPF-49.1` y `/projects/NPF/repositories/npf-web-core-manager`
- **AND** muestra `DESIGN`, el badge `Bloqueante`, `OPEN` y la autoría `ANTIGRAVITY`
- **AND** la opción recomendada exhibe el badge exacto `Recomendado por Antigravity` y aparece preseleccionada en `SINGLE_SELECT` / `MULTI_SELECT`

#### Scenario: Contexto Markdown con bloque Mermaid renderizado de forma segura
- **GIVEN** una pregunta contiene en `context` un bloque Mermaid etiquetado o sin etiqueta
- **WHEN** se renderiza `question-card`
- **THEN** delega el renderizado a `SafeMarkdownContent` mostrando `[data-container="mermaid-diagram-block"]` con SVG sanitizado (`securityLevel: "strict"`), conmutador `Diagrama | Código` y botón `Copiar`
- **AND** al cambiar a `Código` o ante un error de sintaxis muestra `[data-container="mermaid-source-block"]` (con aviso inline `role="alert"` si falla) sin ejecutar código arbitrario (`[S1]`)

### Requirement: Trazabilidad de aplicación para preguntas `APPLIED`
Para preguntas con `status: "APPLIED"`, `question-card` SHALL omitir el formulario de respuesta y renderizar `question-applied-trace` con `applied_note`, `applied_at` y chips monospace para cada ruta en `applied_files`, sin crear hipervínculos ficticios al sistema de archivos (`[D2]`, `[D3]`).

#### Scenario: Renderizado de pregunta APPLIED con trazabilidad de aplicación
- **GIVEN** una pregunta con `status: "APPLIED"`, `selected_options: ["opt_a"]`, `answer_text: "Usar contrato actual"`, `answered_by: { name: "Andrea Torres", role: "ARCHITECT", ... }`, `applied_note: "Aplicada en spec y diseño"`, `applied_at: "2026-12-24T05:00:00Z"` y `applied_files: ["openspec/changes/demo/design.md", "openspec/changes/demo/specs/ui/spec.md"]`
- **WHEN** se renderiza `question-card`
- **THEN** no renderiza el formulario interactivo `question-answer-form`
- **AND** muestra la etiqueta legible de `opt_a`, el texto `"Usar contrato actual"`, la autoría `"Andrea Torres"` (`ARCHITECT`) y el bloque `question-applied-trace` con `"Aplicada en spec y diseño"`, la fecha de aplicación y chips monospace para ambos archivos

### Requirement: Respuesta, confirmación de descarte y manejo sanitizado de errores
`question-answer-form` SHALL soportar `SINGLE_SELECT` (`radio`), `MULTI_SELECT` (`checkbox`) y `FREE_TEXT`, impedir envíos vacíos, exigir confirmación inline (`question-dismiss-confirm`) antes de descartar y preservar el borrador ante fallos sanitizados en `question-card-error` (`[S1]`). Tras mutación exitosa SHALL invalidar `['questions']`, `['stories']`, `['changes']`, `['projects']`, `['projects_summary']` y `['project_dashboard']`.

#### Scenario: Usuario ARCHITECT responde pregunta OPEN exitosamente
- **GIVEN** el usuario tiene rol `ARCHITECT` en `NPF` (proyecto `ACTIVE`) y una pregunta `OPEN` de tipo `SINGLE_SELECT`
- **WHEN** selecciona una opción, añade una nota y pulsa `Enviar Respuesta`
- **THEN** se invoca `PATCH /api/v1/questions/{id}/answer` con `selected_options` y `answer_text`
- **AND** se invalidan las cachés `['questions']`, `['stories']`, `['changes']`, `['projects']`, `['projects_summary']` y `['project_dashboard']`

#### Scenario: Descarte con confirmación inline en dos pasos
- **GIVEN** un usuario autorizado visualiza una pregunta `OPEN`
- **WHEN** hace clic en `Descartar`
- **THEN** no se llama aún a `PATCH /api/v1/questions/{id}/dismiss` y aparece `question-dismiss-confirm` con botones `Confirmar descarte` y `Cancelar`
- **AND** solo al pulsar `Confirmar descarte` se invoca `PATCH /api/v1/questions/{id}/dismiss`

#### Scenario: Error 403 o 409 al responder o descartar preserva el borrador y sanitiza el mensaje
- **GIVEN** el usuario escribió una respuesta y `PATCH /api/v1/questions/{id}/answer` responde `409 PROJECT_ARCHIVED_READ_ONLY` o `403 FORBIDDEN`
- **WHEN** se procesa el error
- **THEN** se muestra un mensaje claro en español dentro de `question-card-error` (`role="alert"`) sin trazas, IPs fijas ni secretos
- **AND** no se pierde la selección ni el texto escrito por el usuario

### Requirement: RBAC *fail-closed* `ARCHITECT+` y bloqueo `ARCHIVED`
La bandeja y cada tarjeta SHALL restringir responder/descartar a `OWNER | ARCHITECT | is_system_admin` (solo `is_system_admin` cuando `project_key` sea nulo) evaluado *fail-closed* con `useUserProfileQuery()`, y bloquear mutaciones cuando el proyecto esté `ARCHIVED` (`[S2]`).

#### Scenario: Usuario VIEWER, DEVELOPER o proyecto ARCHIVED queda en modo solo lectura
- **GIVEN** el perfil del usuario es `VIEWER` o `DEVELOPER` en `NPF` (o la carga de `/users/me` falló), o el proyecto `NPF` tiene `status: "ARCHIVED"`
- **WHEN** se renderiza `/questions?project=NPF` o una tarjeta `OPEN` de `NPF`
- **THEN** se muestra `questions-readonly-banner` cuando `NPF` está seleccionado como filtro
- **AND** los controles de selección, textarea, `Enviar Respuesta` y `Descartar` quedan deshabilitados con aviso explicativo sin disparar peticiones PATCH

### Requirement: Fidelidad visual y trazabilidad `data-container` con Stitch (`[A4]`)
La bandeja `/questions` SHALL conservar los `data-container` canónicos de Stitch `node_e1430b2a3b5e4496bbfa52dc9445002c` y declarar en `design.md` y `npf-doc-technical-design/docs/05-frontend-web.md` los contenedores React `kebab-case` adicionales y todas las divergencias guiadas por contrato.

#### Scenario: Presencia de contenedores canónicos `kebab-case` en el DOM
- **GIVEN** un usuario autenticado abre `/questions` con datos cargados
- **WHEN** se inspecciona el árbol DOM renderizado
- **THEN** existen `questions-view`, `questions-header`, `questions-inbox`, `questions-filter-bar`, `questions-cards-list`, `question-card` y `question-answer-form` (en preguntas `OPEN`)
- **AND** no existe el conmutador simulado `Datos | Vacío | Error red` ni direcciones IP fijas del mockup

### Requirement: Question Answer Source Audit Badge and HUMAN_WEB Submission
`questionsService.answerQuestion` SHALL default `answer_source` to `"HUMAN_WEB"`. `QuestionInteractiveCard` SHALL render `data-container="question-answer-source-badge"` for `ANSWERED`/`APPLIED` questions (and `DISMISSED` if non-null) even when `answered_by` is `null`, hiding it when `OPEN` or `answer_source` is `null` (`[D2]`, `[A4]`).

#### Scenario: Answering a question from web sends HUMAN_WEB answer_source
- **GIVEN** an authenticated `ARCHITECT` submits an answer in `QuestionInboxList` or `QuestionsInboxView`
- **WHEN** `questionsService.answerQuestion` executes without an explicit override
- **THEN** `PATCH /api/v1/questions/{id}/answer` sends JSON body including `selected_options`, `answer_text`, and `answer_source: "HUMAN_WEB"`

#### Scenario: Render answer_source badge for HUMAN_WEB, AUTO_RECOMMENDED, and SERVICE_TOKEN
- **GIVEN** answered or applied questions with `answer_source` equal to `"HUMAN_WEB"`, `"AUTO_RECOMMENDED"`, and `"SERVICE_TOKEN"` (including `answered_by: null`)
- **WHEN** `QuestionInteractiveCard` renders each card
- **THEN** each displays `question-answer-source-badge` with distinct Spanish labels and styling containing the exact enum code (`HUMAN_WEB`, `AUTO_RECOMMENDED`, or `SERVICE_TOKEN`) even when `answered_by` is absent

#### Scenario: Omit answer_source badge for OPEN or pre-022 null records
- **GIVEN** an `OPEN` question with `answer_source: null` and a pre-`022` `APPLIED` question with `answer_source: null`
- **WHEN** `QuestionInteractiveCard` renders both cards
- **THEN** neither card renders `question-answer-source-badge`

### Requirement: Delegación SQL de `phase` y `q` en `/questions` y `/questions/summary`
`questionsService`, `useQuestionsInboxQuery` y `QuestionsInboxView` SHALL enviar `phase` (uppercase, omitiendo vacío/`ALL`) y `q` (trim, omitiendo vacío) tanto a `GET /api/v1/questions` como a `GET /api/v1/questions/summary`, renderizando las filas del servidor sin filtrado local ni aviso compensatorio (`[A1]`, `[A3]`, `[D1]`).

#### Scenario: Filtrado server-side por `phase` y búsqueda textual `q` con debounce
- **GIVEN** la bandeja `/questions?project=NPF&status=OPEN` está cargada
- **WHEN** el usuario selecciona la fase `DESIGN` y escribe `"  specs/ui/spec.md  "` en el buscador
- **THEN** tras un debounce de `250 ms` en `q`, `questionsService.getQuestions` recibe `{ status: 'OPEN', project_key: 'NPF', phase: 'DESIGN', q: 'specs/ui/spec.md' }`
- **AND** `questionsService.getQuestionsSummary` recibe `{ project_key: 'NPF', phase: 'DESIGN', q: 'specs/ui/spec.md' }` sin `status`
- **AND** `QuestionsInboxView` renderiza exactamente las filas devueltas por el servidor sin mostrar el aviso `filtrado local por fase/búsqueda`

#### Scenario: Omisión de `phase=ALL` y búsqueda en blanco en URL y queryKey
- **GIVEN** el usuario mantiene `phase="ALL"` o introduce solo espacios en `q`
- **WHEN** `questionsService` y `useQuestionsInboxQuery` construyen la consulta
- **THEN** ni `/questions` ni `/questions/summary` incluyen los query params `phase` o `q`

#### Scenario: Error HTTP `422 VALIDATION_ERROR` por filtro inválido muestra mensaje sanitizado
- **GIVEN** `GET /api/v1/questions` responde `422` con `code: "VALIDATION_ERROR"` ante un filtro inválido
- **WHEN** `QuestionsInboxView` renderiza el estado de error
- **THEN** muestra `questions-error-state` con el mensaje sanitizado en español de `mapQuestionsLoadError` y botón `Reintentar`

### Requirement: Estados `loading`, `empty` y `error` y compatibilidad embebida en `StoryDetailView`
La vista `/questions` SHALL implementar estados reales de carga (`questions-loading-state`), vacío (`questions-empty-state`, global vs filtrado) y error (`questions-error-state` con `Reintentar`, sin IPs fijas ni switchers simulados), manteniendo compatibilidad con `QuestionInboxList` dentro de `StoryDetailView.tsx` (`[S1]`, `[A4]`).

#### Scenario: Error de red o HTTP al cargar preguntas muestra banner accionable
- **GIVEN** `GET /api/v1/questions` falla con error de red o HTTP `500`
- **WHEN** se renderiza `/questions`
- **THEN** se muestra `questions-error-state` con mensaje sanitizado (sin IP fija `192.168.31.30:8010`) y botón `Reintentar`
- **AND** al pulsar `Reintentar` se ejecuta el refetch de preguntas y resumen

#### Scenario: Estado vacío diferenciado y uso embebido en `StoryDetailView`
- **GIVEN** `GET /api/v1/questions` devuelve `[]` con filtros activos (o sin ellos)
- **WHEN** se renderiza `questions-empty-state`
- **THEN** si hay filtros activos ofrece `Limpiar filtros`; si no los hay, ofrece `Comprobar de nuevo` y enlace al Dashboard (o al Cockpit si hay `?project=`)
- **AND** `StoryDetailView` renderiza `QuestionInboxList` en modo `embedded`, pasando `projectKey` e `isArchived` para aplicar RBAC consistente (`[S2]`)
