# Proposal

> **Historia padre**: `NPF-34` (`NPF-E2` — Enriquecimiento de Contratos Core, Cockpit, Kanban y Constitución)
> **Change**: `NPF-34.1` (`npf-web-core-manager`)
> **Dependencias de Historia cerradas**: `NPF-5` (`DONE`), `NPF-18` (`DONE`), `NPF-27` (`DONE`), `NPF-28` (`DONE`), `NPF-29` (`DONE`), `NPF-30` (`DONE`), `NPF-32` (`DONE`)
> **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`)
> **Pantallas Stitch de referencia (inspeccionadas en solo lectura)**:
> - `node_4626840747927329040` (*Cockpit / Dashboard Operativo (Alta Síntesis) - OD*, `1280x1431`, `DESKTOP`)
> - `node_2259157216580984441` (*Cockpit Operativo (Motorola Moto G67) - OD*, `412x3275`, `MOBILE`)
> **Referencias de diseño y contratos vivos**:
> - `npf-doc-technical-design/docs/05-frontend-web.md` (§3.8, §3.9, §4, §5.1 filas 6 y nueva fila 19, §5.2)
> - `npf-svc-core-manager/app/api.py` (`GET /api/v1/projects/{project_ref}/dashboard`, línea 1735)
> - `npf-svc-core-manager/app/schemas.py` (`ProjectDashboardResponse`, `DashboardEngineHealth`, `DashboardActiveChangeHealth`, `DashboardProgressSummary`, `DashboardPhaseBreakdown`, `DashboardRepositoryCoverageItem`, `DashboardThroughput`, `DashboardExecutionQueueItem`, líneas 1060–1240)
> - `npf-svc-core-manager/app/domain.py` (`OPENSPEC_SIX_PHASES`, `derive_active_agent_name`, `resolve_base_openspec_phase`, `resolve_base_story_openspec_phase`, líneas 554–656)
> - `npf-svc-core-manager/app/services.py` (`_build_dashboard_execution_queue`, `_build_dashboard_throughput`, `get_project_dashboard`, líneas 2865–3890)
> - `npf-svc-core-manager/app/notifications_api.py` (`GET /api/v1/projects/{project_ref}/notifications`, línea 44) y `app/notifications.py` (`list_project_notifications`, línea 880)
> **Principios constitucionales aplicables**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A2]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q2]`, `[Q3]`, `[Q4]`

## Why

El backend `npf-svc-core-manager` ya entrega el contrato enriquecido de Cockpit desde `NPF-5.1` (`stories_pending`, `execution_state='PENDING'`, `pipeline_stage`, `progress_summary.phase_distribution` en 6 fases OpenSpec, `engine_health.active_agents_count` / `active_changes[]` con `agent_name` y `artifact_status`, `repository_coverage[]`, y métricas/tendencia `7D` previas en `throughput`), pero `npf-web-core-manager` presenta actualmente cuatro brechas concretas:

1. **Contrato parcial y bug de clasificación en `ProjectOperationsDashboard.tsx`**: los tipos en `src/types/index.ts` omiten los campos ampliados de `NPF-5.1`, y la función `groupedPending` (modo `STATUS`) cae en el `else` de bloqueadas para cualquier historia con `execution_state === 'PENDING'`. Además, el Cockpit no renderiza la barra de progreso en 6 fases OpenSpec, la cobertura por repositorio, la salud multi-agente (`active_agents_count`, `active_changes`, `agent_name`, `artifact_status` en Foco Activo `#1`) ni la comparativa de velocidad `7D` (`trend_7d_pct` / `trend_7d_direction`).
2. **Falta de paridad responsive móvil (`node_2259157216580984441`)**: en viewports móviles (`412px`, Moto G67), el `Header.tsx` actual no ofrece menú móvil colapsable ni selector rápido de proyecto, y `ProjectOperationsDashboard.tsx` no prioriza el apilamiento y tabs táctiles compactos definidos en Stitch.
3. **Navegación contextual fragmentada y sin badge de no leídas**: los enlaces a `Cockpit`, `Kanban`, `Changes`, `Repositorios`, `Constitución`, `Notificaciones` y `Configuración` solo viven en barras internas por vista; `Header.tsx` carece de selector rápido de proyecto y de indicador numérico de notificaciones no leídas (`GET /api/v1/projects/{project_ref}/notifications?limit=1` -> `counts.unread`).
4. **Bug obligatorio en `src/components/layout/Header.tsx`**: `useMatch('/projects/:projectKey')` interpreta `/projects/new` como `activeProjectKey = 'new'`, por lo que en el Wizard de creación de proyectos se muestra y enlaza la campana `app-notifications-link` hacia `/projects/new/notifications`.

