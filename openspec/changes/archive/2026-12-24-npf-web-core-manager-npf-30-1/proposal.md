# Proposal

> **Historia padre**: `NPF-30` (`NPF-E2` — Enriquecimiento de Contratos Core, Cockpit, Kanban y Constitución)
> **Change**: `NPF-30.1` (`npf-web-core-manager`)
> **Dependencias cerradas**: `NPF-6` (`DONE` — `NPF-6.1` derivación de 7 etapas `pipeline_stage` y búsqueda `q` en `npf-svc-core-manager`), `NPF-18` (`DONE` — `NPF-18.1` inicio de sesión local y guarda de sesión en `npf-web-core-manager`)
> **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`)
> **Pantalla Stitch de referencia**: `node_e87a37a23ec740b99cab3d42ee969ed0` (*Tablero Kanban de Historias Transversales - OD*)
> **Referencias de diseño**: `npf-doc-technical-design/docs/05-frontend-web.md` (§3.3, §3.9, §4, §5.1 fila 8, §5.2), `npf-doc-technical-design/docs/09-glosario.md` y contratos vivos en `npf-svc-core-manager/app/{api,domain,schemas,services}.py`
> **Principios constitucionales aplicables**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A2]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q3]`, `[Q4]`

## Why

Aunque `npf-svc-core-manager` ya calcula, persiste y expone `pipeline_stage` en 7 etapas (`PENDING`, `PLANNING`, `BLOCKED`, `READY`, `APPLYING`, `VERIFYING`, `DONE`, más `CANCELLED`) y parámetros de filtrado desde `NPF-6.1`, el Tablero Kanban actual (`/projects/:projectKey/kanban`) en `npf-web-core-manager` sigue operando sobre el modelo legacy:

1. `BoardKanbanView.tsx` muestra las 5 columnas legacy (`BACKLOG`, `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`) agrupando por `story.status` en lugar de `story.pipeline_stage`, ocultando visualmente las etapas `PLANNING`, `BLOCKED`, `READY`, `APPLYING` y `VERIFYING` de Stitch `node_e87a37a23ec740b99cab3d42ee969ed0`.
2. `BoardView` (hoy embebida en `src/App.tsx`) aplica `searchQuery` en cliente en lugar de enviar `q` con *debounce* al backend, y `BoardFilterToolbar.tsx` no expone los filtros `priority`, `external_ref` ni `has_open_questions` ni una acción `Limpiar filtros`.
3. `BoardStoryCard.tsx` no renderiza los chips `external_refs`, el badge textual de preguntas abiertas ni los mini-carriles de `changes` por repositorio con fase y avance de tareas previstos en `05-frontend-web.md` §3.3 y `NPF-30`.
4. La vista carece de RBAC *fail-closed* para `+ Nueva Historia` (`DEVELOPER+` / `is_system_admin`), bloqueo de escritura en proyectos `ARCHIVED`, manejo de errores sanitizado en `new-story-dialog` y estados explícitos `loading`/`empty`/`error` (`[S1]`, `[S2]`).
5. **Hallazgo contractual crítico en `npf-svc-core-manager` (`[D1]`)**: la inspección del código vivo (`app/api.py:2046–2225`) revela que:
   - `external_ref` se declara en la firma de `GET /api/v1/projects/{project_ref}/stories` (línea 2054), **pero nunca se aplica al SQL** (se ignora silenciosamente).
   - `has_open_questions` se evalúa en Python **después** de calcular `total` y aplicar SQL `LIMIT`/`OFFSET` (líneas 2107–2165), por lo que `total` no refleja el filtro y una página parcial puede omitir historias coincidentes.
   - `q` busca con `ILIKE` únicamente sobre `Story.key` y `Story.title` (no sobre `external_refs`).
   **Decisión ratificada (`b150376c-df7a-4f1f-9ac0-ec4bea500eb8` → `send_all_plus_client_external_ref_guard`)**: `NPF-30.1` se resuelve únicamente en `npf-web-core-manager` enviando los 6 parámetros (`q`, `epic_ref`, `repository_name`, `priority`, `external_ref`, `has_open_questions`) a `GET /api/v1/projects/{project_ref}/stories?limit=500`, aplicando un respaldo local explícito y acotado solo para `external_ref` (match case-insensitive sobre `story.external_refs`) y documentando la deuda en `npf-svc-core-manager` (implementar `external_ref` en SQL JSONB y mover `has_open_questions` antes de `COUNT`/`LIMIT`/`OFFSET`) para un Change posterior.

## What Changes

