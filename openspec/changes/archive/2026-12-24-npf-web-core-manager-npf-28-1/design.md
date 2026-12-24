# Design

> **Historia padre**: `NPF-28` (`NPF-E5`) | **Change**: `NPF-28.1` (`npf-web-core-manager`)
> **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`)
> **Pantallas Stitch vinculadas**:
> - `node_13893959505202819783` — *Mapa de Repositorios - OD* (`/projects/:projectKey/repositories`)
> - `node_10604907603849960075` — *Detalle de Repositorio (od-svc-core-manager) - OD* (`/projects/:projectKey/repositories/:repoRef`)
> **Principios constitucionales aplicados**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A2]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q3]`, `[Q4]`

---

## 1. Contexto y Contratos Backend Verificados (`npf-svc-core-manager`)

Se inspeccionaron directamente `app/api.py`, `app/github_api.py`, `app/github_sync.py`, `app/github_client.py`, `app/schemas.py`, `app/services.py`, `app/domain.py` y `app/auth.py`. Ningún endpoint requiere cambios en el servidor.

| Operación | Método y Ruta Exacta | Auth / RBAC | Request / Query | Respuesta Real | Errores Relevantes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Resumen del mapa | `GET /api/v1/projects/{project_ref}/repositories/summary` | `VIEWER` | — | `RepositoryMapSummaryResponse` | `403`, `404` |
| Lista enriquecida | `GET /api/v1/projects/{project_ref}/repositories` | `VIEWER` | `q?: string`, `github_status?: 'ALL' \| 'NOT_CONNECTED' \| 'CONNECTED' \| 'SYNCING' \| 'ERROR'` | `RepositoryResponse[]` *(array directo, no paginado)* | `403`, `404`, `422 VALIDATION_ERROR` |
| Detalle del repo | `GET /api/v1/projects/{project_ref}/repositories/{repo_ref}` | `VIEWER` | — | `RepositoryDetailResponse` | `403`, `404` |
| Sync proyecto | `POST /api/v1/projects/{project_ref}/github/sync` | `DEVELOPER`, `require_writable=True` | Body opcional `{ include_packages?: boolean, branch?: string \| null }` | `GitHubProjectSyncResponse` (`status: 'synced' \| 'partial' \| 'failed'`) | `403`, `404`, `409 PROJECT_ARCHIVED_READ_ONLY`, `422 GITHUB_NOT_CONFIGURED`, `503 SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED`, `502` |
| Sync repositorio | `POST /api/v1/projects/{project_ref}/repositories/{repo_ref}/github/sync` | `DEVELOPER`, `require_writable=True` | Body opcional `{ include_packages?: boolean, branch?: string \| null }` | `GitHubRepositorySyncResult` | `403`, `404` (`GITHUB_REPOSITORY_NOT_FOUND` o repo ausente), `409 PROJECT_ARCHIVED_READ_ONLY`, `422 GITHUB_NOT_CONFIGURED`, `502`, `503` |

### Detalles contractuales críticos
1. **Enum `github_status`**: los únicos valores válidos en `domain.py` (`REPOSITORY_GITHUB_STATUSES`) son `NOT_CONNECTED`, `CONNECTED`, `SYNCING` y `ERROR`. Enviar `SYNCED`, `PR_OPEN` o `CI_FAILED` (presentes en el mockup Stitch) devuelve HTTP `422 VALIDATION_ERROR`.
2. **Búsqueda `q`**: `list_repositories_enriched` filtra en backend por `ProjectRepository.name`, `Change.change_slug`, `Change.key`, `ChangeArtifact.rel_path` y `specs_inventory`.
3. **Alcance de `changes[]` en detalle**: `get_repository_changes_for_detail` devuelve **todos** los `Change` del repositorio (ordenados por `_applied_changes_order_by()`), mientras que `applied_changes` contabiliza `in_main` (`ARCHIVED`), `in_pr` (`VERIFYING`), `total = in_main + in_pr` y `applied_today` (UTC, excluyendo `IMPORTED_ARCHIVE`).
4. **`active_pr` y `ci_checks`**: solo existen en `GET /repositories/{repo_ref}` (no en `GET /repositories`). `ci_checks` se consulta por `active_pr.head_sha` o `repo.last_commit_sha`.
5. **`published_artifacts[].artifact_type`**: `github_sync.py` emite `RELEASE`, `CONTAINER` (GHCR), `NPM` y `HELM`. La UI debe soportar estos cuatro tipos más un fallback legible para valores desconocidos.
6. **Respuestas `partial` / `failed` con HTTP 200**: `sync_project_github` devuelve HTTP `200` incluso cuando `status` es `'partial'` o `'failed'`; siempre se inspecciona `response.status` y se invalidan las cachés porque el backend persiste `github_status='ERROR'` por repositorio afectado.

