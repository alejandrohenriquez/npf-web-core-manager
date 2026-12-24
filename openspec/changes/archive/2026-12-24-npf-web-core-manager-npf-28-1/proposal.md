# Proposal

> **Historia padre**: `NPF-28` (`NPF-E5` — Integración con GitHub (PAT Local), Repositorios y Artefactos Publicados)
> **Change**: `NPF-28.1` (`npf-web-core-manager`)
> **Dependencias cerradas**: `NPF-16` (`DONE` — detalle de repositorio, métricas de Changes aplicados y filtros en Mapa de Repositorios), `NPF-17` (`DONE` — conector GitHub con PAT local, sync de PRs, CI Checks y Artefactos), `NPF-18` (`DONE` — vista de Inicio de Sesión Local y guarda de sesión en Web Console)
> **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`)
> **Pantallas Stitch de referencia**:
> - `node_13893959505202819783` (*Mapa de Repositorios - OD*)
> - `node_10604907603849960075` (*Detalle de Repositorio (od-svc-core-manager) - OD*)
> **Referencias de diseño**: `npf-doc-technical-design/docs/05-frontend-web.md` (§3.4, §3.8, §3.9, §4, §5.1 filas 13-14, §5.2), `npf-doc-technical-design/docs/09-glosario.md` y contratos vivos en `npf-svc-core-manager/app/{api,github_api,github_sync,github_client,schemas,services,domain}.py`
> **Principios constitucionales aplicables**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A2]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q3]`, `[Q4]`

## Why

Aunque `npf-svc-core-manager` ya expone los endpoints enriquecidos de repositorios (`NPF-16.1`) y la sincronización bajo demanda con GitHub usando PAT local cifrado (`NPF-17.1`), `npf-web-core-manager` todavía carece de las dos vistas dedicadas diseñadas en Google Stitch:

1. Hoy el inventario de repositorios solo existe como sub-pestaña básica dentro de `/projects/:projectKey/changes` (`ProjectRepositoryMatrix`), sin consumir `GET /api/v1/projects/{project_ref}/repositories/summary`, sin filtros por `q` y `github_status`, sin métricas de Changes aplicados (`in_main`, `in_pr`, `applied_today`), sin último artefacto ni acción de sincronización GitHub.
2. No existe la vista `/projects/:projectKey/repositories/:repoRef` para inspeccionar metadatos Git, Changes del repositorio, Pull Request activo (`active_pr`), checks de CI (`ci_checks`) y artefactos publicados (`published_artifacts` GHCR/npm/Helm/Release).

Implementar ambas rutas dedicadas fieles a `node_13893959505202819783` y `node_10604907603849960075`, con RBAC *fail-closed* (`DEVELOPER+`), bloqueo de escritura en proyectos `ARCHIVED`, sanitización de URLs y errores (`[S1]`, `[S2]`) y cero datos ficticios (`[D1]`), completa el flujo de trazabilidad repositorio ↔ Change ↔ GitHub/artefactos de `NPF-28`.

## What Changes

- **Alineación estricta con los contratos vivos de `npf-svc-core-manager` (`[D1]`, `[A3]`)**:
  - `GET /api/v1/projects/{project_ref}/repositories/summary` (`VIEWER`): `RepositoryMapSummaryResponse` (`total_repositories_count`, `active_repositories_count`, `synced_repositories_count`, `applied_changes_total`, `applied_changes_in_main`, `applied_changes_in_pr`, `applied_changes_today`, `latest_artifact`, `github_status_counts`).
  - `GET /api/v1/projects/{project_ref}/repositories` (`VIEWER`): query `q?` y `github_status?` (`ALL` | `NOT_CONNECTED` | `CONNECTED` | `SYNCING` | `ERROR`; cualquier otro valor responde `422 VALIDATION_ERROR`). Devuelve arreglo `RepositoryResponse[]` (no paginado).
  - `GET /api/v1/projects/{project_ref}/repositories/{repo_ref}` (`VIEWER`): `RepositoryDetailResponse` (extiende `RepositoryResponse` e incluye `changes: ChangeResponse[]`, `active_pr`, `ci_checks`, `published_artifacts`).
  - `POST /api/v1/projects/{project_ref}/github/sync` (`DEVELOPER+`, `require_writable=True`): body opcional `{ include_packages?: boolean, branch?: string | null }`. Devuelve `GitHubProjectSyncResponse` (`status: 'synced' | 'partial' | 'failed'`, contadores y `results[]`).
  - `POST /api/v1/projects/{project_ref}/repositories/{repo_ref}/github/sync` (`DEVELOPER+`, `require_writable=True`): body opcional `{ include_packages?: boolean, branch?: string | null }`. Devuelve `GitHubRepositorySyncResult`.
  - No se modifica `npf-svc-core-manager` ni el esquema SQL.
