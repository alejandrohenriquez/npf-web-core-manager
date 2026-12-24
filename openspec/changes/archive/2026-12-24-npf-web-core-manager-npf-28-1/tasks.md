# Tasks

## 1. Contratos TypeScript, Servicios HTTP y Hooks TanStack Query
- [x] 1.1 Ampliar `src/types/index.ts` con `RepositoryGitHubStatus`, `AppliedChangesSummary`, `AppliedChangeBrief`, `RepositoryPublishedArtifact`, `RepositoryPullRequest`, `RepositoryCiCheck`, `RepositoryMapSummaryResponse`, `RepositoryDetailResponse`, `ListRepositoriesParams`, `GitHubSyncRequest`, `GitHubRepositorySyncResult` y `GitHubProjectSyncResponse`, y agregar los campos opcionales reales en `ProjectRepository` sin romper consumidores existentes.
- [x] 1.2 Actualizar `src/services/projectsService.ts` añadiendo parámetros `q`/`github_status` en `getRepositories`, y creando `getRepositoryMapSummary`, `getRepositoryDetail`, `syncProjectGitHub` y `syncRepositoryGitHub` (con `encodeURIComponent` y omitiendo `github_status='ALL'` y `q` vacío).
- [x] 1.3 Crear `src/hooks/useRepositoriesQuery.ts` con `useRepositoriesMapQuery`, `useRepositoriesSummaryQuery`, `useRepositoryDetailQuery`, `useSyncProjectGitHubMutation` y `useSyncRepositoryGitHubMutation` integrados con `useRealtimeRefetchInterval(8000)` e invalidación en `onSettled` de `repositories`, `repositories_summary`, `repository_detail`, `repository_graph`, `project` y `notifications`.
- [x] 1.4 Actualizar `src/modules/realtime/RealtimeEventsContext.tsx` para invalidar `repositories_summary` y `repository_detail` (y `repositories` en `change.updated`) ante `openspec.sync.completed`, `change.updated` y `stream.reset`.

## 2. Helpers de Formato, Seguridad y RBAC Fail-Closed
- [x] 2.1 Crear `src/modules/projects/repositoryFormatters.ts` reutilizando `resolveSafeExternalUrl` y `formatShortSha` de `src/modules/notifications/notificationUtils.ts`, e incluyendo `getGitHubStatusMeta`, `getCiCheckMeta`, `getArtifactTypeMeta`, `formatDurationSeconds`, `formatRelativeDateTime`, `mapGitHubSyncError` y `canSyncGitHubForProject` (*fail-closed* para `DEVELOPER+` / `is_system_admin`).

## 3. Vista Mapa de Repositorios (`/projects/:projectKey/repositories`)
- [x] 3.1 Implementar `src/modules/projects/RepositoriesMapView.tsx` fiel a Stitch `node_13893959505202819783` con los contenedores `repositories-view`, `repositories-header`, `repositories-readonly-banner`, `repositories-kpis`, `repositories-filter-toolbar`, `repositories-view-toggle`, `repositories-sync-feedback`, `repo-matrix`, `repositories-empty-state` y `repositories-error-state`.
- [x] 3.2 Conectar KPIs reales de `GET /repositories/summary`, filtros `q` (debounce `250 ms`) y `github_status` (`ALL`, `CONNECTED`, `SYNCING`, `ERROR`, `NOT_CONNECTED`), acción `Sincronizar GitHub` con manejo de `synced`/`partial`/`failed` y bloqueo `ARCHIVED`/RBAC, y cambio entre matriz (`repo-matrix`) y grafo (`ProjectRepositoryGraph` / `repo-graph`).

