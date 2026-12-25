# project-cockpit-ui Specification

## Purpose

TBD - created by archiving change npf-web-core-manager-npf-34-1. Update Purpose after archive.

## Requirements

### Requirement: Cockpit Operativo desktop y móvil responsive alineado a Stitch
La aplicación SHALL exponer `/projects/:projectKey` bajo `RequireAuth` con `ProjectOperationsDashboard` (`cockpit-view`), fiel a Stitch `node_4626840747927329040` (desktop) y `node_2259157216580984441` (móvil `412px`) en `projects/17060361252442863318`, usando `data-container` en `kebab-case` (`[A4]`).

#### Scenario: Renderizado de zonas canónicas y contenedores en desktop y móvil
- **GIVEN** un usuario autenticado con acceso al proyecto `NPF` navega a `/projects/NPF`
- **AND** `GET /api/v1/projects/NPF/dashboard?recent_limit=30` responde con `ProjectDashboardResponse`
- **WHEN** finaliza la carga
- **THEN** se renderizan `cockpit-view`, `cockpit-header`, `cockpit-kpis`, `cockpit-kpi-human-attention`, `cockpit-kpi-engine-health`, `cockpit-kpi-queue`, `cockpit-kpi-velocity`, `cockpit-metrics-row`, `cockpit-progress-panel`, `cockpit-repo-coverage`, `cockpit-throughput-panel`, `cockpit-focus-section`, `cockpit-blockers-tray`, `cockpit-columns`, `cockpit-pending-queue-panel` y `cockpit-recent-closures-panel`
- **AND** la grilla de KPIs aplica `grid-cols-2 lg:grid-cols-4` (apilada `2x2` en móvil `412px` sin desbordamiento horizontal) y los paneles de métricas, foco y columnas apilan en `grid-cols-1` en móvil
- **AND** `cockpit-header` muestra el estado en tiempo real conectado a `useRealtimeEvents()` (`Live` / `Reconectando` / `Polling`) en lugar de un texto fijo `"Auto-sync 4s"`, y preserva los enlaces URL-encoded a `Tablero Kanban`, `Changes & Repos`, `Repositorios`, `Constitución`, `Notificaciones` y `Configuración`

#### Scenario: Codificación segura de claves de proyecto en consulta de dashboard
- **GIVEN** `projectKey` contiene caracteres que requieren codificación de URL
- **WHEN** `projectsService.getProjectDashboard(projectKey, 30)` construye la petición
- **THEN** invoca `GET /api/v1/projects/{encodeURIComponent(projectKey)}/dashboard?recent_limit=30`

### Requirement: Progreso en 6 fases OpenSpec, stories_pending y cobertura por repositorio
El panel `cockpit-progress-panel` y la franja `cockpit-kpis` SHALL consumir `progress_summary.stories_pending`, `progress_summary.phase_distribution` (las 6 fases canónicas `PENDING`, `PLANNING`, `READY`, `APPLYING`, `VERIFYING`, `ARCHIVED`) y `repository_coverage[]` desde `GET /api/v1/projects/{project_ref}/dashboard`, sin inventar métricas ausentes (`[D1]`).

#### Scenario: Barra de progreso en 6 fases con toggle Historias / Tareas
- **GIVEN** `progress_summary.phase_distribution` contiene las 6 fases (`PENDING`, `PLANNING`, `READY`, `APPLYING`, `VERIFYING`, `ARCHIVED`) con `stories_count`, `changes_count`, `tasks_total` y `tasks_completed`
- **WHEN** el usuario visualiza `cockpit-progress-panel` en modo `Historias` (default)
- **THEN** la barra segmentada y la leyenda muestran los conteos `stories_count` de las 6 fases
- **WHEN** el usuario pulsa el tab táctil `Tareas`
- **THEN** la barra segmentada y la leyenda muestran `tasks_completed`/`tasks_total` (o `tasks_total` cuando corresponda) por cada una de las 6 fases sin desbordar en `412px`