- **Capa de tipos, servicios y hooks TanStack Query (`[A1]`)**:
  - Ampliar `src/types/index.ts` con `RepositoryGitHubStatus`, `AppliedChangesSummary`, `AppliedChangeBrief`, `RepositoryPublishedArtifact`, `RepositoryPullRequest`, `RepositoryCiCheck`, `RepositoryMapSummaryResponse`, `RepositoryDetailResponse`, `ListRepositoriesParams`, `GitHubSyncRequest`, `GitHubRepositorySyncResult` y `GitHubProjectSyncResponse`, extendiendo `ProjectRepository` con los campos opcionales reales (`exclude_from_graph`, `coverage_pct`, `openspec_version`, `last_scanned_at`, `applied_changes`, `recent_applied_changes`, `github_status`, `github_url`, `description`, `default_branch`, `active_branch`, `last_commit_sha`, `last_commit_at`, `latest_artifact`) sin romper consumidores existentes.
  - Ampliar `src/services/projectsService.ts` con `getRepositories(projectRef, params?)`, `getRepositoryMapSummary(projectRef)`, `getRepositoryDetail(projectRef, repoRef)`, `syncProjectGitHub(projectRef, payload?)` y `syncRepositoryGitHub(projectRef, repoRef, payload?)`.
  - Crear `src/hooks/useRepositoriesQuery.ts` con `useRepositoriesMapQuery`, `useRepositoriesSummaryQuery`, `useRepositoryDetailQuery`, `useSyncProjectGitHubMutation` y `useSyncRepositoryGitHubMutation` integrados con `useRealtimeRefetchInterval(...)` e invalidación de cachés al finalizar cada sync (incluso ante respuestas `partial`/`failed` HTTP 200 porque el backend persiste estados `ERROR` por repositorio).
- **Vista Mapa de Repositorios (`/projects/:projectKey/repositories`) fiel a `node_13893959505202819783` (`[A4]`)**:
  - Crear `src/modules/projects/RepositoriesMapView.tsx` y helper compartido `src/modules/projects/repositoryFormatters.ts` (reutilizando `resolveSafeExternalUrl` y `formatShortSha` de `src/modules/notifications/notificationUtils.ts`).
  - Cabecera de contexto (`repositories-header`) con regreso al Cockpit, clave del proyecto, `<h1>Repositorios</h1>` y control segmentado (`Catálogo de Changes`, `Mapa de Repositorios`, `Constitución`).
  - Banner condicional `repositories-readonly-banner` cuando el proyecto está `ARCHIVED` o el usuario no cuenta con `DEVELOPER+` / `is_system_admin` (evaluación *fail-closed* vía `useUserProfileQuery()`).
  - Franja de 4 KPIs reales (`repositories-kpis`) alimentada por `GET /repositories/summary`.
  - Barra de filtros y acciones (`repositories-filter-toolbar`): búsqueda `q` con *debounce* `250 ms`, selector `github_status` con valores reales (`ALL`, `CONNECTED`, `SYNCING`, `ERROR`, `NOT_CONNECTED`), cambio entre **Matriz** (`repo-matrix`) y **Grafo** (`repo-graph`, reutilizando `ProjectRepositoryGraph.tsx`) y botón `Sincronizar GitHub` con feedback inline (`repositories-sync-feedback`).
  - Estados `loading`, `empty` (global vs filtrado con `Limpiar filtros`) y `error` con `Reintentar`.
- **Vista Detalle de Repositorio (`/projects/:projectKey/repositories/:repoRef`) fiel a `node_10604907603849960075` (`[A4]`)**:
  - Crear `src/modules/projects/RepositoryDetailView.tsx`.
  - Cabecera (`repository-detail-header`) con regreso a `/projects/:projectKey/repositories`, nombre del repositorio, pill de ramas (`default_branch · active_branch`), enlace seguro a `github_url` / descripción, botón `Catálogo de Changes` y botón `Sincronizar GitHub` del repositorio (mismas reglas RBAC y `ARCHIVED`).
  - Franja de 4 KPIs (`repository-detail-kpis`): `Versión artefacto`, `Changes aplicados`, `Estado en GitHub` y `Último commit`.
  - Layout asimétrico de 2 columnas (`lg:grid-cols-12`):
    - Izquierda (`repository-detail-changes`, 7 cols): tabla de `changes[]` devueltos por `GET /repositories/{repoRef}` con filtro `Todos` / `Aplicados`, badges de fase, versión de artefacto vinculado por `change_id` y enlace a `/projects/:projectKey/changes`.
    - Derecha (5 cols): tarjeta `Estado en GitHub` (`repository-detail-github-card` con `active_pr` y lista de `ci_checks` incluyendo estado, conclusión, duración formateada y URL externa segura) y tarjeta `Artefactos publicados` (`repository-detail-artifacts-card` soportando `CONTAINER`/GHCR, `NPM`, `HELM`, `RELEASE`, destacando `latest_artifact`, `commit_sha` corto, fecha relativa, enlace seguro y Change vinculado).
  - Estados reales `loading`, `empty` y `error` (`repository-detail-error` con `Revisar conexión` hacia `/projects/:projectKey/settings` y `Reintentar`), sin el switcher de simulación de Stitch ni IPs fijas.