---

## 2. Arquitectura Frontend y Flujo de Datos (`npf-web-core-manager`)

```mermaid
flowchart LR
    ROUTER["App.tsx (RequireAuth)"]
    MAP["RepositoriesMapView\n/projects/:projectKey/repositories"]
    DETAIL["RepositoryDetailView\n/projects/:projectKey/repositories/:repoRef"]
    GRAPH["ProjectRepositoryGraph\n(repo-graph)"]
    HOOKS["useRepositoriesQuery.ts\n+ useUserProfileQuery"]
    SSE["RealtimeEventsContext\n(useRealtimeRefetchInterval)"]
    SVC["projectsService.ts"]
    API["npf-svc-core-manager\n/api/v1"]

    ROUTER --> MAP
    ROUTER --> DETAIL
    MAP -->|"toggle Grafo"| GRAPH
    MAP --> HOOKS
    DETAIL --> HOOKS
    SSE -->|"invalidación selectiva\n/ fallback polling"| HOOKS
    HOOKS --> SVC
    SVC --> API
```

### 2.1. Archivos a crear y modificar
- **`src/types/index.ts`** (modificar):
  - Nuevos tipos: `RepositoryGitHubStatus`, `AppliedChangesSummary`, `AppliedChangeBrief`, `RepositoryPublishedArtifact`, `RepositoryPullRequest`, `RepositoryCiCheck`, `RepositoryMapSummaryResponse`, `RepositoryDetailResponse`, `ListRepositoriesParams`, `GitHubSyncRequest`, `GitHubRepositorySyncResult`, `GitHubProjectSyncResponse`.
  - Extender `ProjectRepository` con campos opcionales para mantener compatibilidad 100% con `ProjectRepositoryMatrix.tsx`, `ProjectWizardView.tsx` y `BoardView`.
- **`src/services/projectsService.ts`** (modificar):
  - `getRepositories(projectRef, params?)` (codificando `projectRef` con `encodeURIComponent` y omitiendo `github_status` si es `'ALL'` o vacío, y `q` si está vacío tras `trim()`).
  - `getRepositoryMapSummary(projectRef)`.
  - `getRepositoryDetail(projectRef, repoRef)`.
  - `syncProjectGitHub(projectRef, payload = { include_packages: true })`.
  - `syncRepositoryGitHub(projectRef, repoRef, payload = { include_packages: true })`.
- **`src/hooks/useRepositoriesQuery.ts`** (nuevo):
  - Claves canónicas:
    - `['repositories', projectKey]` *(cuando no hay filtros; con filtros: `['repositories', projectKey, { q, github_status }]`, de modo que `invalidateQueries({ queryKey: ['repositories', projectKey] })` invalide tanto la vista sin filtros como las filtradas)*
    - `['repositories_summary', projectKey]`
    - `['repository_detail', projectKey, repoRef]` *(invalidable por prefijo `['repository_detail', projectKey]`)*
  - Todos los `useQuery` usan `refetchInterval: useRealtimeRefetchInterval(8000)` para desactivar polling cuando SSE está `CONNECTED`.
  - `useSyncProjectGitHubMutation(projectKey)` y `useSyncRepositoryGitHubMutation(projectKey, repoRef)` usan `onSettled` para invalidar:
    - `['repositories', projectKey]`
    - `['repositories_summary', projectKey]`
    - `['repository_detail', projectKey]`
    - `['repository_graph', projectKey]`
    - `['project', projectKey]`
    - `['notifications', projectKey]`