#### Scenario: Fallback determinista cuando phase_distribution está ausente
- **GIVEN** una respuesta legacy de dashboard omite `phase_distribution` o `stories_pending`
- **WHEN** se renderiza `cockpit-progress-panel`
- **THEN** la vista calcula valores seguros por defecto (`stories_pending: 0` y fallback visual sobre `stories_done`, `stories_active`, `stories_planning`, `stories_blocked_*`) sin lanzar excepciones de runtime

#### Scenario: Cobertura OpenSpec por repositorio con enlaces reales
- **GIVEN** `repository_coverage` retorna 2 o más repositorios con `repository_name`, `coverage_pct`, `specs_count`, `active_changes_count`, `archived_changes_count` y `has_openspec`
- **WHEN** se renderiza `cockpit-repo-coverage`
- **THEN** cada tarjeta muestra el nombre del repositorio, su porcentaje real (`0–100%` o `Sin OpenSpec` / `—` cuando `coverage_pct === null`), barra de progreso y conteo de specs/changes
- **AND** el enlace `Ver mapa` apunta a `/projects/:projectKey/repositories` y cada repositorio enlaza a `/projects/:projectKey/repositories/:repoRef` URL-encoded

### Requirement: Salud multi-agente y pipeline OpenSpec en Foco Activo #1
El Cockpit SHALL consumir `engine_health.active_agents_count`, `engine_health.active_changes[]`, `active_change.agent_name` y `active_change.artifact_status` para reflejar ejecución multi-agente real en `cockpit-kpi-engine-health` y `cockpit-active-focus-banner`, navegando a las vistas dedicadas de Change e Historia sin drawers.

#### Scenario: Múltiples agentes activos en paralelo
- **GIVEN** `engine_health.status` es `ACTIVE`, `active_agents_count` es `2` y `active_changes` contiene 2 changes en `APPLYING` con `agent_name: "npf-implementer-agent"` y `artifact_status` (`proposal`, `specs`, `design`, `tasks`)
- **WHEN** se renderiza el Cockpit
- **THEN** `cockpit-kpi-engine-health` muestra el estado `ACTIVO` y el contador `2 agentes activos`
- **AND** `cockpit-active-focus-banner` renderiza el stepper compacto `proposal → specs → design → tasks` reflejando los estados reales (`done` / `skipped` / `pending`) junto al badge de `agent_name`
- **AND** `cockpit-active-agents-list` muestra los changes activos en paralelo y hacer clic en cualquiera navega a `/projects/:projectKey/changes/:ref` sin abrir ningún `Sheet` lateral

#### Scenario: Sin change activo ni elegible
- **GIVEN** `next_work.eligible` es `false` y `engine_health.active_changes` está vacío
- **WHEN** se renderiza `cockpit-focus-section`
- **THEN** se muestra `cockpit-stalled-banner` con el mensaje real de `next_work.message` y los contadores de exclusión (`exclusions`)

### Requirement: Pulso de Velocidad 24H / 7D con comparativa de tendencia
El panel `cockpit-throughput-panel` y el indicador `cockpit-kpi-velocity` SHALL mostrar el ritmo real completado para ventanas `24H` (`window_24h`, `trend_pct`, `trend_direction`) y `7D` (`window_7d`, `trend_7d_pct`, `trend_7d_direction`, `*_prev_7d`) con controles táctiles para `Tareas`, `Changes` e `Historias`.

#### Scenario: Cambio entre ventanas 24H y 7D y métricas
- **GIVEN** `throughput` incluye series `window_24h` (24 buckets) y `window_7d` (7 buckets), `stories_completed_7d: 9`, `stories_completed_prev_7d: 7`, `trend_7d_pct: 28.6` y `trend_7d_direction: "UP"`
- **WHEN** se renderiza `cockpit-kpi-velocity`
- **THEN** se muestra el resumen `7D` con `9` historias cerradas (`+28.6%`) y la referencia horaria `24H` (`tasks_completed_24h` / `tasks_per_hour_24h`)
- **WHEN** el usuario cambia el selector táctil de `24H` a `7D` y de `Tareas` a `Historias` en `cockpit-throughput-panel`
- **THEN** el gráfico renderiza las 7 barras diarias de `stories_completed` y el resumen inferior compara `7D` vs los `7D` previos (`stories_completed_prev_7d`) junto al ciclo medio por change (`avg_change_cycle_minutes`)

