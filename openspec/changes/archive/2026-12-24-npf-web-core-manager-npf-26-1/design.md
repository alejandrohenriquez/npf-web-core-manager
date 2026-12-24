# Design

> **Historia padre**: `NPF-26` | **Change**: `NPF-26.1` (`npf-web-core-manager`)
> **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`)
> **Pantalla Stitch vinculada**: `node_3142751962608551881` (*Dashboard de Proyectos - OpenData*)
> **Principios constitucionales**: `[D1]`, `[D3]`, `[A1]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q3]`, `[Q4]`

## Context

`npf-svc-core-manager` ya entrega las métricas agregadas cross-proyecto y la telemetría de `npf-watcher` (`NPF-4.1`), así como el estado de solo lectura para proyectos archivados (`NPF-11.1`). En `npf-web-core-manager`, `DashboardView` vive aún en línea dentro de `src/App.tsx` (líneas 43–183) y `ProjectDashboardCard.tsx` no consume ninguno de los campos enriquecidos ni las políticas RBAC existentes.

Verificación directa sobre el código vivo de `npf-svc-core-manager` (`app/schemas.py`, `app/api.py`, `app/services.py`, `app/domain.py`):

| Contrato vivo | Ruta / Fuente | Campos reales verificados | Brecha / Reconciliación con `NPF-26` y Stitch |
| :--- | :--- | :--- | :--- |
| `ProjectsSummaryResponse` | `GET /api/v1/projects/summary` (`schemas.py:201-216`) | `total_projects_count`, `active_projects_count`, `connected_repositories_count`, `synced_repositories_count`, `open_questions_count`, `blocking_questions_count`, `stories_completed_count`, `stories_total_count`, `outdated_projects_count`, `target_openspec_version`, `last_sync_at`, `watcher_status`, `watcher_last_heartbeat_at`, `watcher_version` | 1) `watcher_status` real es **`ONLINE \| STALE \| OFFLINE`** (`domain.py:503-524`), no `OK \| STALE \| OFFLINE`.<br>2) `openspec_cli_version` separado vive en `GET /api/v1/system/watcher-heartbeat`; en `/projects/summary` viene resuelto en `target_openspec_version` (config o CLI del watcher) junto con `watcher_version`. |
| `PaginatedResponse[ProjectResponse]` | `GET /api/v1/projects` (`api.py:895-976`, `schemas.py:174-199`) | Query params: `limit` (`1..200`, default `50`), `offset` (`>= 0`), `q` (`key`, `name`, `workspace_path`), `status` (`ACTIVE`, `PAUSED`, `ARCHIVED`), `openspec_outdated` (`bool`).<br>Item: campos previos + `repositories_count`, `synced_repositories_count`, `stories_completed_count`, `stories_total_count`, `openspec_version`, `is_openspec_outdated`, `last_synced_at`. | 1) No existe `active_stories`; se usa `stories_total_count === 0` para disparar *"Organizar Historias"*.<br>2) No existe desglose `in_progress` vs `todo` por tarjeta; se muestra `${stories_completed_count} / ${stories_total_count}` (`completadas · pendientes/en curso`).<br>3) No existen `github_org` ni `stitch_project_url`; no se hacen llamadas N+1 a `/settings` ni se inventan enlaces (`[D1]`, `[A3]`). |
| `create_project` | `POST /api/v1/projects` (`api.py:779-795`) | Requiere `is_system_admin` (devuelve `403 FORBIDDEN` para usuarios regulares). | Hoy `App.tsx` muestra `+ Nuevo Proyecto` a todos los usuarios y no captura errores. Se restringe a `is_system_admin` (`[S2]`). |

## Goals / Non-Goals

**Goals:**
- Alinear `/` (`ProjectDashboardView`) y `ProjectDashboardCard` a la estructura visual, jerarquía y densidad de Stitch `node_3142751962608551881` usando las utilidades estándar Tailwind (`slate-*`, `indigo-*`, `emerald-*`, `amber-*`, `red-*`) y `lucide-react` ya presentes en `npf-web-core-manager`.
- Consumir exactamente 2 endpoints en la carga del dashboard: `GET /api/v1/projects/summary` y `GET /api/v1/projects` (con filtros y paginación server-side).
- Exponer estados `loading`, `empty` (global vs filtrado) y `error` con `Reintentar` de forma independiente por panel.
- Soportar proyectos `ARCHIVED` en modo solo lectura sin bloquear navegación `GET`.
- Garantizar cumplimiento estricto de `[A4]` con todos los `data-container` documentados y sincronizados en Stitch y `05-frontend-web.md`.

**Non-Goals:**
- Implementar el Wizard de Nuevo Proyecto en 4 pasos (`node_10119040237177992449`) ni consumir `POST /api/v1/projects/bootstrap`.
- Modificar `Header.tsx`, `tailwind.config.js` o cargar CDNs externos de Google Fonts / Material Symbols.
- Agregar llamadas a `/projects/:projectKey/settings` por tarjeta o a `/system/watcher-heartbeat`.
- Incorporar suscripción SSE (`EventSource`); se mantiene `refetchInterval: 4000` consistente con `useProjectsListQuery` y `useProjectDashboardQuery`.

## Decisions

### 1. Extracción de `ProjectDashboardView` y separación de servicios/hooks
- Extraer `DashboardView` de `src/App.tsx` a `src/modules/projects/ProjectDashboardView.tsx` (mismo patrón modular de `ProjectSettingsView.tsx`, `ProfileView.tsx`, `UsersAdminView.tsx`).
- Mantener `projectsService.getProjects()` retrocompatible (`Promise<Project[]>`) y añadir:
  - `projectsService.getProjectsPage(params?: ListProjectsParams): Promise<PaginatedResponse<Project>>` — construye `URLSearchParams` omitiendo valores vacíos/`undefined`, solicita `GET /api/v1/projects?...` y normaliza el envelope `{ items, total, limit, offset }` (con fallback seguro si un mock legado devuelve `{ data: [] }`, preservando compatibilidad con `src/__tests__/AppAuthIntegration.test.tsx`).
  - `projectsService.getProjectsSummary(): Promise<ProjectsSummaryResponse>` — solicita `GET /api/v1/projects/summary`.
- Crear `src/hooks/useProjectsSummaryQuery.ts` con `queryKey: ['projects_summary']` y `refetchInterval: 4000`.
- Extender `src/hooks/useProjectsListQuery.ts` agregando `useProjectsPageQuery(params)` con `queryKey: ['projects', 'page', params]` (manteniendo `useProjectsListQuery` para compatibilidad). Al crear un proyecto en `new-project-dialog`, invalidar `['projects']` y `['projects_summary']` (el prefijo `['projects']` invalida también `['projects', 'page', ...]`).

### 2. Reconciliación semántica del semáforo de `npf-watcher` y versiones OpenSpec
- Tipo TS: `export type WatcherHealthStatus = 'ONLINE' | 'STALE' | 'OFFLINE';`.
- Mapeo visual en `dashboard-kpi-sync` (defensivo ante valores inesperados o respuestas parciales):
  - `ONLINE` → punto/ícono verde (`emerald`), etiqueta **`En línea`**.
  - `STALE` → punto/ícono ámbar (`amber`), etiqueta **`Sin pulso reciente`**.
  - `OFFLINE` (o ausente) → punto/ícono rojo (`red`), etiqueta **`Desconectado`**.
- Texto secundario de telemetría: muestra `watcher_version` (`watcher v0.1.0`) y `target_openspec_version` (`CLI v2.4.1` — con `title` aclarando *"Versión OpenSpec objetivo / CLI reportada por npf-watcher"*), más tiempo relativo de `last_sync_at` (fallback a `watcher_last_heartbeat_at`, o *"Sin sincronización"* si ambos son `null`).
- Helper local `formatRelativeTime(isoDate?: string | null)` reutilizable en el módulo (o extraer si resulta trivial; no sobre-abstraer `[A3]`).

### 3. Mapeo exacto de la franja `dashboard-kpis` (4 columnas, Stitch `node_3142751962608551881`)
1. `dashboard-kpi-questions`:
   - Valor principal: `open_questions_count`.
   - Subtexto: si `blocking_questions_count > 0`, muestra `${blocking_questions_count} bloqueantes` en ámbar/rojo; en caso contrario *"pendientes"* (o *"al día"* si `0`).
   - Acción: enlace `Responder` -> `/questions` solo cuando `open_questions_count > 0`; ícono check verde cuando `0`.
2. `dashboard-kpi-projects`:
   - Valor principal: `active_projects_count` (y `/ ${total_projects_count}` cuando hay proyectos pausados/archivados o como detalle).
   - Subtexto: `${connected_repositories_count} repos · ${stories_completed_count}/${stories_total_count} historias` (`${Math.max(0, stories_total_count - stories_completed_count)} en curso/pendientes` cuando `stories_total_count > 0`).
3. `dashboard-kpi-openspec`:
   - Valor principal: `${synced_repositories_count} / ${connected_repositories_count}` repos sincronizados.
   - Subtexto: `target_openspec_version` (`v2.4.1`) si existe + badge ámbar `${outdated_projects_count} desact.` si `outdated_projects_count > 0` (si `0`, etiqueta *"Al día"*).
4. `dashboard-kpi-sync`:
   - Estado de `npf-watcher` (`ONLINE` / `STALE` / `OFFLINE`), `watcher_version`, `target_openspec_version` y antigüedad relativa del último sync/heartbeat.

> **Nota sobre `data-container` (`[A4]`)**: el HTML actual de Stitch `node_3142751962608551881` solo tiene `app-shell`, `app-header`, `app-nav`, `dashboard-view`, `dashboard-kpis` y `project-card`. `dashboard-kpi-openspec` nombra de forma explícita la 3ª columna ya dibujada en Stitch junto con los contenedores canónicos `dashboard-header`, `dashboard-kpi-questions`, `dashboard-kpi-projects`, `dashboard-kpi-sync`, `dashboard-projects-section` y `dashboard-projects-grid`. La Tarea 5.1 sincroniza estos atributos en Stitch (`edit_screens`) y la Tarea 5.2 los actualiza en `npf-doc-technical-design/docs/05-frontend-web.md` §5.2.

### 4. Diseño de `ProjectDashboardCard` (`data-container="project-card"`)
- **Cabecera**:
  - Clave (`project.key` en monoespaciado).
  - Badge de estado:
    - `ACTIVE` → `variant="success"` con texto `ACTIVE`.
    - `PAUSED` → `variant="secondary"` con texto `PAUSED`.
    - `ARCHIVED` → `variant="outline"`/`slate` atenuado con ícono de candado/archivo y texto **`ARCHIVED · Solo lectura`**.
  - Acción `Configurar proyecto` (`<Link to="/projects/${project.key}/settings">`) con ícono `Settings`/`SlidersHorizontal` y `aria-label`. (Se omiten íconos externos de GitHub y Stitch porque `ProjectResponse` no los incluye.)
  - Si `project.open_questions_count > 0`, badge ámbar clicable hacia `/questions?project=${project.key}`.
- **Cuerpo**:
  - Nombre (`project.name`).
  - `workspace_path` truncado con `title` (o *"Workspace desvinculado"* cuando `status === 'ARCHIVED' && !project.workspace_path`).
  - Fila compacta de métricas:
    - `${project.repositories_count} repositorios` (con detalle `(${project.synced_repositories_count} sinc.)` si `repositories_count > 0 && synced_repositories_count < repositories_count`).
    - `${project.ungrouped_changes_count} sin agrupar` si `> 0`.
  - Bloque de progreso de historias (3 estados explícitos y mutuamente excluyentes):
    1. `project.stories_total_count === 0`: caja suave informativa *"Sin historias definidas"* (y `· ${project.ungrouped_changes_count} changes en historial` si `> 0`) + botón/enlace **`Organizar Historias`** hacia `/projects/${project.key}/changes`.
    2. `project.stories_total_count > 0 && project.progress_pct === null`: etiqueta `${project.stories_completed_count} / ${project.stories_total_count}` + *"Sin tareas estimadas"*, barra al `0%`.
    3. `project.stories_total_count > 0 && project.progress_pct !== null`: etiqueta `${project.stories_completed_count} / ${project.stories_total_count} (${Math.round(clampedPct)}%)`, barra de progreso al `clampedPct%` (`0..100`) y subtexto `${project.stories_completed_count} completadas · ${Math.max(0, project.stories_total_count - project.stories_completed_count)} en curso/pendientes`.
- **Pie de tarjeta**:
  - Grid de 3 botones compactos (siguiendo Stitch `node_3142751962608551881`): **`Cockpit`** (`/projects/${project.key}`), **`Kanban`** (`/projects/${project.key}/kanban`), **`Changes`** (`/projects/${project.key}/changes`). Siempre accesibles en modo lectura para proyectos `ARCHIVED`.
  - Línea inferior de versión OpenSpec:
    - `openspec_version` presente e `is_openspec_outdated === false` → `v${openspec_version} · al día` (verde).
    - `openspec_version` presente e `is_openspec_outdated === true` → `v${openspec_version} · desactualizado` (ámbar, con `title` mostrando `target_openspec_version` cuando exista).
    - `openspec_version` `null` → `Sin versión detectada` (gris neutro).

### 5. Filtros, paginación y RBAC
- Filtros locales en `ProjectDashboardView`:
  - `searchInput`: `debounce` de `250 ms` hacia `debouncedSearch` → `q`. Placeholder: `"Buscar por clave, nombre o ruta..."`.
  - `filterTab`: `'ALL' | 'OUTDATED' | 'ARCHIVED'`.
    - `'ALL'` → sin `openspec_outdated` ni `status`.
    - `'OUTDATED'` → `openspec_outdated: true`.
    - `'ARCHIVED'` → `status: 'ARCHIVED'`.
  - `offset`: se reinicia a `0` cada vez que cambia `debouncedSearch` o `filterTab`. Tamaño de página: `PAGE_SIZE = 50` (default del backend). Controles `Anterior` / `Siguiente` visibles cuando `total > PAGE_SIZE`.
  - Conteo en pills: `Todos (${summary?.total_projects_count ?? total})` y `OpenSpec desactualizado (${summary?.outdated_projects_count ?? 0})` sin inventar conteo de archivados (ya que `summary` no separa `ARCHIVED` de `PAUSED`).
- RBAC (`[S2]`):
  - `const canCreateProject = Boolean(user?.is_system_admin);` (desde `useAuth()`).
  - Solo si `canCreateProject` se renderizan el botón `Nuevo Proyecto`, la tarjeta punteada `Registrar Nuevo Proyecto` y el modal `new-project-dialog`.
  - En `new-project-dialog`: estado `isSubmitting`, error inline `createError` (extraído de `ApiError` de forma sanitizada), reset del formulario al cerrar o crear exitosamente, e invalidación de `['projects']` y `['projects_summary']`.

### 6. Compatibilidad con pruebas existentes
- En `src/__tests__/AppAuthIntegration.test.tsx`, el mock actual usa `if (url.includes('/projects')) return { data: [] }`, que también interceptaría `/projects/summary`. Se actualizará ese mock para responder un `ProjectsSummaryResponse` válido en `/projects/summary` y `PaginatedResponse` en `/projects`, manteniendo intactas todas las aserciones de autenticación/logout/refresh.

### 7. Flujo de datos

```mermaid
sequenceDiagram
    participant U as Usuario
    participant V as ProjectDashboardView (/)
    participant S as npf-svc-core-manager (/api/v1)

    U->>V: Navega a /
    par Métricas globales
        V->>S: GET /projects/summary (cada 4s)
        S-->>V: ProjectsSummaryResponse (watcher ONLINE/STALE/OFFLINE, KPIs)
    and Lista filtrada/paginada
        V->>S: GET /projects?limit=50&offset=0&q=&openspec_outdated=&status=
        S-->>V: PaginatedResponse[ProjectResponse]
    end
    Note over V: Error en un endpoint muestra banner + Reintentar sin bloquear el otro
    U->>V: Crea proyecto (solo is_system_admin)
    V->>S: POST /projects
    S-->>V: 201 Created / 403 / 409 / 422
    V->>S: Invalida ['projects'] y ['projects_summary']
