# kanban-pipeline-board-ui Specification

## Purpose

TBD - created by archiving change npf-web-core-manager-npf-30-1. Update Purpose after archive.

## Requirements

### Requirement: Tablero Kanban de 7 columnas canónicas `pipeline_stage`
La aplicación SHALL renderizar en `/projects/:projectKey/kanban` (`data-container="board-view"`) el Tablero Kanban (`data-container="board-kanban"`) alineado con Stitch `node_e87a37a23ec740b99cab3d42ee969ed0`, reemplazando las 5 columnas legacy (`BACKLOG`..`DONE`) por las 7 columnas canónicas de `pipeline_stage`: `PENDING`, `PLANNING`, `BLOCKED`, `READY`, `APPLYING`, `VERIFYING` y `DONE` (`[D1]`, `[A4]`).

#### Scenario: Distribución determinista por `pipeline_stage`
- **GIVEN** un usuario autenticado con rol `VIEWER` o superior en el proyecto `NPF`
- **AND** `GET /api/v1/projects/NPF/stories` devuelve historias en cada etapa `PENDING`, `PLANNING`, `BLOCKED`, `READY`, `APPLYING`, `VERIFYING` y `DONE`
- **WHEN** el usuario navega a `/projects/NPF/kanban`
- **THEN** `BoardKanbanView` renderiza exactamente 7 columnas con `data-container="board-column-pending"`, `board-column-planning`, `board-column-blocked`, `board-column-ready`, `board-column-applying`, `board-column-verifying` y `board-column-done`
- **AND** ubica cada historia exclusivamente en la columna correspondiente a su `pipeline_stage` (usando mapeo determinista desde `status` únicamente si `pipeline_stage` está ausente en un payload heredado)
- **AND** muestra en la cabecera de cada columna el contador exacto de historias visibles en esa columna, y *"Sin historias"* en columnas vacías

#### Scenario: Manejo explícito de historias en estado `CANCELLED`
- **GIVEN** la respuesta de `GET /api/v1/projects/NPF/stories` incluye una o más historias con `pipeline_stage === 'CANCELLED'`
- **WHEN** `BoardKanbanView` renderiza las 7 columnas del pipeline
- **THEN** las historias `CANCELLED` no se mezclan dentro de ninguna de las 7 columnas
- **AND** la interfaz muestra un indicador informativo discreto con el conteo de historias canceladas fuera del tablero (`N cancelada(s) fuera del tablero`)

### Requirement: RBAC fail-closed para creación de historias, bloqueo en `ARCHIVED` y estados UI
`BoardView` SHALL restringir la acción `+ Nueva Historia` a usuarios con rol `DEVELOPER`, `ARCHITECT`, `OWNER` o `is_system_admin` evaluados de forma *fail-closed* vía `useUserProfileQuery()`, bloquear escrituras en proyectos `ARCHIVED` y exponer estados uniformes `loading`, `empty` y `error` con mensajes sanitizados (`[S1]`, `[S2]`).

#### Scenario: Usuario `VIEWER`, perfil no disponible o proyecto `ARCHIVED`
- **GIVEN** el usuario tiene rol `VIEWER`, o `GET /api/v1/users/me` está cargando/en error, o `project.status === 'ARCHIVED'`
- **WHEN** accede a `/projects/NPF/kanban`
- **THEN** se muestra el aviso `data-container="board-readonly-banner"` explicando el motivo de solo lectura
- **AND** el botón `+ Nueva Historia` permanece deshabilitado y no abre `new-story-dialog` ni envía `POST /api/v1/projects/NPF/stories`

#### Scenario: Creación de historia con validación, `external_refs` y errores sanitizados
- **GIVEN** un usuario con rol `DEVELOPER+` en un proyecto `ACTIVE`
- **WHEN** abre `new-story-dialog`, completa título, épica, prioridad, repositorios afectados, criterios y `external_refs` (`HU-030, RF-014`) y envía el formulario
- **THEN** se invoca `POST /api/v1/projects/NPF/stories` con `external_refs: ["HU-030", "RF-014"]`, se invalida `['stories', 'NPF']`, se cierra el diálogo y se reinicia el formulario
- **AND** si la API devuelve `403`, `409`, `422` o error de red, el diálogo permanece abierto y muestra un mensaje sanitizado en `data-container="board-new-story-error"` sin exponer trazas ni secretos

