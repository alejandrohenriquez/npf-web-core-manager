# Tasks — `npf-web-core-manager-npf-34-1` (`NPF-34.1`)

## 1. Contratos TypeScript, Servicios y Helpers Puros

- [x] 1.1 Ampliar tipos del Cockpit en `src/types/index.ts`
  > Añadir `'PENDING'` a `DashboardExecutionState`, `pipeline_stage?: StoryPipelineStage` a `DashboardExecutionQueueItem`, `artifact_status?: Record<string, string>` y `agent_name?: string | null` a `DashboardActiveChangeHealth`, `active_agents_count?: number` y `active_changes?: DashboardActiveChangeHealth[]` a `DashboardEngineHealth`, `DashboardPhaseBreakdown`, `stories_pending?: number` y `phase_distribution?: DashboardPhaseBreakdown[]` a `DashboardProgressSummary`, `DashboardRepositoryCoverageItem`, `repository_coverage?: DashboardRepositoryCoverageItem[]` a `ProjectDashboardResponse`, y `tasks_completed_prev_7d` / `changes_completed_prev_7d` / `stories_completed_prev_7d` / `trend_7d_pct` / `trend_7d_direction` a `DashboardThroughput`.
- [x] 1.2 Codificar `projectRef` con `encodeURIComponent` en `projectsService.getProjectDashboard`
  > Evitar rutas malformadas cuando la clave requiera URL-encoding y cubrirlo en `src/services/__tests__/projectsServiceDashboard.test.ts`.
- [x] 1.3 Añadir `useProjectUnreadNotificationsCountQuery` en `src/hooks/useNotificationsQuery.ts`
  > Consultar `GET /api/v1/projects/{project_ref}/notifications?limit=1` bajo `queryKey: ['notifications', projectKey ?? '', 'unread-badge']`, usando `useRealtimeRefetchInterval(15000)`, `retry: false` y extracción numérica segura (`counts.unread` finito y `>= 0`, degradando a `0` ante error o ausencia).
- [x] 1.4 Crear `src/modules/projects/cockpitFormatters.ts` con helpers puros del Cockpit
  > Incluir `OPENSPEC_SIX_PHASES`, `getPhaseMeta`, `buildPhaseDistribution` (6 fases con fallback legacy), `getExecutionStateMeta` (incluyendo `PENDING`), `groupPendingQueue` (4 cubetas en modo `STATUS` separando `PENDING` de bloqueadas), `getThroughputSummary` (`24H`/`7D` + `prev_7d`), `formatTrendBadge`, `formatActiveAgentLabel`, `formatRealtimeBadge` y `mapCockpitError` sanitizado (`[S1]`).

## 2. Navegación Contextual Unificada y Fix Obligatorio en `Header.tsx`

- [x] 2.1 Excluir explícitamente `'new'` (case-insensitive) en `src/components/layout/Header.tsx`
  > Actualizar `useMatch('/projects/:projectKey')` / `useMatch('/projects/:projectKey/*')` para que `activeProjectKey` sea `undefined` cuando el segmento sea `'new'` (p. ej. `/projects/new` y `/projects/NEW`), impidiendo renderizar `app-notifications-link` hacia `/projects/new/notifications`, enlaces contextuales, selector rápido o consultas de notificaciones.
- [x] 2.2 Implementar badge de no leídas, selector rápido de proyecto y enlaces contextuales en `Header.tsx`
  > Añadir `app-notifications-badge` (`99+` si `> 99`, oculto si `0` o error `[S1]`), `app-project-switcher` con carga perezosa (`GET /api/v1/projects?limit=200` solo con `isSwitcherOpen === true`) y cierre con `Escape`/clic fuera, y `app-project-nav` (`Cockpit`, `Kanban`, `Changes`, `Repositorios`, `Constitución`, `Configuración`) con `aria-current="page"` y URLs URL-encoded.
- [x] 2.3 Implementar menú móvil colapsable y ajustes responsive en `Header.tsx` y `src/App.tsx`
  > Añadir `app-mobile-menu-button` y `app-mobile-nav-drawer` (montaje condicional al abrirse, cierre con `Escape` o cambio de ruta) con enlaces globales, los 7 enlaces contextuales (con badge de no leídas en `Notificaciones`), estado backend, perfil y logout; ajustar padding `px-4 sm:px-6` y visibilidad `< sm` para evitar overflow horizontal en `412px` (`node_2259157216580984441`).

## 3. Actualización del Cockpit Operativo Desktop y Móvil Responsive

- [x] 3.1 Actualizar `cockpit-header`, `cockpit-kpis` y estados `loading`/`error` en `src/modules/projects/ProjectOperationsDashboard.tsx`
  > Conectar `cockpit-sse-status` a `useRealtimeEvents()`, mostrar `workspace_path`/`openspec_version` opcionales, mantener todos los enlaces URL-encoded existentes, adaptar `cockpit-kpis` a `grid-cols-2 lg:grid-cols-4` integrando `active_agents_count`, `stories_pending` y `Cerradas 7D` (`trend_7d_pct`) + `24H`, e implementar `cockpit-loading-state` (`aria-busy="true"`) y `cockpit-error-state` sanitizado (`role="alert"`) con `Reintentar`.
