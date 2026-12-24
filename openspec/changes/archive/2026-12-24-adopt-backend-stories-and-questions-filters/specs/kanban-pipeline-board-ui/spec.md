## ADDED Requirements

### Requirement: Filtros y búsqueda SQL en `BoardFilterToolbar` y `useStoriesBoardQuery`
`BoardFilterToolbar` (`data-container="board-filter-toolbar"`) y `useStoriesBoardQuery` SHALL delegar `q`, `epic_ref`, `repository_name`, `priority`, `external_ref` y `has_open_questions` al backend `GET /api/v1/projects/{projectRef}/stories?limit=500`, sin filtrado compensatorio en cliente (`[D1]`, `[A1]`, `[A3]`).

#### Scenario: Búsqueda backend `q` con debounce y filtros combinados
- **GIVEN** el tablero Kanban de `NPF` está cargado
- **WHEN** el usuario escribe `"webhook"` en `q`, `"HU-030"` en `external_ref`, selecciona la épica `NPF-E2`, el repositorio `npf-web-core-manager`, la prioridad `HIGH` y activa `Solo con preguntas abiertas`
- **THEN** tras un debounce de `250 ms` en entradas de texto, `useStoriesBoardQuery` solicita `GET /api/v1/projects/NPF/stories` con `q=webhook`, `external_ref=HU-030`, `epic_ref=NPF-E2`, `repository_name=npf-web-core-manager`, `priority=HIGH`, `has_open_questions=true` y `limit=500`
- **AND** omite los parámetros vacíos o sin seleccionar y usa `encodeURIComponent(projectRef)` en la ruta

#### Scenario: Delegación SQL de `external_ref` y `has_open_questions` sin respaldo en cliente
- **GIVEN** `npf-svc-core-manager` filtra `external_ref` en SQL sobre `story_external_refs` (literal case-insensitive) y evalúa `has_open_questions` (`OPEN`/`ANSWERED`) antes de `COUNT`/`LIMIT`/`OFFSET`
- **WHEN** el usuario filtra por `"hu-030"` en `external_ref` o activa `Solo con preguntas abiertas` y el backend devuelve `[storyA]` (incluso si `storyA.external_refs` no coincide en cliente)
- **THEN** `BoardView` envía `external_ref=hu-030` (y/o `has_open_questions=true`) al backend y renderiza exactamente la respuesta recibida sin invocar filtrado local por `external_ref`
- **AND** el tooltip del campo `external_ref` en `BoardFilterToolbar` describe el filtrado SQL en servidor sin mencionar respaldo local ni JSONB

#### Scenario: Limpiar filtros activos
- **GIVEN** el usuario tiene al menos un filtro activo en `board-filter-toolbar`
- **WHEN** pulsa `Limpiar filtros`
- **THEN** se restablecen `q`, `epic_ref`, `repository_name`, `priority`, `external_ref` y `has_open_questions` a sus valores iniciales y se vuelve a consultar el tablero sin filtros

## REMOVED Requirements

### Requirement: Filtros y búsqueda backend en `BoardFilterToolbar` y `useStoriesBoardQuery`
**Reason**: `NPF-40.1` filtra `external_ref` en `story_external_refs` y `has_open_questions` pre-paginación en SQL; el respaldo cliente queda obsoleto.
**Migration**: Reemplazado por `Filtros y búsqueda SQL en BoardFilterToolbar y useStoriesBoardQuery` sin `filterStoriesByExternalRef`.