### Requirement: Clasificación explícita de execution_state PENDING en cola agrupada y KPI
El Cockpit SHALL reconocer `execution_state === 'PENDING'` y `pipeline_stage` en `execution_queue` y mostrar el conteo `progress_summary.stories_pending` sin clasificar historias `PENDING` como bloqueadas, navegando siempre a rutas dedicadas de Historia y Change.

#### Scenario: Agrupamiento STATUS separa PENDING de bloqueadas y planning
- **GIVEN** `execution_queue` contiene historias con `execution_state` en `IN_PROGRESS`, `PLANNING`, `PENDING` y `BLOCKED_DEPENDENCY`
- **AND** `progress_summary.stories_pending` es `3`
- **WHEN** se renderiza `cockpit-pending-queue-panel` en modo `Por Estado`
- **THEN** `cockpit-kpi-queue` incluye el desglose explícito de `pending`
- **AND** las historias con `execution_state === 'PENDING'` se muestran dentro de su propio grupo (`Cola inicial (PENDING)`) con badge `Pendiente` y **no** dentro de `Espera dependencia / Revisión`

#### Scenario: Alternancia entre Por Estado / Por Módulo y cierres recientes con lotes
- **GIVEN** existen historias en `execution_queue`, ítems en `cockpit-blockers-tray` y cierres en `recent_completed_stories` / `recent_completed_changes`
- **WHEN** el usuario hace clic en una historia o pulsa `Ver Story`
- **THEN** navega a `/projects/:projectKey/stories/:storyKey` sin abrir `StoryDetailSheet`
- **WHEN** el usuario hace clic en un change o pulsa `Ver Change` / `Revisar`
- **THEN** navega a `/projects/:projectKey/changes/:ref` (con `?panel=`/`?artifact=` opcional para revisión de artefactos) sin abrir `Sheet` lateral
- **WHEN** el usuario abre `/projects/:projectKey?story=:key`
- **THEN** la aplicación redirige con `replace` a `/projects/:projectKey/stories/:key` sin renderizar el Cockpit

### Requirement: Estados UI loading, empty y error sanitizado más navegación hacia vistas dedicadas
`ProjectOperationsDashboard` SHALL implementar estados explícitos de carga, vacío y error con `Reintentar` (`05-frontend-web.md` §3.9) sin exponer trazas ni secretos (`[S1]`) y delegar las acciones de revisión protegidas por RBAC (`[S2]`) a las rutas dedicadas `/stories/:storyRef` y `/changes/:ref`.

#### Scenario: Estado loading y recuperación desde error con Reintentar
- **GIVEN** `GET /api/v1/projects/NPF/dashboard` está en carga inicial
- **WHEN** se renderiza el Cockpit
- **THEN** se muestra `cockpit-loading-state` (`aria-busy="true"`) manteniendo accesible la navegación de regreso a `/`
- **GIVEN** la petición falla con error HTTP `500` o error de red
- **WHEN** se renderiza el error
- **THEN** se muestra `cockpit-error-state` (`role="alert"`) sanitizado sin stack traces ni secretos y un botón `Reintentar`

#### Scenario: Bandeja de bloqueos redirige revisión protegida a vista dedicada
- **GIVEN** el proyecto está `ARCHIVED` o el usuario tiene rol `VIEWER`
- **WHEN** el usuario pulsa `Revisar` o `Ver Story` desde `cockpit-blockers-tray` o `cockpit-active-focus-banner`
- **THEN** el Cockpit navega a `/projects/:projectKey/changes/:ref` o `/projects/:projectKey/stories/:storyKey` sin montar drawers ni ejecutar mutaciones HTTP de revisión
