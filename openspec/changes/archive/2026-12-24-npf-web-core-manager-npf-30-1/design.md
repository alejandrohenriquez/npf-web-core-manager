# Design

## Context

- **Historia**: `NPF-30` (`NPF-E2`) — Change `NPF-30.1` en `npf-web-core-manager`.
- **Dependencias cerradas**: `NPF-6` (`NPF-6.1` en `npf-svc-core-manager`, `DONE`) y `NPF-18` (`NPF-18.1` en `npf-web-core-manager`, `DONE`).
- **Principios constitucionales**: `[D1]` (lenguaje ubicuo y no invención), `[D2]` (trazabilidad), `[D3]` (separación disco/BD), `[A1]` (REST/SSE), `[A2]` (rol `web`), `[A3]` (`PaginatedResponse`/`ErrorResponse`), `[A4]` (Stitch canónico + `[A4](d)`), `[S1]` (no exponer secretos/trazas), `[S2]` (RBAC *fail-closed* `DEVELOPER+`), `[Q1]`, `[Q3]`, `[Q4]`.
- **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`).
- **Pantalla Stitch de referencia**: `node_e87a37a23ec740b99cab3d42ee969ed0` (*Tablero Kanban de Historias Transversales - OD*, `41678` bytes inspeccionados en modo solo lectura vía `stitch:get_screen` + `stitch:download_file`).
  - `data-container` presentes en el HTML descargado de Stitch: `app-shell`, `app-header`, `app-nav`, `board-view`, `board-filter-toolbar`, `board-kanban`, `story-card`.
- **Estado actual del código vivo**:
  - `src/App.tsx` (líneas 77–288) aloja `BoardView` inline, filtra `searchQuery` en cliente, no aplica RBAC ni bloqueo `ARCHIVED`, no maneja errores ni estados `loading`/`empty`/`error` y carece de campo `external_refs` en `new-story-dialog`.
  - `src/modules/board/BoardKanbanView.tsx` define 5 columnas legacy (`BACKLOG`, `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`) sobre `story.status`.
  - `src/modules/board/BoardFilterToolbar.tsx` solo incluye `searchQuery`, `selectedEpic` y `selectedRepo`.
  - `src/modules/board/BoardStoryCard.tsx` no muestra `external_refs`, etiqueta textual de prioridad/preguntas abiertas ni mini-carriles de `changes` por repositorio.
  - `src/hooks/useStoriesBoardQuery.ts` acepta `filters?: Record<string, string>` y `src/services/storiesService.ts` envía `limit: '200'` sin `encodeURIComponent(projectRef)`.
  - `src/modules/realtime/RealtimeEventsContext.tsx` **ya** invalida `['stories', projectKey]` en `openspec.sync.completed`, `story.updated`, `change.updated` y `question.created`, y `['stories']` en `stream.reset` (no requiere modificación).
  - `src/App.tsx:347` (`ChangesAndReposView`) consume `useStoriesBoardQuery(projectKey!)` esperando `Story[]`, por lo que `getStories` / `useStoriesBoardQuery` deben mantener su tipo de retorno `Story[]` para retrocompatibilidad.

## Contracts Verified Against Live `npf-svc-core-manager`

### `GET /api/v1/projects/{project_ref}/stories` (`VIEWER`)
Inspeccionado en `npf-svc-core-manager/app/api.py:2046–2225`, `app/schemas.py:693–720`, `app/domain.py:8–37` y `app/domain.py:224–262`.

- **Respuesta**: `PaginatedResponse[StoryResponse]` (`{ items, total, limit, offset }`), `limit` `1..500` (default `200`), `offset >= 0`.
- **Campos relevantes de `StoryResponse`**:
  - `pipeline_stage: str` (`PENDING | PLANNING | BLOCKED | READY | APPLYING | VERIFYING | DONE | CANCELLED`, default `'PENDING'`).
  - `status: str` (legacy compatible: `BACKLOG | TODO | IN_PROGRESS | IN_REVIEW | DONE | CANCELLED`).
  - `priority: str` (`LOW | MEDIUM | HIGH | CRITICAL`).
  - `external_refs: string[]`.
  - `open_questions_count: int` (conteo de `OpenQuestion` con `story_id == s.id AND status == 'OPEN'`, incluye bloqueantes y no bloqueantes).
  - `pending_dependencies_count: int`, `pending_dependency_keys: string[]`.
  - `tasks_total`, `tasks_completed`, `progress_pct`, `epic?`.
  - `changes: ChangeResponse[]` (cada uno con `id`, `key`, `change_slug`, `repository_name`, `repo_type`, `phase`, `tasks_total`, `tasks_completed`, `open_questions_count`).
- **Estado real de los query params**:

| Query Param | Tipo | Estado Real en `app/api.py:2046–2225` | Comportamiento exacto |
| :--- | :--- | :---: | :--- |
| `epic_ref` | `string` | ✅ Activo en SQL | Resuelve épica por key/UUID en el proyecto (`404 EPIC_NOT_FOUND` si no existe). |
| `repository_name` | `string` | ✅ Activo en SQL | Subconsulta sobre `Change` join `ProjectRepository.name == repository_name`. |
| `pipeline_stage` | `string` | ✅ Activo en SQL | Case-insensitive, validado contra `STORY_ALL_PIPELINE_STAGES` (`422 VALIDATION_ERROR` si inválido). |
| `status` | `string` | ✅ Activo en SQL | `PENDING..VERIFYING` filtra `Story.pipeline_stage`; otros valores filtran `Story.status`. |
| `q` | `string` | ✅ Activo en SQL (acotado) | `ILIKE` con `escape_ilike_pattern` **solo** en `Story.key` y `Story.title` (no busca en `external_refs`). |
| `priority` | `string` | ✅ Activo en SQL | Compara `Story.priority == priority.upper()`. |
| `external_ref` | `string` | ❌ **Ignorado silenciosamente** | Declarado en firma (`api.py:2054`), **nunca referenciado** en el cuerpo de `list_stories`. |
| `has_open_questions` | `bool` | ⚠️ **Parcial / Post-paginación** | Se filtra en Python (`api.py:2161–2164`) **después** de calcular `total` (`api.py:2108`) y aplicar SQL `LIMIT`/`OFFSET` (`api.py:2125–2126`). |

> **Decisión aplicada (`b150376c-df7a-4f1f-9ac0-ec4bea500eb8` → `send_all_plus_client_external_ref_guard`, `[D1]`)**:
> 1. `npf-web-core-manager` envía los 6 parámetros (`q`, `epic_ref`, `repository_name`, `priority`, `external_ref` y `has_open_questions`) a `GET /api/v1/projects/{project_ref}/stories?limit=500`, omitiendo vacíos y serializando `has_open_questions` como `'true'`/`'false'`.
> 2. Se aplica un respaldo local explícito y acotado **solo** para `external_ref` (coincidencia case-insensitive sobre `story.external_refs` vía `filterStoriesByExternalRef`). No se añade filtrado local sobre `q`, `epic_ref`, `repository_name`, `priority` ni `has_open_questions`.
> 3. **Deuda backend documentada en `npf-svc-core-manager`** para un Change posterior: implementar `external_ref` en SQL JSONB, mover `has_open_questions` antes de `COUNT`/`LIMIT`/`OFFSET` y evaluar si `q` debe abarcar `external_refs`.

### `POST /api/v1/projects/{project_ref}/stories` (`DEVELOPER+`, `require_writable=True`)
Inspeccionado en `npf-svc-core-manager/app/api.py:2002–2040`, `app/schemas.py:649–658` y `app/services.py:474–559`.

- Body `StoryCreate`: `title`, `description?`, `acceptance_criteria?`, `priority` (default `'MEDIUM'`), `epic_ref?`, `external_refs: string[]`, `target_repositories: string[] | { repository_name, change_slug? }[]`, `depends_on: string[]`.
- Rechaza `VIEWER`/sin membresía con `403 FORBIDDEN` y proyecto `ARCHIVED` con `409 PROJECT_ARCHIVED_READ_ONLY`.
- Devuelve `201 Created` con `StoryResponse` (`status: 'BACKLOG'`, `pipeline_stage: 'PENDING'`).

## Goals / Non-Goals

**Goals:**
- Sustituir el tablero de 5 columnas legacy por las 7 columnas `pipeline_stage` fieles a Stitch `node_e87a37a23ec740b99cab3d42ee969ed0`.
- Conectar `BoardFilterToolbar` y `useStoriesBoardQuery` al endpoint real con debounce en entradas de texto y serialización limpia.
- Enriquecer `BoardStoryCard` (`external_refs`, prioridad, preguntas abiertas, mini-carriles de `changes`, barra de progreso agregada) manteniendo soporte a `pending_dependencies_count`.
- Extraer `BoardView` desde `App.tsx`, endurecer `new-story-dialog` (`external_refs`, errores sanitizados, RBAC `DEVELOPER+`, bloqueo `ARCHIVED`) y cubrir estados `loading`/`empty`/`error`.
- Declarar explícitamente todas las divergencias Stitch `[A4](d)` y actualizar `05-frontend-web.md`.

**Non-Goals:**
- Modificar `npf-svc-core-manager`, `RealtimeEventsContext.tsx` o HTML remoto en Google Stitch (`DESIGN_V2`).
- Implementar drag-and-drop entre columnas o vistas adicionales de edición de historia.

## Decisions

### 1. Módulo y separación de componentes
- **`src/modules/board/boardFormatters.ts`** (nuevo): constantes y helpers puros:
  - `KANBAN_PIPELINE_COLUMNS`: arreglo ordenado `PENDING`, `PLANNING`, `BLOCKED`, `READY`, `APPLYING`, `VERIFYING`, `DONE` con etiqueta, `containerName` (`board-column-*`) y clases Tailwind.
  - `resolveStoryPipelineStage(story)`: devuelve `story.pipeline_stage` normalizado si existe y pertenece a `STORY_ALL_PIPELINE_STAGES`; en caso contrario mapea `story.status` usando exactamente la tabla `LEGACY_STATUS_TO_PIPELINE_STAGE` de `npf-svc-core-manager/app/domain.py` (`BACKLOG -> PENDING`, `TODO -> READY`, `IN_PROGRESS -> APPLYING`, `IN_REVIEW -> VERIFYING`, `DONE -> DONE`, `CANCELLED -> CANCELLED`).
  - `filterStoriesByExternalRef(stories, externalRef)`: respaldo local explícito y exclusivo para `external_ref` según `send_all_plus_client_external_ref_guard`. Si `externalRef.trim() === ''`, devuelve `stories` sin cambios; en caso contrario conserva solo las historias donde alguna entrada de `story.external_refs ?? []` coincide de forma case-insensitive (`ref.toLowerCase().includes(needle)`).
  - `getStoryPriorityMeta(priority)`: `CRITICAL -> P0 · CRITICAL`, `HIGH -> P1 · HIGH`, `MEDIUM -> P2 · MED`, `LOW -> P3 · LOW`.
  - `getChangePhaseMeta(phase)`: etiqueta compacta, icono `lucide-react` y colores Tailwind para mini-carriles (`PENDING`, `PLANNING`, `BLOCKED`, `READY`, `APPLYING`, `VERIFYING`, `ARCHIVED`, `CANCELLED`).
  - `parseExternalRefsInput(raw)`: separa por coma/salto de línea, hace `trim()`, descarta vacíos y deduplica preservando orden.
  - `canCreateStoryForProject(profile, isProfileError, projectKey)`: verificación *fail-closed* para `DEVELOPER`, `ARCHITECT`, `OWNER` o `is_system_admin` (mismo criterio que `repositoryFormatters.ts`, con nombre semántico del dominio de historias).
  - `mapStoriesLoadError(error)` y `mapCreateStoryError(error)`: mensajes sanitizados en español basados en `ApiError.status`/`code` (`[S1]`).
- **`src/modules/board/BoardView.tsx`** (nuevo): extraído de `App.tsx`. Orquesta `useQuery(['project', ...])`, `useQuery(['epics', ...])`, `useQuery(['repositories', ...])`, `useUserProfileQuery()`, `useStoriesBoardQuery(projectKey, params)`, debounce `250 ms` para `q` y `external_ref`, respaldo local explícito `filterStoriesByExternalRef(stories, debouncedExternalRef)` aplicado únicamente para `external_ref`, `board-readonly-banner`, `board-loading-state`, `board-empty-state`, `board-error-state`, chip informativo de `CANCELLED`, `StoryDetailSheet` y `new-story-dialog`.
- **`src/modules/board/BoardKanbanView.tsx`** (modificado): layout horizontal con `grid-cols-7 min-w-[1680px]` (scroll horizontal en viewports `< 1680px`, fiel a Stitch) y contenedores `board-column-pending`..`board-column-done`. Muestra conteo por columna, estado vacío `"Sin historias"` y diferencia cromática sutil en `BLOCKED` (rojo), `APPLYING` (índigo/pulso) y `DONE` (esmeralda).
- **`src/modules/board/BoardFilterToolbar.tsx`** (modificado): controles controlados (`q`, `epic_ref`, `repository_name`, `priority`, `external_ref`, `has_open_questions`, `Limpiar filtros`) y botón `+ Nueva Historia` deshabilitado con `title` explicativo cuando `!canCreate`. El campo `external_ref` incluye `title` explicativo indicando que aplica respaldo local case-insensitive sobre `story.external_refs` mientras `npf-svc-core-manager` incorpora el filtro SQL JSONB.
- **`src/modules/board/BoardStoryCard.tsx`** (modificado): tarjeta accesible (`role="button"`, `tabIndex={0}`, `onKeyDown` para `Enter`/` `) con `data-container="story-card"`, clave, badge de prioridad, chips `external_refs` (máx. 3 + `+N` con `title`), badges de `pending_dependencies_count` y `open_questions_count`, título (`line-clamp-2`), épica, mini-carriles de `changes` (ordenados por `change_number`, `repository_name` truncado con `title`, badge de fase y `tasks_completed/tasks_total`; cambios `CANCELLED` atenuados sin contarse en activos) y pie con conteo de changes activos + barra agregada (`tasks_completed/tasks_total · pct%`, o `0/0` sin barra cuando `tasks_total === 0`).
- **`src/modules/stories/StoryDetailSheet.tsx`** (modificado mínimo): mostrar `resolveStoryPipelineStage(currentStory)` en el badge principal de cabecera para evitar mostrar `BACKLOG` al abrir una historia ubicada en `PLANNING`.

### 2. Contratos de `storiesService` y `useStoriesBoardQuery`
- `StoriesListParams`:
  ```ts
  export interface StoriesListParams {
    epic_ref?: string;
    repository_name?: string;
    pipeline_stage?: StoryPipelineStage;
    status?: Story['status'];
    q?: string;
    priority?: StoryPriority;
    external_ref?: string;
    has_open_questions?: boolean;
    limit?: number;
    offset?: number;
  }
  ```
- `storiesService.getStories(projectRef, params?)`:
  - Usa `encodeURIComponent(projectRef)`.
  - `limit` por defecto `'500'` (máximo aceptado por `npf-svc-core-manager`) para reducir riesgo de truncamiento en proyectos grandes mientras el Kanban muestra las 7 columnas completas.
  - Omite `undefined`, `null`, `''` y serializa `has_open_questions` booleano como `'true'`/`'false'`.
  - Mantiene retorno `Promise<Story[]>` (`res.items || res.data || []`) para no romper `ChangesAndReposView` (`src/App.tsx:347`).
- `useStoriesBoardQuery(projectKey, filters?)`:
  - `queryKey: ['stories', projectKey, filters ?? {}]` — compatible con `queryClient.invalidateQueries({ queryKey: ['stories', projectKey] })` en `RealtimeEventsContext.tsx`.
  - Mantiene `refetchInterval = useRealtimeRefetchInterval(4000)`.
- `createStory`:
  - Payload tipado `StoryCreatePayload` (incluyendo `external_refs?: string[]`).

### 3. Mapa de `data-container` (`kebab-case`, `[A4]`)
- **Heredados de Stitch `node_e87a37a23ec740b99cab3d42ee969ed0`**: `app-shell`, `app-header`, `app-nav`, `board-view`, `board-filter-toolbar`, `board-kanban`, `story-card`.
- **Existentes en `05-frontend-web.md` §5.2 y preservados**: `board-header`, `new-story-dialog`, `board-column-pending`, `board-column-planning`, `board-column-blocked`, `board-column-ready`, `board-column-applying`, `board-column-verifying`, `board-column-done`.
- **Adicionales React declarados (`[A4](d)`)**: `board-readonly-banner`, `board-loading-state`, `board-empty-state`, `board-error-state`, `board-new-story-error`.

### 4. Divergencias Declaradas frente a Stitch `node_e87a37a23ec740b99cab3d42ee969ed0` (`[A4](d)`)
No se ejecutan `stitch:edit_screens` ni `stitch:update_screen` (`DESIGN_V2` rechaza `edit_screens`, CLI sin autenticar y riesgo de truncamiento en uploads grandes). Divergencias declaradas:
1. **`Header.tsx` vivo vs cabecera estática Stitch**: se omiten IP fija (`192.168.31.30:8010`), versión hardcodeada (`CORE MANAGER v1.4.0`), switcher estático (`OD`/`P12NT`), badge fijo de preguntas (`3`) y avatar `AT`; se usa `Header.tsx` real autenticado (`[S1]`, `[S2]`).
2. **Datos reales dinámicos**: se sustituyen los ejemplos `OD-10..OD-19` y `/workspace/opendata` por los datos de `project` y `GET /api/v1/projects/{ref}/stories` (`[D1]`).
3. **Contenedores `data-container` adicionales**: el HTML de Stitch omite `board-header`, `new-story-dialog` y `board-column-pending..board-column-done`, además de los estados `board-readonly-banner`, `board-loading-state`, `board-empty-state`, `board-error-state` y `board-new-story-error` añadidos en React.
4. **Filtros ampliados en `board-filter-toolbar`**: Stitch solo renderiza `epicFilter`, `repoFilter`, `searchInput` y `+ Nueva Historia`; React añade `priority`, `external_ref` (enviado al backend con `limit=500` y respaldo local explícito case-insensitive sobre `story.external_refs`), `has_open_questions` y `Limpiar filtros`.
5. **Contenido enriquecido de `story-card`**: Stitch omite chips `external_refs` y mini-carriles de `changes` por repositorio; React los incluye según `05-frontend-web.md` §3.3 y `NPF-30`, preservando `pending_dependencies_count`.
6. **Interacción de tarjetas**: en lugar de `<a href="../story-detail-v1/DetalleDeHistoriaSplit.html">`, `story-card` abre `StoryDetailSheet` inline con soporte de clic y teclado (`Enter`/`Espacio`).
7. **RBAC *fail-closed* y proyectos `ARCHIVED`**: Stitch mantiene `+ Nueva Historia` siempre activo; React deshabilita creación para `VIEWER`, perfil en carga/error y `project.status === 'ARCHIVED'`, mostrando `board-readonly-banner`.
8. **Estados reales `loading`/`empty`/`error` y `CANCELLED`**: Stitch solo muestra el tablero poblado; React añade esqueletos de carga, estado vacío global/filtrado, error con `Reintentar` y chip informativo de historias `CANCELLED` fuera de las 7 columnas.
9. **Iconografía y tokens Tailwind**: Stitch usa `Material Symbols Outlined` y tokens MD3 (`primary-container`, `surface-container-low`, `tertiary-fixed`); React conserva `lucide-react` y los tokens Tailwind de `npf-web-core-manager` (`slate-*`, `indigo-*`, `blue-*`, `amber-*`, `emerald-*`, `red-*`, `purple-*`).

## Risks / Trade-offs

- **Desajuste de `external_ref` y `has_open_questions` en `npf-svc-core-manager`** → Resuelto en `NPF-30.1` mediante `send_all_plus_client_external_ref_guard` (`b150376c-df7a-4f1f-9ac0-ec4bea500eb8`): se envían los 6 parámetros con `limit=500` y se aplica respaldo local explícito solo para `external_ref` (match case-insensitive sobre `story.external_refs`). Deuda documentada para un Change posterior en `npf-svc-core-manager`: implementar `external_ref` en SQL JSONB, mover `has_open_questions` antes de `COUNT`/`LIMIT`/`OFFSET` y evaluar la extensión de `q` a `external_refs`. Límite residual: si un proyecto supera `500` historias, tanto `has_open_questions` como el respaldo local de `external_ref` operan sobre la página devuelta por `limit=500`.
- **Proyectos con `> 500` historias** → `GET /projects/{ref}/stories` tiene `le=500`. Si en el futuro un proyecto supera 500 historias activas, deberá incorporarse paginación o agregación por columna; hoy se envía `limit=500` (el máximo soportado) y se documenta el límite.
- **Ancho horizontal de 7 columnas** → En monitores `< 1680px`, `board-kanban` activa scroll horizontal (`overflow-x-auto`) preservando la legibilidad de `min-w-[240px]` por columna al igual que el diseño de Stitch (`min-w-[1680px]`).
- **Retrocompatibilidad de `ChangesAndReposView`** → `storiesService.getStories` y `useStoriesBoardQuery` conservan el retorno `Story[]` y el argumento `filters` opcional.
- **Actualización `05-frontend-web.md` fuera del repo `npf-web-core-manager`** → Se rastrea explícitamente como tarea `6.1` en `tasks.md` (`[Q2]`).