```

## Risks / Trade-offs

- **Mapeo visual de `DESIGN_V2` (Material 3) hacia Tailwind actual**: Stitch `node_3142751962608551881` emplea tokens Material 3 y Material Symbols no instalados en `npf-web-core-manager`. *Mitigación*: respetar fielmente layout, proporciones, densidad y jerarquía usando la paleta estándar Tailwind (`slate`, `indigo`, `emerald`, `amber`, `red`) e íconos `lucide-react` ya utilizados en `ProjectOperationsDashboard`, `ProjectSettingsView`, `ProfileView` y `UsersAdminView`.
- **Diferencia menor entre el texto de `NPF-26` (`OK`) y backend (`ONLINE`)**: *Mitigación*: consumir `ONLINE | STALE | OFFLINE` directamente sin traducir ni adulterar el valor del contrato, presentando texto legible en español (*En línea*, *Sin pulso reciente*, *Desconectado*).
- **`target_openspec_version` vs `openspec_cli_version`**: si en un entorno se configura `NPF_TARGET_OPENSPEC_VERSION` distinto de la versión CLI instalada en `npf-watcher`, `/projects/summary` devolverá la versión objetivo configurada. *Mitigación*: documentar en `design.md` y tooltip UI; si más adelante se requiere mostrar ambos valores por separado, podrá sumarse `GET /api/v1/system/watcher-heartbeat`.
- **Sincronización Stitch en `DESIGN_V2`**: las herramientas MCP permiten `edit_screens` sobre `node_3142751962608551881`; si existiera alguna restricción transitoria al editar la pantalla en la fase de implementación, se registrará explícitamente antes del archivo (`[A4]`, `[Q4]`).

## Verification Plan

1. `npm test` (Vitest + React Testing Library) incluyendo `ProjectDashboardView.test.tsx`, `projectsServiceDashboard.test.ts` y `AppAuthIntegration.test.tsx`.
2. `npm run build` (`tsc && vite build`) sin errores TypeScript ni de empaquetado.
3. `openspec validate "npf-web-core-manager-npf-26-1" --strict` y verificación de sincronización con `npf-watcher`.
4. Validación visual y de `data-container` contra Stitch `node_3142751962608551881` (`[A4]`) y actualización de `npf-doc-technical-design/docs/05-frontend-web.md`.