- **Rutas, navegación e invalidación SSE**:
  - Registrar `/projects/:projectKey/repositories` y `/projects/:projectKey/repositories/:repoRef` bajo `RequireAuth` en `src/App.tsx`.
  - Añadir accesos hacia `/projects/:projectKey/repositories` desde `ProjectOperationsDashboard.tsx` (`cockpit-header`) y `ChangesAndReposView` (`src/App.tsx`), manteniendo intactas las sub-pestañas existentes en `/projects/:projectKey/changes` y `ProjectRepositoryMatrix.tsx`.
  - Actualizar `src/modules/realtime/RealtimeEventsContext.tsx` para invalidar también `repositories_summary` y `repository_detail` en `openspec.sync.completed`, `change.updated` y `stream.reset`.
- **Documentación y declaración explícita de divergencias `[A4](d)`**:
  - Sin ediciones remotas de HTML en Google Stitch (`DESIGN_V2` rechaza `edit_screens` y CLI sin autenticar). Todas las divergencias guiadas por contrato y contenedores `data-container` adicionales se declaran explícitamente en `design.md` y se incluyen tareas para actualizar `npf-doc-technical-design/docs/05-frontend-web.md` (§3.8, §4, §5.1 filas 13-14 y §5.2).
- **Pruebas automatizadas (`[Q3]`, `[Q4]`)**:
  - Pruebas Vitest + React Testing Library para `projectsService` (repositorios y GitHub sync), `RepositoriesMapView`, `RepositoryDetailView` y la invalidación SSE ampliada en `RealtimeEventsContext`.

### Alcance Diferido / No-Objetivos

- **Cambios en `npf-svc-core-manager` o base de datos**: todos los endpoints y migraciones ya fueron entregados en `NPF-16.1` y `NPF-17.1`.
- **Edición remota HTML en Google Stitch (`stitch:edit_screens` / `stitch:update_screen`)**: explícitamente excluida; se mantiene trazabilidad vía `[A4](d)` en `design.md` y `05-frontend-web.md`.
- **Ruta dedicada `/projects/:projectKey/changes/:ref` o `/projects/:projectKey/constitution`**: no existen en `App.tsx`; los enlaces internos apuntan a `/projects/:projectKey/changes`.
- **Verificación de repositorio en alta (`verify-repository`) o gestión de PAT**: permanecen en `/projects/:projectKey/settings` (`NPF-25.1` / `NPF-33.2`).
- **Métricas de PR no expuestas por backend** (`+líneas / -líneas`, conteo de revisiones pendientes) o etiquetas de entorno inventadas (`producción`, `latest-rc`): omitidas para respetar `[D1]`.

## Capabilities

### New Capabilities
- `repositories-map-and-detail-ui`: Vistas dedicadas `/projects/:projectKey/repositories` (`repositories-view`) y `/projects/:projectKey/repositories/:repoRef` (`repository-detail`) alineadas con `node_13893959505202819783` y `node_10604907603849960075`, con KPIs reales, filtros `q`/`github_status`, cambio entre `repo-matrix` y `repo-graph`, sincronización GitHub con RBAC `DEVELOPER+` y bloqueo `ARCHIVED`, detalle de PR/CI/artefactos, estados `loading`/`empty`/`error` y trazabilidad `data-container`.

### Modified Capabilities
- `realtime-sse-client`: Amplía la invalidación reactiva de TanStack Query para incluir `['repositories_summary', projectKey]` y `['repository_detail', projectKey]` (y `['repositories_summary']` / `['repository_detail']` en `stream.reset`) ante eventos `openspec.sync.completed`, `change.updated` y `stream.reset`.

## Impact

- **`npf-web-core-manager`**:
  - Nuevos: `src/hooks/useRepositoriesQuery.ts`, `src/modules/projects/repositoryFormatters.ts`, `src/modules/projects/RepositoriesMapView.tsx`, `src/modules/projects/RepositoryDetailView.tsx`, y pruebas en `src/services/__tests__/projectsServiceRepositories.test.ts`, `src/modules/projects/__tests__/RepositoriesMapView.test.tsx`, `src/modules/projects/__tests__/RepositoryDetailView.test.tsx`.
  - Modificados: `src/types/index.ts`, `src/services/projectsService.ts`, `src/App.tsx`, `src/modules/projects/ProjectOperationsDashboard.tsx`, `src/modules/realtime/RealtimeEventsContext.tsx` y pruebas asociadas de `RealtimeEventsContext`.
- **`npf-doc-technical-design`**: actualización de `docs/05-frontend-web.md` (§3.8, §4, §5.1 filas 13-14 y §5.2).
- **`npf-svc-core-manager` y Google Stitch**: sin modificaciones.