- [x] 3.2 Actualizar `cockpit-progress-panel`, `cockpit-repo-coverage` y `cockpit-throughput-panel`
  > Renderizar barra segmentada y leyenda de las 6 fases OpenSpec (`Historias | Tareas`) con fallback legacy, sub-panel `cockpit-repo-coverage` enlazado a `/projects/:projectKey/repositories` y `/projects/:projectKey/repositories/:repoRef`, y `cockpit-throughput-panel` con tabs táctiles (`Tareas | Changes | Stories`, `24H | 7D`), comparativa `prev_7d` y ciclo medio por change.
- [x] 3.3 Actualizar `cockpit-focus-section`, `cockpit-blockers-tray` y `cockpit-columns`
  > Añadir `agent_name`, stepper `proposal → specs → design → tasks` desde `artifact_status` y `cockpit-active-agents-list` (cuando `active_changes.length > 1`) en `cockpit-active-focus-banner`; adaptar `cockpit-blockers-tray` a layout `lg:grid-cols-12` con tabs táctiles `whitespace-nowrap`; corregir `cockpit-pending-queue-panel` usando `groupPendingQueue` para separar `execution_state='PENDING'` de bloqueadas; preservar `cockpit-recent-closures-panel` (lotes), deep link `?story=:key`, `change-inspect-sheet` y RBAC `ARCHITECT+` / solo lectura `ARCHIVED` (`[S2]`).

## 4. Documentación Técnica Canónica (`[A4](d)`)

- [x] 4.1 Actualizar `npf-doc-technical-design/docs/05-frontend-web.md`
  > Actualizar §3.8 (Cockpit y navegación contextual unificada), §4 (`cockpitFormatters.ts` y tests), §5.1 fila 6 (`node_4626840747927329040` -> `Implementada (NPF-34.1)` con divergencias `[A4](d)` declaradas), agregar fila 19 para `node_2259157216580984441` (*Cockpit Operativo (Motorola Moto G67) - OD*, `412x3275`, `MOBILE`, total `19 pantallas`), y actualizar §5.2 con los nuevos `data-container` (`app-project-switcher`, `app-project-switcher-menu`, `app-project-nav`, `app-notifications-badge`, `app-mobile-menu-button`, `app-mobile-nav-drawer`, `cockpit-sse-status`, `cockpit-loading-state`, `cockpit-error-state`, `cockpit-repo-coverage`, `cockpit-active-agents-list`). Sin ediciones remotas HTML en Stitch `DESIGN_V2`.

## 5. Pruebas Automatizadas y Verificación Final (`[Q3]`, `[Q4]`)

- [x] 5.1 Crear `src/components/layout/__tests__/Header.test.tsx`
  > Cubrir exclusión explícita de `/projects/new` y `/projects/NEW` (sin `app-notifications-link`, sin enlaces contextuales ni fetches a `/projects/new/notifications`), badge `counts.unread` (`0`, `5`, `142 -> 99+`, degradación silenciosa ante error e invalidación por prefijo), selector rápido perezoso (`Escape`/clic fuera/cambio de proyecto), ausencia de fetches en `/` y `/profile`, enlaces contextuales activos con URL-encoding y menú móvil colapsable (montaje condicional sin enlaces duplicados en reposo).
- [x] 5.2 Crear `src/modules/projects/__tests__/ProjectOperationsDashboard.test.tsx`
  > Cubrir todos los `data-container` canónicos, `stories_pending`, clasificación de `execution_state='PENDING'` fuera de bloqueadas, barra en 6 fases (`Historias | Tareas` y fallback legacy), `repository_coverage` con enlaces y `coverage_pct === null`, salud multi-agente (`active_agents_count`, `active_changes`, `agent_name`, stepper `artifact_status`), pulso `24H`/`7D` con `trend_7d_pct` y `prev_7d`, clases responsive móviles (`grid-cols-2 lg:grid-cols-4`, apilado `grid-cols-1`, tabs `whitespace-nowrap`), estados `loading`/`error` con `Reintentar`, deep link `?story=:key`, `change-inspect-sheet`, RBAC `ARCHITECT+` / `ARCHIVED`, y helpers de `cockpitFormatters.ts`.
- [x] 5.3 Ejecutar suite Vitest, build TypeScript/Vite y `openspec validate`
  > Ejecutar `npx vitest run` (incluyendo verificación sin regresiones en `AuthRouting`, `AppAuthIntegration`, `NotificationsView`, `ProjectSettingsView`, `ConstitutionView` y `projectsServiceDashboard`), `npm run build` (`tsc && vite build`) y `openspec validate "npf-web-core-manager-npf-34-1" --strict` en `npf-web-core-manager`.