## 4. Vista Detalle de Repositorio (`/projects/:projectKey/repositories/:repoRef`)
- [x] 4.1 Implementar `src/modules/projects/RepositoryDetailView.tsx` fiel a Stitch `node_10604907603849960075` con los contenedores `repository-detail`, `repository-detail-header`, `repository-detail-readonly-banner`, `repository-detail-sync-feedback`, `repository-detail-error`, `repository-detail-kpis`, `repository-detail-changes`, `repository-detail-empty`, `repository-detail-github-card` y `repository-detail-artifacts-card`.
- [x] 4.2 Conectar `GET /repositories/{repoRef}` y `POST /repositories/{repoRef}/github/sync`, mostrando metadatos Git (`default_branch`, `active_branch`, `last_commit_sha`, `last_commit_at`, `github_status`, `github_url`), tabla de Changes con filtro `Todos`/`Aplicados` y cruce por `change_id`, bloque `Estado en GitHub` (`active_pr` + `ci_checks` con duración) y bloque `Artefactos publicados` (`CONTAINER`/GHCR, `NPM`, `HELM`, `RELEASE` + `latest_artifact`), con sanitización de URLs y estados reales `loading`/`empty`/`error` con `Reintentar`.

## 5. Ruteo y Navegación Cruzada
- [x] 5.1 Registrar las rutas protegidas `/projects/:projectKey/repositories` y `/projects/:projectKey/repositories/:repoRef` bajo `RequireAuth` en `src/App.tsx`.
- [x] 5.2 Añadir enlaces hacia `/projects/:projectKey/repositories` desde `cockpit-header` en `src/modules/projects/ProjectOperationsDashboard.tsx` y desde `ChangesAndReposView` en `src/App.tsx` sin romper `ProjectRepositoryMatrix.tsx` ni las sub-pestañas existentes.

## 6. Documentación Canónica (`[A4](d)`)
- [x] 6.1 Actualizar `npf-doc-technical-design/docs/05-frontend-web.md` (§3.8, §4, §5.1 filas 13-14 y §5.2) registrando el estado implementado de `node_13893959505202819783` y `node_10604907603849960075`, todas las divergencias `[A4](d)` declaradas en `design.md` y el listado completo de `data-container` adicionales en `kebab-case` (sin ediciones remotas HTML en Stitch `DESIGN_V2`).

## 7. Pruebas Automatizadas y Verificación Final
- [x] 7.1 Añadir `src/services/__tests__/projectsServiceRepositories.test.ts` cubriendo query params de `getRepositories`, `getRepositoryMapSummary`, `getRepositoryDetail`, `syncProjectGitHub` y `syncRepositoryGitHub` (omisión de `ALL`/vacío y encoding de refs).
- [x] 7.2 Añadir `src/modules/projects/__tests__/RepositoriesMapView.test.tsx` cubriendo KPIs reales, filtros `q`/`github_status`, cambio Matriz ↔ Grafo, `Sincronizar GitHub` (`synced`/`partial`/`failed`/error `GITHUB_NOT_CONFIGURED`), bloqueo `VIEWER`/perfil en error/`ARCHIVED`, y estados vacío (global/filtrado con `Limpiar filtros`) y error con `Reintentar`.
- [x] 7.3 Añadir `src/modules/projects/__tests__/RepositoryDetailView.test.tsx` cubriendo metadatos Git, Changes con filtro `Todos`/`Aplicados`, `active_pr`, `ci_checks` con duración, `published_artifacts` (GHCR/npm/Helm/Release + `latest_artifact`), sanitización de URLs inseguras (`javascript:`), `Sincronizar GitHub` del repo, bloqueo `VIEWER`/`ARCHIVED`, estados vacío y error con `Reintentar`.
- [x] 7.4 Actualizar pruebas de `RealtimeEventsContext` verificando la invalidación de `repositories_summary` y `repository_detail` en `openspec.sync.completed`, `change.updated` y `stream.reset`.
- [x] 7.5 Ejecutar `npm test` (Vitest) y `npm run build` (`tsc && vite build`) en `npf-web-core-manager`, confirmar salida verde y validar `openspec validate "npf-web-core-manager-npf-28-1" --strict`.