## What Changes

- **Contratos TypeScript y servicio dashboard (`src/types/index.ts`, `src/services/projectsService.ts`)**:
  - Sincronizar 1:1 los tipos `DashboardExecutionState` (añadiendo `'PENDING'`), `DashboardExecutionQueueItem` (`pipeline_stage`), `DashboardActiveChangeHealth` (`artifact_status`, `agent_name`), `DashboardEngineHealth` (`active_agents_count`, `active_changes`), `DashboardPhaseBreakdown`, `DashboardProgressSummary` (`stories_pending`, `phase_distribution`), `DashboardRepositoryCoverageItem`, `DashboardThroughput` (`tasks_completed_prev_7d`, `changes_completed_prev_7d`, `stories_completed_prev_7d`, `trend_7d_pct`, `trend_7d_direction`) y `ProjectDashboardResponse` (`repository_coverage`).
  - Aplicar `encodeURIComponent(projectRef)` en `projectsService.getProjectDashboard`.
- **Actualización integral del Cockpit Operativo (`src/modules/projects/ProjectOperationsDashboard.tsx` + helpers puros `cockpitFormatters.ts`)**:
  - Actualizar `cockpit-header` (con estado SSE vivo vía `useRealtimeEvents()`, `workspace_path` y `openspec_version` opcionales desde `projectQuery`, enlaces URL-encoded preservando `Tablero Kanban`, `Changes & Repos`, `Repositorios`, `Constitución`, `Notificaciones` y `Configuración`).
  - Actualizar `cockpit-kpis` (`grid-cols-2 lg:grid-cols-4` en móvil y desktop, fiel a `node_2259157216580984441` / `node_4626840747927329040`) reflejando `human_attention`, `engine_health` multi-agente (`active_agents_count`), `Pendientes (Cola)` con `stories_pending` y `Cerradas 7D` / `Velocidad 24H` (`trend_7d_pct` / `trend_pct`).
  - Actualizar `cockpit-progress-panel` con barra segmentada de **6 fases OpenSpec** (`PENDING`, `PLANNING`, `READY`, `APPLYING`, `VERIFYING`, `ARCHIVED`) con toggle táctil **`Historias` | `Tareas`**, leyenda `2x3`/`3x2`, y sub-panel `cockpit-repo-coverage` (`repository_coverage[]` con barra porcentual, versión/specs, enlace `Ver mapa` a `/projects/:projectKey/repositories` y enlace por repo a `/projects/:projectKey/repositories/:repoRef`).
  - Actualizar `cockpit-throughput-panel` con selectores táctiles (`Tareas | Changes | Stories` y `24H | 7D`), valores reales de `window_24h` / `window_7d`, comparativa `prev_7d`, tendencia (`trend_pct` / `trend_7d_pct`) y ciclo medio por change.
  - Actualizar `cockpit-focus-section`: en `cockpit-active-focus-banner` mostrar `agent_name`, stepper de pipeline OpenSpec (`proposal`, `specs`, `design`, `tasks`) desde `artifact_status`, y selector/lista compacta `cockpit-active-agents-list` cuando `engine_health.active_changes.length > 1`; en `cockpit-blockers-tray` mantener tabs táctiles (`Humano (N)`, `Pipeline (N)`, `Dependencias (N)`) con `whitespace-nowrap`.
  - Corregir `cockpit-pending-queue-panel` para soportar `execution_state === 'PENDING'` en `EXECUTION_STATE_META` y agruparlo en su propia cubeta (`Cola inicial (PENDING)`) en modo `STATUS`, evitando que caiga en el grupo de bloqueadas. Mantener `cockpit-recent-closures-panel` con tabs `Stories` / `Changes` y agrupamiento por lotes.
  - Incorporar estados explícitos `loading` (esqueletos manteniendo el shell), `error` sanitizado con botón `Reintentar` (`[S1]`) y vacíos informativos por panel; preservar deep link `?story=:key`, drawer `change-inspect-sheet` y RBAC `ARCHITECT+` / solo lectura en `ARCHIVED` (`[S2]`).