- **Contratos TypeScript, servicio y hook (`[A1]`, `[A3]`)**:
  - Ampliar `src/types/index.ts` con `StoryPipelineStage` (`'PENDING' | 'PLANNING' | 'BLOCKED' | 'READY' | 'APPLYING' | 'VERIFYING' | 'DONE' | 'CANCELLED'`), `StoryPriority`, `StoriesListParams` (`epic_ref`, `repository_name`, `pipeline_stage`, `status`, `q`, `priority`, `external_ref`, `has_open_questions`, `limit`, `offset`) y el campo `pipeline_stage: StoryPipelineStage` (opcional para retrocompatibilidad con mocks legacy, con fallback determinista) en `Story`.
  - Actualizar `src/services/storiesService.ts` para aceptar `StoriesListParams` tipados (incluyendo `has_open_questions` booleano serializado como `'true'`/`'false'`, `encodeURIComponent(projectRef)` y `limit: '500'` por defecto en el tablero para minimizar riesgo de truncamiento), manteniendo compatibilidad con los llamadores existentes (`ChangesAndReposView`).
  - Actualizar `src/hooks/useStoriesBoardQuery.ts` para recibir `StoriesListParams` tipados, normalizar la `queryKey` de TanStack Query y conservar `useRealtimeRefetchInterval(4000)` (la invalidación SSE de `['stories', projectKey]` ya existe en `RealtimeEventsContext.tsx`).
