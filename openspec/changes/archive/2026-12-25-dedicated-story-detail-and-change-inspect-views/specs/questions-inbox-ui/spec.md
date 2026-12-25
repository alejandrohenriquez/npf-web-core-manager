## MODIFIED Requirements

### Requirement: Tarjeta `question-card` con claves legibles, autoría y recomendaciones
Cada `question-card` SHALL mostrar las claves legibles disponibles (`project_key`, `story_key`, `change_key`, `repository_name`) enlazadas a rutas SPA reales URL-encoded (incluyendo `/projects/:key/stories/:story` para historias), `phase`, badge `Bloqueante`, estado, `asked_by`, fecha de creación, contexto vía `SafeMarkdownContent` y respuesta registrada con etiquetas resueltas, `answered_by` (`ActorSummary`) y `answered_at` (`[D1]`, `[D2]`, `[A4]`).

#### Scenario: Renderizado de pregunta OPEN con jerarquía completa y opción recomendada
- **GIVEN** una pregunta `OPEN` con `project_key: "NPF"`, `story_key: "NPF-49"`, `change_key: "NPF-49.1"`, `repository_name: "npf-web-core-manager"`, `phase: "DESIGN"`, `is_blocking: true`, `asked_by: "ANTIGRAVITY"` y una opción con `is_recommended: true`
- **WHEN** se renderiza `question-card`
- **THEN** muestra enlaces hacia `/projects/NPF`, `/projects/NPF/stories/NPF-49`, `/projects/NPF/changes/NPF-49.1` y `/projects/NPF/repositories/npf-web-core-manager`
- **AND** muestra `DESIGN`, el badge `Bloqueante`, `OPEN` y la autoría `ANTIGRAVITY`
- **AND** la opción recomendada exhibe el badge exacto `Recomendado por Antigravity` y aparece preseleccionada en `SINGLE_SELECT` / `MULTI_SELECT`

#### Scenario: Contexto Markdown con bloque Mermaid renderizado de forma segura
- **GIVEN** una pregunta contiene en `context` un bloque fenced ```` ```mermaid ````
- **WHEN** se renderiza `question-card`
- **THEN** delega el renderizado a `SafeMarkdownContent` mostrando el bloque monospace `mermaid-source-block` (`Diagrama Mermaid (fuente)`) sin ejecutar código arbitrario ni requerir la librería `mermaid`

## REMOVED Requirements

### Requirement: Estados `loading`, `empty` y `error` y compatibilidad embebida en `StoryDetailSheet`
**Reason**: `StoryDetailSheet` se reemplaza por la vista dedicada `StoryDetailView` (`NPF-49.1`).
**Migration**: Reemplazado por `Estados loading, empty y error y compatibilidad embebida en StoryDetailView`.

## ADDED Requirements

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
