## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: Estados UI loading, empty y error sanitizado más RBAC en drawers
**Reason**: El Cockpit deja de alojar drawers laterales (`StoryDetailSheet` y `change-inspect-sheet`); el control RBAC de revisión de artefactos permanece exclusivamente en `StoryDetailView` y `ChangeInspectView` (`NPF-49.1`).
**Migration**: Reemplazado por `Estados UI loading, empty y error sanitizado más navegación hacia vistas dedicadas`.

## ADDED Requirements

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