- **Helpers de dominio UI, seguridad y RBAC (`src/modules/board/boardFormatters.ts`)**:
  - Definir metadatos canónicos de las 7 columnas `pipeline_stage`, fallback `resolveStoryPipelineStage(story)` (equivalente a `map_legacy_status_to_pipeline_stage` de `npf-svc-core-manager/app/domain.py`), respaldo local exclusivo `filterStoriesByExternalRef(stories, externalRef)` (match case-insensitive sobre `story.external_refs`), etiquetas de prioridad (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`), metadatos de fase para mini-carriles de `changes`, sanitización de errores `mapStoriesLoadError` / `mapCreateStoryError` (`[S1]`) y guarda *fail-closed* `canCreateStoryForProject` (`DEVELOPER+` / `is_system_admin` sobre `useUserProfileQuery()`, `[S2]`).
- **Tablero de 7 columnas, filtros y tarjetas fieles a Stitch `node_e87a37a23ec740b99cab3d42ee969ed0` (`[A4]`)**:
  - Extraer `BoardView` desde `src/App.tsx` a `src/modules/board/BoardView.tsx` (patrón consistente con `RepositoriesMapView`, `NotificationsView`, `ProjectDashboardView` y `ProjectWizardView`) e integrarla en `/projects/:projectKey/kanban`.
  - Reemplazar las 5 columnas legacy de `src/modules/board/BoardKanbanView.tsx` por las 7 columnas `PENDING`, `PLANNING`, `BLOCKED`, `READY`, `APPLYING`, `VERIFYING` y `DONE` con `data-container="board-column-pending"` .. `"board-column-done"`, agrupando estrictamente por `resolveStoryPipelineStage(story)`. Las historias `CANCELLED` quedan fuera de las 7 columnas y, si existen, se informan en un chip discreto en la barra/cabecera para no ocultarlas silenciosamente.
  - Ampliar `src/modules/board/BoardFilterToolbar.tsx` con `q` (debounce `250 ms`), `epic_ref`, `repository_name`, `priority`, `external_ref` (debounce `250 ms`, enviado al backend con `limit=500` y respaldado localmente con match case-insensitive sobre `story.external_refs`), `has_open_questions` y `Limpiar filtros`, más estado deshabilitado para `+ Nueva Historia` cuando falta permiso `DEVELOPER+` o el proyecto está `ARCHIVED`.
  - Rediseñar `src/modules/board/BoardStoryCard.tsx` (`data-container="story-card"`) para mostrar: clave, badge de prioridad (`P0 · CRITICAL`, `P1 · HIGH`, `P2 · MED`, `P3 · LOW`), chips `external_refs` (hasta 3 + contador `+N`), indicador `pending_dependencies_count` (preservando funcionalidad existente), badge textual de preguntas abiertas (`N pregunta(s) abierta(s)`), título (`line-clamp-2`), épica compacta, mini-carriles de `changes` por repositorio (`repository_name`, fase y `tasks_completed/tasks_total`, distinguiendo `CANCELLED` sin sumarlo al total) y barra de progreso agregada.
  - Endurecer `new-story-dialog`: campo opcional `external_refs` (separado por comas), estado `submitting`, manejo sanitizado de errores `403`/`409`/`422`/red en `board-new-story-error` y reseteo completo del formulario al cerrar/crear.
  - Mostrar `pipeline_stage` (con fallback a `status`) en el badge de cabecera de `src/modules/stories/StoryDetailSheet.tsx` para coherencia visual con el tablero.
- **Estados UI uniformes y RBAC (`[S1]`, `[S2]`)**:
  - `board-readonly-banner` cuando `project.status === 'ARCHIVED'` o el usuario no tiene permiso `DEVELOPER+` / `is_system_admin` (o el perfil falló/sigue cargando).
  - `board-loading-state` (esqueleto de 7 columnas manteniendo `board-header` y `board-filter-toolbar`).
  - `board-empty-state` diferenciando tablero vacío global vs sin coincidencias con filtros (con `Limpiar filtros`).
  - `board-error-state` con mensaje sanitizado y botón `Reintentar`.
- **Documentación canónica y trazabilidad Stitch (`[A4](d)`)**:
  - Sin ediciones remotas HTML en Stitch (`DESIGN_V2` rechaza `edit_screens` y el CLI no está autenticado). Todas las divergencias guiadas por contrato y contenedores `data-container` adicionales se declaran explícitamente en `design.md` y se agrega tarea para actualizar `npf-doc-technical-design/docs/05-frontend-web.md` (§3.3, §4, §5.1 fila 8 y §5.2).
- **Pruebas automatizadas (`[Q3]`, `[Q4]`)**:
  - Pruebas Vitest + React Testing Library para `storiesService`, `boardFormatters`, `BoardKanbanView`, `BoardStoryCard`, `BoardFilterToolbar` y `BoardView` (incluyendo estados `loading`/`empty`/`error`, RBAC `VIEWER` / perfil en error / `ARCHIVED`, creación de historia y manejo de errores).

### Alcance Diferido / No-Objetivos

- **Cambios en `npf-svc-core-manager` o migraciones SQL**: fuera de alcance de `NPF-30.1`. Queda documentada la deuda backend para un Change posterior en `npf-svc-core-manager` (implementar `external_ref` en SQL JSONB, mover `has_open_questions` antes de `COUNT`/`LIMIT`/`OFFSET` y evaluar si `q` debe abarcar `external_refs`).
- **Edición remota HTML en Google Stitch (`stitch:edit_screens` / `stitch:update_screen`)**: excluida por restricciones de `DESIGN_V2` y CLI sin autenticar; trazabilidad garantizada vía `[A4](d)` en `design.md` y `05-frontend-web.md`.
- **Drag-and-drop entre columnas Kanban**: no forma parte de `NPF-30` ni de Stitch `node_e87a37a23ec740b99cab3d42ee969ed0` (además `pipeline_stage` se deriva mayormente desde fases de `changes` y preguntas bloqueantes).
- **Rutas dedicadas de detalle de historia (`/projects/:projectKey/stories/:ref`) o edición de `Story`**: la inspección sigue abriendo `StoryDetailSheet` dentro de `/projects/:projectKey/kanban`.
- **Modificaciones a `RealtimeEventsContext.tsx`**: ya invalida `['stories', projectKey]` en `openspec.sync.completed`, `story.updated`, `change.updated` y `question.created`, y `['stories']` en `stream.reset`.

## Capabilities

### New Capabilities
- `kanban-pipeline-board-ui`: Tablero Kanban de 7 etapas `pipeline_stage` (`PENDING`..`DONE`) en `/projects/:projectKey/kanban` (`board-view`) fiel a Stitch `node_e87a37a23ec740b99cab3d42ee969ed0`, con filtros conectados a `GET /api/v1/projects/{ref}/stories`, tarjetas enriquecidas (`external_refs`, prioridad, preguntas abiertas, mini-carriles de changes y barra de tareas), creación de historia protegida por RBAC (`DEVELOPER+`) y bloqueo `ARCHIVED`, estados `loading`/`empty`/`error` y trazabilidad `data-container` (`[A4]`).

### Modified Capabilities
- Ninguna (se reutiliza `realtime-sse-client` existente sin cambios).

## Impact

- **`npf-web-core-manager`**:
  - Nuevos: `src/modules/board/boardFormatters.ts`, `src/modules/board/BoardView.tsx`, y suites de prueba en `src/services/__tests__/storiesService.test.ts` y `src/modules/board/__tests__/{BoardKanbanView,BoardView}.test.tsx`.
  - Modificados: `src/types/index.ts`, `src/services/storiesService.ts`, `src/hooks/useStoriesBoardQuery.ts`, `src/modules/board/BoardKanbanView.tsx`, `src/modules/board/BoardFilterToolbar.tsx`, `src/modules/board/BoardStoryCard.tsx`, `src/modules/stories/StoryDetailSheet.tsx` (badge de `pipeline_stage`) y `src/App.tsx` (solo delega `/projects/:projectKey/kanban` a `BoardView`).
- **`npf-doc-technical-design`**: actualización de `docs/05-frontend-web.md` (§3.3, §4, §5.1 fila 8 y §5.2).
- **`npf-svc-core-manager` y Google Stitch**: sin modificaciones dentro de `NPF-30.1`.