- **Navegación contextual unificada y corrección obligatoria en `Header.tsx` (`src/components/layout/Header.tsx`, `src/hooks/useNotificationsQuery.ts`, `src/App.tsx`)**:
  - **Corrección obligatoria**: excluir explícitamente `'new'` (case-insensitive: `rawProjectKey.toLowerCase() !== 'new'`) tras `useMatch('/projects/:projectKey')` y `useMatch('/projects/:projectKey/*')` para que `/projects/new` (y `/projects/NEW`) jamás active `activeProjectKey`, no renderice `app-notifications-link` hacia `/projects/new/notifications`, no muestre enlaces ni selector contextual de proyecto y no dispare consultas de notificaciones.
  - Añadir **badge de notificaciones no leídas** (`app-notifications-badge`) sobre `app-notifications-link` consumiendo `GET /api/v1/projects/{project_ref}/notifications?limit=1` (`counts.unread`) con clave `['notifications', activeProjectKey, 'unread-badge']` (comparte prefijo para invalidación SSE/mutaciones, falla en silencio si la red/RBAC devuelve error `[S1]`).
  - Añadir **selector rápido de proyecto** (`app-project-switcher`) con carga perezosa de `GET /api/v1/projects?limit=200` al abrir el menú (cero peticiones adicionales en `/`, `/profile`, `/login`, `/change-password` o `/projects/new`) y enlaces contextuales activos (`Cockpit`, `Kanban`, `Changes`, `Repositorios`, `Constitución`, `Configuración`) con `aria-current="page"`.
  - Implementar **menú móvil colapsable** (`app-mobile-menu-button`, `app-mobile-nav-drawer`, `< md`) con montaje condicional para evitar enlaces duplicados cuando está cerrado; incluye navegación global, contexto de proyecto, los 7 enlaces contextuales (con badge de no leídas en `Notificaciones`), estado de backend, perfil y cierre de sesión. Ajustar padding horizontal responsive (`px-4 sm:px-6`) en `Header.tsx` y `App.tsx` para evitar desbordamiento horizontal en `412px`.
- **Trazabilidad Stitch sin edición remota (`[A4](d)`)**:
  - No se ejecutarán ni programarán llamadas `stitch:edit_screens` ni `stitch:update_screen` (`DESIGN_V2` rechaza `edit_screens`, CLI sin autenticación y riesgo de truncamiento con uploads HTML base64).
  - `design.md` declara explícitamente todas las divergencias guiadas por contrato y todos los `data-container` adicionales en `kebab-case` respecto a `node_4626840747927329040` y `node_2259157216580984441`.
  - `tasks.md` incluye la actualización obligatoria de `npf-doc-technical-design/docs/05-frontend-web.md` (§3.8, §4, §5.1 fila 6 + nueva fila 19 para `node_2259157216580984441`, y §5.2) para garantizar cero divergencias no declaradas al momento de archivar.
- **Pruebas automatizadas (`[Q3]`, `[Q4]`)**:
  - Nuevas suites Vitest + React Testing Library para `Header.tsx` (incluyendo test explícito de `/projects/new` y `/projects/NEW`, badge `counts.unread`, selector rápido perezoso y menú móvil colapsable), `cockpitFormatters.ts` y `ProjectOperationsDashboard.tsx` (desktop y layout responsive móvil: `stories_pending`, `execution_state='PENDING'`, `engine_health` multi-agente, barra 6 fases, `repository_coverage`, pulso `24H`/`7D` con `trend_7d_pct`, tabs táctiles, estados `loading`/`error` con `Reintentar`, deep link `?story=` y `ARCHIVED`/`ARCHITECT+`).
  - Actualizar `projectsServiceDashboard.test.ts` si corresponde (verificación de `encodeURIComponent` en `getProjectDashboard`).