#### Scenario: Estados `loading`, `empty` (global y filtrado) y `error`
- **GIVEN** el usuario navega a `/projects/NPF/kanban`
- **WHEN** la consulta de historias está cargando por primera vez
- **THEN** se renderiza `data-container="board-loading-state"` con esqueletos de 7 columnas manteniendo visibles `board-header` y `board-filter-toolbar`
- **WHEN** la consulta falla
- **THEN** se renderiza `data-container="board-error-state"` con mensaje sanitizado y botón `Reintentar`
- **WHEN** la consulta responde sin historias
- **THEN** se renderiza `data-container="board-empty-state"` distinguiendo entre tablero vacío sin historias (con CTA `+ Nueva Historia` si tiene permiso y el proyecto no está archivado) y ausencia de coincidencias con filtros (con botón `Limpiar filtros`)

### Requirement: Trazabilidad visual y contenedores `data-container` con Google Stitch (`[A4]`)
La vista `/projects/:projectKey/kanban` SHALL preservar los `data-container` canónicos de Stitch `node_e87a37a23ec740b99cab3d42ee969ed0` y `05-frontend-web.md` §5.2 en estricto `kebab-case`, declarando explícitamente todas las divergencias `[A4](d)` y contenedores adicionales en `design.md` y `npf-doc-technical-design/docs/05-frontend-web.md`.

#### Scenario: Inventario verificable de `data-container`
- **GIVEN** el tablero Kanban renderizado en `npf-web-core-manager`
- **WHEN** se inspecciona el DOM de `/projects/:projectKey/kanban`
- **THEN** están presentes `board-view`, `board-header`, `board-filter-toolbar`, `board-kanban`, `board-column-pending`, `board-column-planning`, `board-column-blocked`, `board-column-ready`, `board-column-applying`, `board-column-verifying`, `board-column-done` y `story-card` (cuando hay historias), más `board-readonly-banner`, `board-loading-state`, `board-empty-state`, `board-error-state`, `new-story-dialog` y `board-new-story-error` en sus respectivos estados
- **AND** no existe ningún `data-container` fuera de `kebab-case` ni datos hardcodeados de mockup (`OD-10..OD-19`, `192.168.31.30:8010`, `AT`)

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

### Requirement: Tarjeta de historia (`story-card`) enriquecida y navegación a detalle
`BoardStoryCard` (`data-container="story-card"`) SHALL alinear su contenido con Stitch `node_e87a37a23ec740b99cab3d42ee969ed0` y `05-frontend-web.md` §3.3, navegando a la ruta dedicada `/projects/:projectKey/stories/:storyRef` mediante clic o teclado sin abrir `StoryDetailSheet` (`[A4]`).

#### Scenario: Renderizado de metadatos, referencias, preguntas y mini-carriles de changes
- **GIVEN** una historia `NPF-30` con `priority="HIGH"`, `external_refs=["HU-030","RF-014","STITCH:node_e87a37a23ec740b99cab3d42ee969ed0","EXTRA-4"]`, `open_questions_count=2`, `pending_dependencies_count=1`, `tasks_completed=4`, `tasks_total=8`, `progress_pct=50` y dos `changes` (`npf-svc-core-manager` en `ARCHIVED` `4/4`, `npf-web-core-manager` en `APPLYING` `0/4`)
- **WHEN** `BoardStoryCard` se renderiza en su columna
- **THEN** muestra la clave `NPF-30`, el badge de prioridad `P1 · HIGH`, hasta 3 chips de `external_refs` más el badge `+1` (con todas las referencias en tooltip), el indicador de dependencia pendiente (`1`), el badge textual `2 preguntas abiertas`, el título (truncado a 2 líneas), la épica si existe, un mini-carril por cada change mostrando nombre de repositorio, badge de fase y `tasks_completed/tasks_total`, y la barra agregada de tareas `4/8 · 50%`

#### Scenario: Historia sin tareas estimadas o con change cancelado
- **GIVEN** una historia con `tasks_total === 0` o con un change en fase `CANCELLED`
- **WHEN** se renderiza `BoardStoryCard`
- **THEN** un change `CANCELLED` se muestra visualmente atenuado (`Cancelado`) y no se suma al conteo de changes activos
- **AND** cuando `tasks_total === 0`, la tarjeta muestra `0/0` sin dividir por cero ni renderizar una barra de progreso engañosa

#### Scenario: Navegación accesible a la ruta dedicada de Detalle de Historia
- **GIVEN** una tarjeta `story-card` visible en el tablero de `NPF` para la historia `NPF-49`
- **WHEN** el usuario hace clic o presiona `Enter`/`Espacio` sobre ella
- **THEN** la aplicación navega a `/projects/NPF/stories/NPF-49` (`StoryDetailView`)
- **AND** no se monta ningún drawer lateral `StoryDetailSheet` dentro de `BoardView`