- **`src/modules/projects/repositoryFormatters.ts`** (nuevo):
  - Reutiliza `resolveSafeExternalUrl` y `formatShortSha` de `src/modules/notifications/notificationUtils.ts` (evita duplicación).
  - `getGitHubStatusMeta(status)`: etiquetas y clases semánticas para `CONNECTED`, `SYNCING`, `ERROR`, `NOT_CONNECTED`.
  - `getCiCheckMeta(status, conclusion)`: etiquetas y clases para `SUCCESS`, `FAILURE`, `CANCELLED`, `TIMED_OUT`, `SKIPPED`, `NEUTRAL`, `IN_PROGRESS`, `QUEUED`, etc.
  - `getArtifactTypeMeta(artifactType)`: etiquetas para `CONTAINER` (`GHCR`), `NPM` (`npm`), `HELM` (`Helm`), `RELEASE` (`Release`).
  - `formatDurationSeconds(seconds)`: `null`/`undefined` → `'—'`, `< 60` → `'41s'`, `>= 60` → `'1m 42s'`.
  - `formatRelativeDateTime(iso)`: formato relativo consistente (`hace 2 min`, `hace 3 h`, `Ayer`, fecha local corta).
  - `mapGitHubSyncError(err)`: devuelve `{ message: string; showSettingsLink: boolean }` sanitizado en español para `403`, `404`, `409 PROJECT_ARCHIVED_READ_ONLY`, `422 GITHUB_NOT_CONFIGURED`, `502`, `503` y red (`[S1]`).
  - `canSyncGitHubForProject(profile, projectKey)`: helper *fail-closed* (`true` solo si `profile` cargó sin error y `profile.is_system_admin || membership(projectKey).role in {'OWNER', 'ARCHITECT', 'DEVELOPER'}`).
- **`src/modules/projects/RepositoriesMapView.tsx`** (nuevo):
  - Vista para `/projects/:projectKey/repositories`.
  - Debounce `250 ms` para `q` antes de consultar backend.
  - Alterna entre tabla enriquecida (`repo-matrix`) y `ProjectRepositoryGraph` (`repo-graph`).
  - Mantiene `ProjectRepositoryMatrix.tsx` sin romper su uso actual en `/projects/:projectKey/changes`.
- **`src/modules/projects/RepositoryDetailView.tsx`** (nuevo):
  - Vista para `/projects/:projectKey/repositories/:repoRef`.
  - `changes[]` con filtro pill `Todos (${changes.length})` / `Aplicados (${applied_changes.total})`, predeterminado `Todos` para no ocultar changes `APPLYING`/`READY` en curso (alineado al propio mockup donde `OD-14.1 · APPLYING` aparece en la tabla).
  - Cruce en memoria `artifactsByChangeId` para mostrar la versión/tag vinculada en cada Change y `changesById` para mostrar el chip de Change en cada artefacto publicado.
- **`src/App.tsx`** (modificar):
  - Registrar `<Route path="/projects/:projectKey/repositories" element={<RepositoriesMapRouteView />} />` y `<Route path="/projects/:projectKey/repositories/:repoRef" element={<RepositoryDetailRouteView />} />` dentro de `<RequireAuth>`.
  - En `ChangesAndReposView`, añadir acceso visible a `/projects/${encodeURIComponent(projectKey!)}/repositories` (sin eliminar las sub-pestañas `changes`, `matrix`, `graph`, `constitution`).
- **`src/modules/projects/ProjectOperationsDashboard.tsx`** (modificar):
  - Añadir botón `Repositorios` (`GitBranch` icon) en `cockpit-header` enlazando a `/projects/${encodeURIComponent(projectKey)}/repositories`.
- **`src/modules/realtime/RealtimeEventsContext.tsx`** (modificar):
  - Añadir `scopedKey('repositories_summary', projectKey)` y `scopedKey('repository_detail', projectKey)` a `openspec.sync.completed` y `change.updated`, y `['repositories_summary']`, `['repository_detail']` a `stream.reset` (y `scopedKey('repositories', projectKey)` en `change.updated`).

### 2.2. Seguridad, RBAC y Sanitización (`[S1]`, `[S2]`)
- **Fail-closed RBAC**: mientras `useUserProfileQuery()` esté `isLoading` o `isError`, o si el usuario tiene rol `VIEWER`, `Sincronizar GitHub` permanece `disabled` y se renderiza `repositories-readonly-banner` / `repository-detail-readonly-banner`.
- **Bloqueo en proyectos archivados**: si `project?.status === 'ARCHIVED'`, `Sincronizar GitHub` permanece `disabled` y el banner aclara que el proyecto está en modo solo lectura (`ARCHIVED`). Si un estado obsoleto dejase pasar un clic, el error `409 PROJECT_ARCHIVED_READ_ONLY` se captura y muestra mensaje sanitizado.
- **URLs externas seguras**: `github_url`, `active_pr.url`, `ci_checks[].url` y `published_artifacts[].url` pasan por `resolveSafeExternalUrl` (solo `http:`/`https:`, siempre `target="_blank" rel="noopener noreferrer"`).
- **Redacción de errores**: `mapGitHubSyncError` nunca concatena objetos crudos ni cabeceras; solo traduce códigos conocidos o mensajes sanitizados de `ErrorResponse`.

