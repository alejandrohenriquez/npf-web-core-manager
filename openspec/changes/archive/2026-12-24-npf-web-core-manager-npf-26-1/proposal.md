# Proposal

> **Historia padre**: `NPF-26` (`NPF-E2` — Enriquecimiento de Contratos Core, Cockpit, Kanban y Constitución)
> **Change**: `NPF-26.1` (`npf-web-core-manager`)
> **Dependencias cerradas**: `NPF-4` / `NPF-4.1` (`DONE` — métricas globales en `GET /api/v1/projects/summary`, versión OpenSpec por proyecto y heartbeat de `npf-watcher`), `NPF-11` / `NPF-11.1` (`DONE` — archivado de proyectos en modo solo lectura y desvinculación de workspace), `NPF-18` (`DONE` — autenticación local y guarda de sesión web)
> **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`)
> **Pantalla Stitch de referencia**: `node_3142751962608551881` (*Dashboard de Proyectos - OpenData*)
> **Referencias de diseño**: `npf-doc-technical-design/docs/05-frontend-web.md` (§3.1, §3.9, §5), `npf-doc-technical-design/docs/03-backend-api.md` (§4.1, §4.5), `npf-doc-technical-design/docs/09-glosario.md` y contratos vivos en `npf-svc-core-manager/app/{api,schemas,services,domain}.py`
> **Principios constitucionales aplicables**: `[D1]`, `[D3]`, `[A1]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q3]`, `[Q4]`

## Why

La vista raíz **Dashboard de Proyectos (`/`)** de `npf-web-core-manager` todavía opera sobre el contrato mínimo anterior (`GET /api/v1/projects` + `GET /api/v1/questions?status=OPEN`): no consume `GET /api/v1/projects/summary`, muestra un estado estático *"Conectado al Backend"* en lugar de la salud y versión de `npf-watcher`, no expone `openspec_version` ni conteo de repositorios ni desglose de historias en `ProjectDashboardCard`, carece de estado inicial *"Organizar Historias"*, no diferencia visualmente proyectos `ARCHIVED` en modo solo lectura, y no implementa filtros (`q`, `openspec_outdated`, `status`), paginación ni estados `error` con `Reintentar`. Además, el botón `+ Nuevo Proyecto` se muestra sin validar `is_system_admin`, pese a que `POST /api/v1/projects` exige privilegios de administrador (`[S2]`).

Actualizar `/` para alinearla con la pantalla Stitch canónica `node_3142751962608551881` (*Dashboard de Proyectos - OpenData*) y los contratos reales de `npf-svc-core-manager` cierra las brechas de observabilidad multi-proyecto y gobernanza definidas en `NPF-26`, respetando `[D1]`, `[A1]`, `[A3]`, `[A4]`, `[S1]` y `[S2]`.

## What Changes

- **Tipos, cliente REST y hooks (`[A1]`, `[A3]`)**:
  - Extender `Project` en `src/types/index.ts` con los campos vivos de `ProjectResponse` (`repositories_count`, `synced_repositories_count`, `stories_completed_count`, `stories_total_count`, `openspec_version`, `is_openspec_outdated`, `last_synced_at`) y agregar `WatcherHealthStatus` (`'ONLINE' | 'STALE' | 'OFFLINE'`), `ProjectsSummaryResponse` y `ListProjectsParams`.
  - Extender `src/services/projectsService.ts` con `getProjectsPage(params)` (`GET /api/v1/projects` con `PaginatedResponse<Project>` y soporte de `q`, `status`, `openspec_outdated`, `limit`, `offset`, preservando compatibilidad con `getProjects()`) y `getProjectsSummary()` (`GET /api/v1/projects/summary`).
  - Crear `src/hooks/useProjectsSummaryQuery.ts` (y extender `src/hooks/useProjectsListQuery.ts` con `useProjectsPageQuery(params)`) con refresco periódico de `4000 ms`, consistente con el resto de la aplicación.
- **Vista modular `ProjectDashboardView` (`/`) fiel a Stitch `node_3142751962608551881` (`[A4]`)**:
  - Extraer `DashboardView` de `src/App.tsx` hacia `src/modules/projects/ProjectDashboardView.tsx` manteniendo intacta la ruta protegida `/` bajo `RequireAuth` y el `<h1>` *"Dashboard de Proyectos"*.
  - **`dashboard-header`**: etiqueta superior con conteo real de repositorios conectados (`connected_repositories_count`), título y subtítulo, acceso rápido `"Ver N Preguntas"` hacia `/questions` cuando `open_questions_count > 0`, y botón `+ Nuevo Proyecto` restringido a `user?.is_system_admin === true` (`[S2]`).
  - **Franja de KPIs globales (`dashboard-kpis`)** respaldada exclusivamente por `GET /api/v1/projects/summary`:
    - `dashboard-kpi-questions`: total `open_questions_count`, desglose `blocking_questions_count` cuando `> 0`, y acceso directo `Responder` hacia `/questions` cuando `> 0`.
    - `dashboard-kpi-projects`: `active_projects_count` (de `total_projects_count`), `connected_repositories_count` repositorios y resumen global de historias (`stories_completed_count / stories_total_count`, más `${stories_total_count - stories_completed_count} en curso/pendientes`).
    - `dashboard-kpi-openspec`: cobertura de sincronización de repositorios (`synced_repositories_count / connected_repositories_count`), `target_openspec_version` cuando existe y badge ámbar `${outdated_projects_count} desact.` cuando `> 0`.
    - `dashboard-kpi-sync`: semáforo operativo de `npf-watcher` usando el enum real **`ONLINE` / `STALE` / `OFFLINE`** (verde `"En línea"` / ámbar `"Sin pulso reciente"` / rojo `"Desconectado"`), `watcher_version`, versión OpenSpec CLI/objetivo (`target_openspec_version`), y antigüedad relativa de `last_sync_at` / `watcher_last_heartbeat_at`.
  - **Sección `dashboard-projects-section` y barra de filtros**:
    - Búsqueda por texto (`q` sobre `key`, `name`, `workspace_path`) con *debounce* ligero.
    - Pills de filtro conectadas a `GET /api/v1/projects`: `Todos (total_projects_count)`, `OpenSpec desactualizado (outdated_projects_count)` y `Archivados` (`status=ARCHIVED`).
    - Paginación simple cuando `total > items.length` (`limit`/`offset`).
    - Grilla responsiva `dashboard-projects-grid` (1/2/3 columnas) con tarjetas `ProjectDashboardCard` y, únicamente para `is_system_admin === true`, la tarjeta punteada `Registrar Nuevo Proyecto`.
  - **Estados UI obligatorios (`05-frontend-web.md` §3.9)**:
    - `loading` (esqueletos independientes en `dashboard-kpis` y `dashboard-projects-grid` sin perder el shell),
    - `empty` (sin proyectos registrados vs sin coincidencias para filtros activos con botón `Limpiar filtros`),
    - `error` (banners accionables independientes para `/projects/summary` y `/projects` con mensaje sanitizado de `ApiError` y botón `Reintentar`),
    - manejo inline de errores (`403`, `409`, `422`, red) en el diálogo `new-project-dialog` e invalidación de `['projects']` y `['projects_summary']` al crear un proyecto.
- **Tarjeta enriquecida `ProjectDashboardCard` (`data-container="project-card"`)**:
  - Cabecera con clave (`key`), badge de estado (`ACTIVE` verde, `PAUSED` neutro, `ARCHIVED` con etiqueta **`Solo lectura`**), acción de configuración (`/projects/:projectKey/settings`) y badge de preguntas abiertas (`/questions?project=:projectKey`) cuando `open_questions_count > 0`.
  - Métricas reales: `workspace_path` (indicando *"Workspace desvinculado"* cuando `status === 'ARCHIVED'` y no hay ruta), `repositories_count` (`synced_repositories_count / repositories_count` cuando corresponde), `ungrouped_changes_count`, y bloque de progreso de historias:
    - Cuando **`stories_total_count === 0`** (equivalente contractual de `active_stories == 0`): muestra *"Sin historias definidas"* (y `· N changes en historial` si `ungrouped_changes_count > 0`) con botón **`Organizar Historias`** hacia `/projects/:projectKey/changes`.
    - Cuando `stories_total_count > 0` y `progress_pct === null`: muestra `${stories_completed_count} / ${stories_total_count}` y *"Sin tareas estimadas"* (barra `0%`).
    - Cuando `stories_total_count > 0` y `progress_pct !== null`: muestra `${stories_completed_count} / ${stories_total_count} (${Math.round(progress_pct)}%)`, barra de progreso y desglose real (`${completed} completadas · ${remaining} pendientes/en curso`).
  - Pie de tarjeta con accesos a `Cockpit` (`/projects/:projectKey`), `Kanban` (`/projects/:projectKey/kanban`) y `Changes` (`/projects/:projectKey/changes`) — siempre navegables en modo lectura incluso si el proyecto está `ARCHIVED` (`NPF-11.1`).
  - Indicador de versión OpenSpec por proyecto (`openspec_version` + estado *"al día"* vs *"desactualizado"* según `is_openspec_outdated`, o *"Sin versión detectada"* si `null`).
- **Alineación contractual documentada (sin inventar campos ni hacer N+1, `[D1]`, `[A3]`)**:
  - `watcher_status` real en `npf-svc-core-manager/app/domain.py` devuelve `ONLINE | STALE | OFFLINE` (no `OK`); la UI mapea exactamente esos valores.
  - `ProjectResponse` no expone `github_org`, `stitch_project_url`, `active_stories` ni desglose `in_progress`/`todo` por proyecto; se omiten los enlaces externos de GitHub/Stitch presentes en el mockup Stitch y se usa `stories_total_count === 0` para *"Organizar Historias"* y `${stories_completed_count} / ${stories_total_count}` para el progreso.
  - `ProjectsSummaryResponse` expone `watcher_version` y `target_openspec_version` (resuelta desde `NPF_TARGET_OPENSPEC_VERSION` o `openspec_cli_version`); no se invoca un tercer endpoint `/system/watcher-heartbeat` para evitar tráfico redundante.
- **Pruebas automatizadas (`[Q3]`, `[Q4]`)**:
  - Pruebas unitarias y de integración en Vitest + React Testing Library (`ProjectDashboardView.test.tsx` y `projectsServiceDashboard.test.ts`), además de compatibilidad con `src/__tests__/AppAuthIntegration.test.tsx`.
- **Sincronización con Google Stitch y documentación técnica (`[A4]`)**:
  - Sincronizar `node_3142751962608551881` en `projects/17060361252442863318` para incorporar los `data-container` canónicos faltantes (`dashboard-header`, `dashboard-kpi-questions`, `dashboard-kpi-projects`, `dashboard-kpi-openspec`, `dashboard-kpi-sync`, `dashboard-projects-section`, `dashboard-projects-grid`), reflejar `npf-watcher`, badge `ARCHIVED · Solo lectura` y estado *"Organizar Historias"*, y retirar los enlaces de ejemplo no respaldados (GitHub/Stitch) y el placeholder `"Buscar proyecto o Stitch..."`.
  - Actualizar `npf-doc-technical-design/docs/05-frontend-web.md` (§5.1 fila 4 y §5.2 mapa `data-container`).

### Alcance Diferido / No-Objetivos

- **Wizard de Nuevo Proyecto en 4 pasos** (`node_10119040237177992449`, `wizard-view`, `POST /api/v1/projects/bootstrap`): corresponde a otra historia; `NPF-26.1` conserva el diálogo simple `new-project-dialog` con RBAC `is_system_admin` y manejo de errores.
- **Cambios en `Header.tsx`** (campana de `/notifications`, icono global de configuración, o badge en `app-nav`): fuera de alcance de `NPF-26.1` para no introducir rutas inexistentes ni afectar los tests transversales de sesión/perfil/admin.
- **Enlaces externos `github_org` y `stitch_project_url` en `project-card` y búsqueda por Stitch**: diferidos hasta que `ProjectResponse` exponga dichos campos en `npf-svc-core-manager`.
- **Suscripción SSE en tiempo real** (`POST /api/v1/events/stream-ticket`): no requerida en `NPF-26`; se mantiene polling cada `4000 ms` coherente con el resto de hooks.
- **Modificaciones a `npf-svc-core-manager` o `npf-watcher`**: este Change consume exclusivamente contratos ya implementados.

## Capabilities

### New Capabilities
- `multi-project-dashboard-ui`: Vista raíz `/` enriquecida con métricas globales (`GET /api/v1/projects/summary`), semáforo operativo y versión de `npf-watcher`, filtros/paginación server-side (`GET /api/v1/projects`), tarjeta `ProjectDashboardCard` enriquecida (`openspec_version`, repositorios, desglose de historias, estado `ARCHIVED` solo lectura y `"Organizar Historias"`), RBAC para creación de proyectos, estados `loading`/`empty`/`error` con `Reintentar` y trazabilidad `data-container` con Google Stitch `node_3142751962608551881`.

### Modified Capabilities
- *(Ninguna — no se alteran las especificaciones `local-web-authentication`, `local-user-profile`, `local-users-admin` ni `project-settings-and-telegram-ui`.)*

## Impact

- **`npf-web-core-manager`**:
  - Nuevos: `src/hooks/useProjectsSummaryQuery.ts`, `src/modules/projects/ProjectDashboardView.tsx`, `src/modules/projects/__tests__/ProjectDashboardView.test.tsx`, `src/services/__tests__/projectsServiceDashboard.test.ts`.
  - Modificados: `src/types/index.ts`, `src/services/projectsService.ts`, `src/hooks/useProjectsListQuery.ts`, `src/modules/projects/ProjectDashboardCard.tsx`, `src/App.tsx`, `src/__tests__/AppAuthIntegration.test.tsx`.
- **Google Stitch (`projects/17060361252442863318`)**: actualización de pantalla `node_3142751962608551881` durante la implementación (`[A4]`).
- **`npf-doc-technical-design`**: actualización de `docs/05-frontend-web.md` (§3.1, §4, §5.1 fila 4 y §5.2).
- **`npf-svc-core-manager` / `npf-watcher`**: sin cambios (solo consumo de contratos existentes).
