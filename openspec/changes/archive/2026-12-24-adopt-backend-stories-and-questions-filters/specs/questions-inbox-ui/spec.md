## MODIFIED Requirements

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

## ADDED Requirements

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

## REMOVED Requirements

### Requirement: Filtrado local sin truncamiento para `phase` y búsqueda textual `q`
**Reason**: `NPF-40.1` implementa `phase` y `q` en SQL en `/questions` y `/questions/summary` con conteos consistentes.
**Migration**: Propagar `phase` y `q` en `questionsService.ts` y `useQuestionsInboxQuery.ts`; retirar `filterQuestionsLocally`, `hasLocalFilters` y `totalServerCount`.
