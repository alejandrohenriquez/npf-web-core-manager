## 1. Tipos, Cliente HTTP y Hooks

- [x] 1.1 Extender `src/types/index.ts` con `repositories_count`, `synced_repositories_count`, `stories_completed_count`, `stories_total_count`, `openspec_version`, `is_openspec_outdated` y `last_synced_at` en `Project`, además de `WatcherHealthStatus` (`'ONLINE' | 'STALE' | 'OFFLINE'`), `ProjectsSummaryResponse` y `ListProjectsParams` alineados con `npf-svc-core-manager/app/schemas.py`.
- [x] 1.2 Extender `src/services/projectsService.ts` con `getProjectsPage(params?)` (`GET /api/v1/projects` retornando `PaginatedResponse<Project>` con filtros `q`, `status`, `openspec_outdated`, `limit`, `offset` y fallback compatible con `{ data: [] }`) y `getProjectsSummary()` (`GET /api/v1/projects/summary`), preservando `getProjects()`.
- [x] 1.3 Crear `src/hooks/useProjectsSummaryQuery.ts` (`queryKey: ['projects_summary']`, `refetchInterval: 4000`) y agregar `useProjectsPageQuery(params)` en `src/hooks/useProjectsListQuery.ts` (`queryKey: ['projects', 'page', params]`, `refetchInterval: 4000`).

## 2. Tarjeta `ProjectDashboardCard` Enriquecida

- [x] 2.1 Actualizar `src/modules/projects/ProjectDashboardCard.tsx` (`data-container="project-card"`) aceptando opcionalmente `targetOpenspecVersion?: string | null` y alineándola visualmente a Stitch `node_3142751962608551881`:
  - Mostrar `key`, badge `ACTIVE` / `PAUSED` / `ARCHIVED · Solo lectura`, enlace de configuración `/projects/:projectKey/settings` y badge de preguntas `/questions?project=:projectKey` cuando `open_questions_count > 0` (sin enlaces externos simulados a GitHub ni Stitch).
  - Mostrar `workspace_path` (o *"Workspace desvinculado"* si está `ARCHIVED` sin ruta), `repositories_count` (`synced_repositories_count` si difiere) y `ungrouped_changes_count`.
  - Implementar los 3 estados de progreso: `stories_total_count === 0` (*"Sin historias definidas"* + `· N changes en historial` + botón `Organizar Historias` hacia `/projects/:projectKey/changes`), `progress_pct === null` (`completed / total` + *"Sin tareas estimadas"*) y con porcentaje (`completed / total (pct%)`, barra `0..100%` y desglose `${completed} completadas · ${remaining} en curso/pendientes`).
  - Mostrar footer con accesos a `Cockpit`, `Kanban` y `Changes` (siempre navegables en proyectos `ARCHIVED`) e indicador OpenSpec (`vX.Y.Z · al día`, `vX.Y.Z · desactualizado` o `Sin versión detectada`).

## 3. Vista `ProjectDashboardView` y Enrutamiento

- [x] 3.1 Crear `src/modules/projects/ProjectDashboardView.tsx` fiel a Stitch `node_3142751962608551881` (`[A4]`) con todos los `data-container` canónicos (`dashboard-view`, `dashboard-header`, `dashboard-kpis`, `dashboard-kpi-questions`, `dashboard-kpi-projects`, `dashboard-kpi-openspec`, `dashboard-kpi-sync`, `dashboard-projects-section`, `dashboard-projects-grid`, `new-project-dialog`):
  - Consumir `useProjectsSummaryQuery()` y `useProjectsPageQuery(params)` (eliminando `useQuestionsInboxQuery` del dashboard).
  - Implementar el semáforo real de `npf-watcher` (`ONLINE` / `STALE` / `OFFLINE`), `watcher_version`, `target_openspec_version` y antigüedad relativa de `last_sync_at` / `watcher_last_heartbeat_at`.
  - Implementar búsqueda con *debounce* (`q`, placeholder por clave/nombre/ruta), pills de filtro (`Todos`, `OpenSpec desactualizado`, `Archivados`) y paginación `Anterior`/`Siguiente` cuando `total > limit`.
  - Restringir `Nuevo Proyecto`, la tarjeta punteada `Registrar Nuevo Proyecto` y `new-project-dialog` a `user?.is_system_admin === true` (`[S2]`), añadiendo estado `isSubmitting`, error inline sanitizado (`403`, `409`, `422`, red) e invalidación de `['projects']` y `['projects_summary']` al crear.
  - Implementar estados `loading` (esqueletos independientes manteniendo `dashboard-header`), `empty` (sin proyectos vs sin resultados con `Limpiar filtros`) y `error` independientes con botón `Reintentar` en KPIs y grilla.