### Alcance Diferido / No-Objetivos

- **Cambios en `npf-svc-core-manager`, migraciones SQL o `npf-watcher`**: todos los campos consumidos (`stories_pending`, `phase_distribution`, `execution_state='PENDING'`, `active_agents_count`, `active_changes`, `artifact_status`, `agent_name`, `repository_coverage`, `trend_7d_*`, `counts.unread`) ya están implementados y operativos en `npf-svc-core-manager`.
- **Ediciones remotas HTML en Google Stitch (`edit_screens` / `update_screen`)**: omitidas por las restricciones operativas de `DESIGN_V2`, cubiertas formalmente vía `[A4](d)` en `design.md` y `npf-doc-technical-design/docs/05-frontend-web.md`.
- **Rediseño visual global de otras vistas (`Kanban`, `Changes`, `Settings`, `Dashboard`)**: este Change actualiza el shell compartido `Header.tsx` (beneficiando navegación contextual, badge y fix de `/projects/new`) y la vista `ProjectOperationsDashboard.tsx`, sin alterar la lógica ni pruebas funcionales de esas otras pantallas.
- **Soporte de `Notification` badge global multi-proyecto en `/`**: el badge de `app-notifications-link` opera en contexto de proyecto (`/projects/:projectKey/*`), alineado al endpoint existente `GET /api/v1/projects/{project_ref}/notifications`.

## Capabilities

### New Capabilities
- `project-cockpit-ui`: Cockpit Operativo (`/projects/:projectKey`) responsive desktop y móvil (`node_4626840747927329040` y `node_2259157216580984441`), consumiendo `stories_pending`, `execution_state='PENDING'`, salud multi-agente (`engine_health`), progreso en 6 fases OpenSpec, cobertura por repositorio, pulso de velocidad `24H`/`7D`, bandeja de bloqueos, cola agrupada y cierres recientes.
- `project-contextual-navigation-ui`: Barra de navegación contextual unificada en `Header.tsx` con selector rápido de proyecto, menú móvil colapsable, badge de notificaciones no leídas (`counts.unread`) y exclusión explícita de `/projects/new` del matcher `/projects/:projectKey`.

### Modified Capabilities
- *(Ninguna modificación incompatible sobre specs existentes; `notifications-center-ui` continúa cumpliendo su contrato de navegación desde `cockpit-header` y `app-notifications-link` hacia `/projects/:projectKey/notifications`.)*

## Impact

- **`npf-web-core-manager`**:
  - Nuevos: `src/modules/projects/cockpitFormatters.ts`, `src/components/layout/__tests__/Header.test.tsx`, `src/modules/projects/__tests__/ProjectOperationsDashboard.test.tsx`.
  - Modificados: `src/types/index.ts`, `src/services/projectsService.ts`, `src/hooks/useNotificationsQuery.ts`, `src/components/layout/Header.tsx`, `src/App.tsx`, `src/modules/projects/ProjectOperationsDashboard.tsx` y `src/services/__tests__/projectsServiceDashboard.test.ts`.
  - Validación de compatibilidad sin regresión sobre `src/modules/auth/__tests__/AuthRouting.test.tsx`, `src/__tests__/AppAuthIntegration.test.tsx`, `src/modules/notifications/__tests__/NotificationsView.test.tsx`, `src/modules/settings/__tests__/ProjectSettingsView.test.tsx` y `src/modules/constitution/__tests__/ConstitutionView.test.tsx`.
- **`npf-doc-technical-design`**: actualización de `docs/05-frontend-web.md` (§3.8, §4, §5.1 fila 6 y nueva fila 19, §5.2).
- **`npf-svc-core-manager`**: sin cambios.
- **Google Stitch (`projects/17060361252442863318`)**: inspección en solo lectura completada para `node_4626840747927329040` y `node_2259157216580984441`; sin escrituras remotas.