---

## 3. Trazabilidad UI / Stitch (`[A4]`) y Divergencias Declaradas (`[A4](d)`)

> **Sin edición remota en Google Stitch**: no se ejecutará `stitch:edit_screens` ni `stitch:update_screen` (el CLI no está autenticado y `DESIGN_V2` rechaza `edit_screens`). En cumplimiento de `[A4](d)`, todas las divergencias guiadas por contrato y contenedores `data-container` adicionales se declaran aquí y se reflejarán en `npf-doc-technical-design/docs/05-frontend-web.md` (§5.1 filas 13-14 y §5.2).

### 3.1. Pantalla `node_13893959505202819783` — *Mapa de Repositorios - OD*

- **Contenedores existentes en Stitch HTML**: `app-shell`, `app-header`, `app-nav`, `repositories-view`, `repositories-filter-toolbar`.
- **Contenedores adicionales en React (`data-container` en `kebab-case`)**:
  - `repositories-header` (franja de contexto con enlace de vuelta, clave de proyecto, título y control segmentado)
  - `repositories-readonly-banner` (banner de solo lectura por `ARCHIVED` o rol `< DEVELOPER` / perfil no verificado)
  - `repositories-kpis` (franja compacta de 4 KPIs reales)
  - `repositories-sync-feedback` (banner inline con resultado de `POST /github/sync`)
  - `repositories-view-toggle` (selector `Matriz` / `Grafo`)
  - `repo-matrix` (tabla de repositorios — ya listado en `05-frontend-web.md` §5.2)
  - `repo-graph` (grafo interactivo — ya presente en `ProjectRepositoryGraph.tsx`)
  - `repositories-empty-state` (estado vacío global y filtrado con `Limpiar filtros`)
  - `repositories-error-state` (error de red/API con `Reintentar`)
- **Divergencias declaradas respecto al HTML de Stitch (`[A4](d)`)**:
  1. **Shell/Header**: se reutiliza `Header.tsx` vivo sin IP fija (`192.168.31.30:8010`), versión estática (`CORE MANAGER v1.4.0`), switcher hardcodeado ni avatar `AT`.
  2. **Sin datos de ejemplo ni campos no presentes en lista**: se omiten `od-svc-core-manager`, `OD-14.1`, `ArgoCD Healthy` y cualquier estado de PR/CI inventado en la tabla del mapa (`active_pr` y `ci_checks` solo existen en `GET /repositories/{repoRef}`).
  3. **Filtro y KPI `github_status` reales**: el `<select>` usa `ALL`, `CONNECTED`, `SYNCING`, `ERROR`, `NOT_CONNECTED` en vez de `SYNCED`, `PR_OPEN`, `CI_FAILED` (rechazados con `422`). El KPI `Estado en GitHub` muestra conteos reales de `github_status_counts` en lugar de `4/5 OK · 1 pendiente`.
  4. **KPI `Último artefacto` sin repo slug ficticio**: muestra `version || tag_name || name` y `artifact_type` porque `RepositoryPublishedArtifactStub` no incluye `repository_name`.
  5. **Conmutador Matriz/Grafo**: se agrega `repositories-view-toggle` para alternar entre `repo-matrix` y `repo-graph` según criterio de aceptación de `NPF-28`.
  6. **Enlaces internos a rutas existentes**: `Catálogo de Changes`, `Constitución` y chips de `recent_applied_changes` enlazan a `/projects/:projectKey/changes` (no existen aún rutas `/constitution` ni `/changes/:ref`).
  7. **RBAC `DEVELOPER+` y proyectos `ARCHIVED`**: se añade `repositories-readonly-banner` y deshabilitado *fail-closed* de `Sincronizar GitHub`.
  8. **Iconos y tokens de diseño**: `lucide-react` y clases Tailwind `slate-*` / `indigo-*` / `emerald-*` / `amber-*` / `red-*` consistentes con el resto de la SPA.
  9. **Badge `Constitución`**: se conserva el badge sutil cuando `project.constitution_repository_id === repo.id`.

### 3.2. Pantalla `node_10604907603849960075` — *Detalle de Repositorio (od-svc-core-manager) - OD*