- [x] 3.2 Reemplazar la función inline `DashboardView` en `src/App.tsx` por `ProjectDashboardView` en la ruta protegida `/` (preservando `RequireAuth` y el `<h1>` *"Dashboard de Proyectos"*).

## 4. Pruebas Automatizadas (Vitest + React Testing Library)

- [x] 4.1 Crear `src/services/__tests__/projectsServiceDashboard.test.ts` validando `getProjectsSummary`, `getProjectsPage` (query params `q`, `status`, `openspec_outdated`, `limit`, `offset` y normalización `PaginatedResponse` / fallback `{ data: [] }`) y retrocompatibilidad de `getProjects`.
- [x] 4.2 Crear `src/modules/projects/__tests__/ProjectDashboardView.test.tsx` cubriendo: 4 KPIs desde `/projects/summary` (incluyendo acceso a `/questions` cuando `open_questions_count > 0` y ausencia cuando `0`); semáforo `ONLINE`/`STALE`/`OFFLINE` y valores `null` de versiones; tarjetas `ACTIVE`, `ARCHIVED · Solo lectura` (workspace desvinculado y navegación activa), `openspec_version` al día/desactualizado/`null`, estado inicial `Organizar Historias` (`stories_total_count === 0`), historias sin tareas (`progress_pct === null`) y ausencia de enlaces GitHub/Stitch simulados; búsqueda, filtros (`openspec_outdated=true`, `status=ARCHIVED`) y paginación (`offset=50`); RBAC `is_system_admin` (`true` vs `false`) y errores `403`/`409`/`422` en `new-project-dialog`; estados `loading`, `empty` (global y filtrado con `Limpiar filtros`) y `error` independiente con `Reintentar`; y presencia de los 10 `data-container` canónicos (`dashboard-view`..`project-card`).
- [x] 4.3 Actualizar los mocks de `src/__tests__/AppAuthIntegration.test.tsx` para responder `ProjectsSummaryResponse` en `/projects/summary` y `PaginatedResponse` en `/projects`, confirmando que todos los tests de autenticación siguen pasando.

## 5. Sincronización con Google Stitch y Documentación Técnica

- [x] 5.1 Sincronizar la pantalla Stitch canónica `node_3142751962608551881` (`projects/17060361252442863318`) vía `edit_screens` (o `stitch:update_screen` en `DESIGN_V2` verificando SHA-256 `AF0D59CBA70A8A4D46A09B471E1023C186E0D794BF2381371C115A1800396C4C`, `39794` bytes): añadir los atributos `data-container` faltantes (`dashboard-header`, `dashboard-kpi-questions`, `dashboard-kpi-projects`, `dashboard-kpi-openspec`, `dashboard-kpi-sync`, `dashboard-projects-section`, `dashboard-projects-grid`), actualizar el KPI de sincronización a `npf-watcher` (`ONLINE`/`STALE`/`OFFLINE`, versión y CLI), reflejar el badge `ARCHIVED · Solo lectura` y estado *"Organizar Historias"*, actualizar el placeholder del buscador y retirar enlaces simulados a GitHub/Stitch (`[A4]`).
- [x] 5.2 Actualizar `npf-doc-technical-design/docs/05-frontend-web.md` (§3.1, §4, §5.1 fila 4 y §5.2 mapa `data-container`) registrando `ProjectDashboardView.tsx`, `useProjectsSummaryQuery.ts`, `dashboard-kpi-openspec` y las brechas contractuales documentadas (ausencia de `github_org`/`stitch_project_url` y enum real `ONLINE/STALE/OFFLINE`).

## 6. Verificación de Calidad y Build

- [x] 6.1 Ejecutar `npm test`, `npm run build` (`tsc && vite build`) y `openspec validate "npf-web-core-manager-npf-26-1" --strict` en `npf-web-core-manager`, verificando cero errores o regresiones (`[Q3]`, `[Q4]`).