- **Contenedores existentes en Stitch HTML**: `app-shell`, `app-header`, `app-nav`, `repository-detail`.
- **Contenedores adicionales en React (`data-container` en `kebab-case`)**:
  - `repository-detail-header` (franja de contexto con enlace de regreso, nombre, ramas, enlace GitHub y acciones)
  - `repository-detail-readonly-banner` (banner de solo lectura por `ARCHIVED` o rol `< DEVELOPER` / perfil no verificado)
  - `repository-detail-sync-feedback` (banner inline con resultado de `POST /repositories/{repoRef}/github/sync`)
  - `repository-detail-error` (banner de error de red/API con `Revisar conexión` y `Reintentar`)
  - `repository-detail-kpis` (franja compacta de 4 KPIs reales)
  - `repository-detail-changes` (columna izquierda: tabla de Changes, filtro `Todos`/`Aplicados` y vacío `repository-detail-empty`)
  - `repository-detail-github-card` (columna derecha superior: `active_pr` + `ci_checks`)
  - `repository-detail-artifacts-card` (columna derecha inferior: `published_artifacts`)
- **Divergencias declaradas respecto al HTML de Stitch (`[A4](d)`)**:
  1. **Shell/Header**: `Header.tsx` vivo sin IP fija, versión estática ni switcher/avatar hardcodeado.
  2. **Sin switcher simulado `Datos | Vacío | Error red`**: los estados se derivan exclusivamente de TanStack Query (`isLoading`, `isError`, arreglos vacíos).
  3. **Error banner sin IP fija**: no muestra `192.168.31.30:8010`; utiliza `getBackendDisplayHost()` o mensaje genérico sanitizado.
  4. **Sin métricas de PR no expuestas**: se omiten `+412 / -64 líneas` y `1 revisión pendiente` (ausentes de `RepositoryPullRequestStub`); se muestran `is_draft`, `is_ready_to_merge`, `mergeable_state`, `author_login`, `source_branch → target_branch` y enlace externo seguro.
  5. **Tipos de artefacto reales sin etiquetas de entorno inventadas**: la tarjeta `Artefactos publicados` cubre `CONTAINER` (GHCR), `NPM`, `HELM` y `RELEASE` (no solo `GHCR` en cabecera) y omite `(latest-rc)` / `(producción)` no presentes en metadatos.
  6. **Tabla de Changes**: muestra `changes[]` devueltos por `GET /repositories/{repoRef}` con filtro `Todos` (default) / `Aplicados`; la columna `Artefacto` resuelve la versión real si existe un artefacto con `change_id` coincidente (en caso contrario `—`) y enlaza a `/projects/:projectKey/changes`.
  7. **RBAC `DEVELOPER+` y proyectos `ARCHIVED`**: se añade `repository-detail-readonly-banner` y deshabilitado *fail-closed* de `Sincronizar GitHub`.
  8. **Iconos y tokens de diseño**: `lucide-react` y clases Tailwind `slate-*` / `indigo-*` / `emerald-*` / `amber-*` / `red-*`.
  9. **Sanitización de enlaces (`[S1]`)**: toda URL externa (`github_url`, `active_pr.url`, `ci_checks[].url`, `published_artifacts[].url`) se valida con `resolveSafeExternalUrl`.

---

## 4. Riesgos y Mitigaciones

| Riesgo | Mitigación |
| :--- | :--- |
| Parámetro `github_status` inválido provocando `422` | Tipado estricto `'ALL' \| 'NOT_CONNECTED' \| 'CONNECTED' \| 'SYNCING' \| 'ERROR'` y omisión en query string cuando sea `'ALL'`. |
| Regresión en `ProjectRepositoryMatrix.tsx` dentro de `/changes` | No alterar la interfaz de `ProjectRepositoryMatrix.tsx`; el mapa enriquecido vive en `RepositoriesMapView.tsx` reutilizando `ProjectRepositoryGraph.tsx`. |
| Fuga accidental de tokens en errores GitHub | `mapGitHubSyncError` muestra mensajes sanitizados por código (`GITHUB_NOT_CONFIGURED`, `GITHUB_AUTH_FAILED`, `GITHUB_RATE_LIMITED`, etc.) sin volcar cabeceras ni payloads sensibles. |
| URLs `javascript:` en datos externos | Reutilización de `resolveSafeExternalUrl` (`http:` / `https:` únicamente) y `rel="noopener noreferrer"`. |
| Estado de `ARCHIVED` o rol `VIEWER` disparando `POST` | Deshabilitado *fail-closed* en UI (`canSyncGitHubForProject` + `project.status !== 'ARCHIVED'`) respaldado por `require_project_role("DEVELOPER", require_writable=True)` en el servidor. |
