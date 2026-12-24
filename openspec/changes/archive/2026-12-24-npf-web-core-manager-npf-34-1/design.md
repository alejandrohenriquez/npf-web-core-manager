# Design — `npf-web-core-manager-npf-34-1` (`NPF-34.1`)

> **Historia padre**: `NPF-34` (`NPF-E2`)
> **Repositorio destino**: `npf-web-core-manager`
> **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`)
> **Pantallas Stitch vinculadas**:
> - `node_4626840747927329040` (*Cockpit / Dashboard Operativo (Alta Síntesis) - OD*, `1280x1431`, `DESKTOP`)
> - `node_2259157216580984441` (*Cockpit Operativo (Motorola Moto G67) - OD*, `412x3275`, `MOBILE`)
> **Principios constitucionales**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A2]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q2]`, `[Q3]`, `[Q4]`

## 1. Contexto y Contratos Vivos Verificados (`npf-svc-core-manager`)

Se inspeccionó directamente el backend vivo antes de diseñar la solución (sin cambios en backend requeridos):

| Endpoint | Archivo fuente | Rol mínimo | Campos relevantes verificados |
| :--- | :--- | :---: | :--- |
| `GET /api/v1/projects/{project_ref}/dashboard?recent_limit=30` | `app/api.py:1735`, `app/schemas.py:1060-1240`, `app/services.py:2865-3890` | `VIEWER` | `progress_summary.{stories_pending, phase_distribution[]}`, `execution_queue[].{pipeline_stage, execution_state}` (incluye `'PENDING'`), `engine_health.{status, threshold_seconds, active_agents_count, active_change, active_changes[]}` con `artifact_status` y `agent_name`, `repository_coverage[]`, `throughput.{window_24h, window_7d, tasks_completed_prev_7d, changes_completed_prev_7d, stories_completed_prev_7d, trend_pct, trend_direction, trend_7d_pct, trend_7d_direction, avg_change_cycle_minutes}` |
| `GET /api/v1/projects/{project_ref}/notifications?limit=1` | `app/notifications_api.py:44`, `app/notifications.py:880-926` | `VIEWER` | `counts.unread` (conteo global del proyecto para el usuario autenticado, independiente de `limit`) |
| `GET /api/v1/projects?limit=200` | `app/api.py` (existente, usado en `QuestionsInboxView`) | autenticado | `PaginatedResponse<Project>` (`items`, `total`, `limit`, `offset`) para el selector rápido `app-project-switcher` |

### Semántica exacta verificada (`[D1]`)
- **`OPENSPEC_SIX_PHASES`** (`app/domain.py:554`): `('PENDING', 'PLANNING', 'READY', 'APPLYING', 'VERIFYING', 'ARCHIVED')`. El backend ya pliega `BLOCKED` en su fase base y `DONE` en `ARCHIVED`.
- **`derive_active_agent_name`** (`app/domain.py:591`): devuelve `npf-implementer-agent`, `npf-verifier-archiver-agent`, `npf-planner-agent`, `npf-resolver-agent`, `npf-reviewer-agent` o `null`.
- **`normalize_artifact_status`** (`app/domain.py:563`): 4 claves canónicas (`proposal`, `specs`, `design`, `tasks`) con valores `'done' | 'skipped' | 'pending'`.
- **`execution_state`** (`app/services.py:2934-2968`): `IN_PROGRESS | READY | BLOCKED_QUESTION | NEEDS_APPROVAL | VERIFYING | PLANNING | PENDING | BLOCKED_DEPENDENCY`. `progress_summary.stories_pending` cuenta exactamente los ítems de `execution_queue` con `execution_state == 'PENDING'` (no confundir con `pending_total`, que suma `BACKLOG + TODO` legacy).
- **`repository_coverage[]`** (`app/services.py:3737-3752`): lista ordenada por `name` con `repository_id`, `repository_name`, `repo_type`, `has_openspec`, `specs_count`, `coverage_pct` (`float | null`), `active_changes_count`, `archived_changes_count`, `openspec_version`, `last_scanned_at`.
- **`counts.unread`** (`app/notifications.py:905-918`): cuando la llamada usa sesión Bearer de usuario (`principal.kind === 'user'`), calcula `total_all - read_total` por `user_id`.

## 2. Architecture & Component Changes

```mermaid
flowchart TB
    HDR["Header.tsx\n(fix activeProjectKey !== 'new'\n+ app-project-switcher\n+ app-project-nav\n+ app-notifications-badge\n+ app-mobile-nav-drawer)"]
    BADGE["useProjectUnreadNotificationsCountQuery\n(['notifications', projectKey, 'unread-badge'])"]
    SW["Lazy Projects Query\n(['projects', 'page', { limit: 200 }])"]
    COCKPIT["ProjectOperationsDashboard.tsx\n(/projects/:projectKey)"]
    FMT["cockpitFormatters.ts\n(pure helpers: 6 fases, pending grouping,\ntrend formatting, SSE label, errors)"]
    API_DASH["GET /api/v1/projects/{ref}/dashboard?recent_limit=30"]
    API_NOTIF["GET /api/v1/projects/{ref}/notifications?limit=1"]
    API_PROJ["GET /api/v1/projects?limit=200"]

    HDR --> BADGE --> API_NOTIF
    HDR --> SW --> API_PROJ
    COCKPIT --> FMT
    COCKPIT --> API_DASH
```

### 2.1. `src/types/index.ts` & `src/services/projectsService.ts`
- Añadir `'PENDING'` a `DashboardExecutionState`.
- Añadir `pipeline_stage?: StoryPipelineStage` a `DashboardExecutionQueueItem`.
- Añadir `artifact_status?: Record<string, string>` y `agent_name?: string | null` a `DashboardActiveChangeHealth`.
- Añadir `active_agents_count?: number` y `active_changes?: DashboardActiveChangeHealth[]` a `DashboardEngineHealth`.
- Crear `DashboardPhaseBreakdown` (`phase`, `stories_count`, `changes_count`, `tasks_total`, `tasks_completed`) y añadir `stories_pending?: number` y `phase_distribution?: DashboardPhaseBreakdown[]` a `DashboardProgressSummary`.
- Crear `DashboardRepositoryCoverageItem` y añadir `repository_coverage?: DashboardRepositoryCoverageItem[]` a `ProjectDashboardResponse`.
- Añadir `tasks_completed_prev_7d?: number`, `changes_completed_prev_7d?: number`, `stories_completed_prev_7d?: number`, `trend_7d_pct?: number` y `trend_7d_direction?: 'UP' | 'DOWN' | 'FLAT'` a `DashboardThroughput`.
- En `projectsService.getProjectDashboard(projectRef, recentLimit = 10)`: usar `encodeURIComponent(projectRef)` para prevenir rutas malformadas.
- Mantener los campos nuevos opcionales en TS (`?`) para compatibilidad total con fixtures parciales existentes (`NotificationsView.test.tsx`, `ProjectSettingsView.test.tsx`).

### 2.2. `src/hooks/useNotificationsQuery.ts`
- Exportar `useProjectUnreadNotificationsCountQuery(projectKey?: string)`:
  - `queryKey: ['notifications', projectKey ?? '', 'unread-badge']` (comparte prefijo `['notifications', projectKey]`, invalidándose automáticamente ante `markRead`, `markAllRead` y eventos SSE `openspec.sync.completed`, `story.updated`, `change.updated`, `question.created`, `notification.created`, `stream.reset`).
  - `enabled: Boolean(projectKey)` (y en `Header.tsx` solo recibe `activeProjectKey`, que ya excluye `'new'` *case-insensitive*).
  - `queryFn`: invoca `notificationsService.getProjectNotifications(projectKey!, { limit: 1 })` y extrae de forma segura `typeof res?.counts?.unread === 'number' && Number.isFinite(res.counts.unread) ? Math.max(0, Math.floor(res.counts.unread)) : 0`.
  - `refetchInterval`: `useRealtimeRefetchInterval(15000)` (degrada a polling de 15s cuando SSE no está `CONNECTED`; desactivado cuando SSE está vivo).
  - `retry: false` para degradar en silencio ante `403`/`500` sin ruido en red.

### 2.3. `src/components/layout/Header.tsx` & `src/App.tsx`
- **Corrección obligatoria de `activeProjectKey`**:
  ```ts
  const rawProjectKey = projectExactMatch?.params.projectKey || projectSubMatch?.params.projectKey;
  const activeProjectKey =
    rawProjectKey && rawProjectKey.toLowerCase() !== 'new' ? rawProjectKey : undefined;
  ```
  Con esto, `/projects/new` y `/projects/NEW` resuelven `activeProjectKey = undefined` -> `notificationsPath = null`, sin campana, sin enlaces contextuales, sin selector y sin llamadas a `/projects/new/notifications`.
- **Selector rápido de proyecto (`app-project-switcher`)**:
  - Visible en desktop (`hidden md:flex` junto a `app-nav`) cuando `Boolean(activeProjectKey) && !hideNavigation`.
  - `useQuery` con `queryKey: ['projects', 'page', { limit: 200 }]`, `queryFn: () => projectsService.getProjectsPage({ limit: 200 })`, **`enabled: Boolean(activeProjectKey) && !hideNavigation && isSwitcherOpen`**. Así, cero fetches extra ocurren al montar `Header` en `/`, `/profile`, `/login`, `/change-password`, `/projects/new` o vistas de proyecto mientras el menú esté cerrado (preserva al 100% la expectativa `expect(fetchMock).not.toHaveBeenCalled()` de `AuthRouting.test.tsx`).
  - Al abrir, renderiza condicionalmente `app-project-switcher-menu` con botones/enlaces a `/projects/${encodeURIComponent(proj.key)}` (destacando el actual) y enlace `Ver todos los proyectos` hacia `/`. Cierre con clic fuera, tecla `Escape` o cambio de `location.pathname`.
- **Navegación contextual unificada (`app-project-nav`)**:
  - Dentro de `app-nav` (desktop `hidden md:flex`), tras un divisor vertical cuando `activeProjectKey` está definido:
    - `Cockpit` (`/projects/:projectKey`)
    - `Kanban` (`/projects/:projectKey/kanban`)
    - `Changes` (`/projects/:projectKey/changes`)
    - `Repositorios` (`/projects/:projectKey/repositories`)
    - `Constitución` (`/projects/:projectKey/constitution`)
    - `Configuración` (`/projects/:projectKey/settings`)
  - `aria-current="page"` evaluado con precisión (p. ej. `Cockpit` solo exacto en `/projects/:key`; sub-rutas por coincidencia exacta o prefijo `/changes/:ref`, `/repositories/:repoRef`).
  - `app-notifications-link` permanece como enlace de icono campana en el bloque derecho (respetando todos los tests existentes) con `app-notifications-badge` (`unreadCount > 99 ? '99+' : String(unreadCount)`) renderizado **solo** cuando `unreadCount > 0`.
  - Nota de compatibilidad con tests: `AuthRouting.test.tsx` y `AppAuthIntegration.test.tsx` solo validan `app-nav`, `app-admin-users-link`, `app-profile-link`, `app-user-session`, `app-backend-status`, `app-logout-button`. En `AppAuthIntegration.test.tsx`, el mock responde a `/projects/NPF` con un objeto `Project` (sin `counts.unread`), por lo que el guard numérico de `useProjectUnreadNotificationsCountQuery` garantiza `0` sin errores.
- **Menú móvil colapsable (`app-mobile-menu-button`, `app-mobile-nav-drawer`)**:
  - Botón hamburguesa `md:hidden` (`aria-label`, `aria-expanded`, `aria-controls="mobile-nav-drawer"`).
  - **Montaje condicional** (`{!hideNavigation && isMobileMenuOpen && (...)}`) para evitar enlaces duplicados en el DOM en estado cerrado (crítico para queries `getByRole('link', ...)` en tests).
  - Contiene: `Dashboard`, `Bandeja de Preguntas`, `Usuarios` (solo `is_system_admin`), resumen de proyecto activo + grid táctil/lista con `Cockpit`, `Kanban`, `Changes`, `Repositorios`, `Constitución`, `Notificaciones` (con badge si `unread > 0`) y `Configuración`, más indicador de host backend, enlace a `/profile` y botón `Cerrar sesión`.
  - Se cierra automáticamente al cambiar `location.pathname` o presionar `Escape`.
- **Responsive padding (`Header.tsx` y `App.tsx`)**: cambiar `px-6` fijo a `px-4 sm:px-6` en `Header.tsx` y en el `<main>` de `App.tsx` (en especial en la ruta Cockpit), y ocultar el pill largo del host backend y texto largo del nombre en `< sm` (`hidden sm:inline-flex` / `hidden sm:inline`) para que `412px` no tenga overflow horizontal.

### 2.4. `src/modules/projects/cockpitFormatters.ts` (nuevo helper puro)
Concentra funciones puras fáciles de testear con Vitest sin acoplarse al DOM:
- `OPENSPEC_SIX_PHASES = ['PENDING', 'PLANNING', 'READY', 'APPLYING', 'VERIFYING', 'ARCHIVED'] as const`
- `getPhaseMeta(phase)`: etiqueta legible, color de segmento, color de texto y descripción corta.
- `buildPhaseDistribution(progressSummary)`: normaliza `progress_summary.phase_distribution` asegurando siempre las 6 fases en orden canónico; si viene vacío o ausente, retorna `null` para activar el fallback legacy de 4 segmentos (`Done / Ejecución / Planning / Bloqueadas`).
- `getExecutionStateMeta(state)`: incluye `PENDING` (`Pendiente`, slate) además de los 7 estados previos.
- `groupPendingQueue(items, mode)`: en modo `STATUS` separa explícitamente en 4 cubetas (`ACTIVE`: `IN_PROGRESS | READY | VERIFYING`, `PLANNING`: `PLANNING`, `PENDING`: `PENDING`, `BLOCKED`: `BLOCKED_DEPENDENCY | BLOCKED_QUESTION | NEEDS_APPROVAL`), corrigiendo el bug actual donde `PENDING` caía en `BLOCKED`.
- `getThroughputSummary(throughput, window, metric)`: devuelve conteos, comparación previa (`prev_7d` en `7D`), `trendPct` y `trendDirection` (`trend_7d_*` en `7D`, `trend_*` en `24H`).
- `formatTrendBadge(pct, direction)`: formato consistente (`+28.6%`, `-12%`, `0%`).
- `formatActiveAgentLabel(agentName)`: etiqueta compacta segura (p. ej. `npf-implementer-agent` -> `implementer` con `title` completo, sin inventar nombres cuando es `null`).
- `mapCockpitError(err)`: mensaje sanitizado en español sin stack traces ni secretos (`[S1]`).
- `formatRealtimeBadge(connectionState)`: reutilizable entre `cockpit-header` y tests (`Live` / `Reconectando` / `Polling`).

### 2.5. `src/modules/projects/ProjectOperationsDashboard.tsx`
- **Header contextual (`cockpit-header`)**: mantiene todos los enlaces actuales (`Tablero Kanban`, `Changes & Repos`, `Repositorios`, `Constitución`, `Notificaciones`, `Configuración`) URL-encoded para compatibilidad con `NotificationsView.test.tsx`, `ProjectSettingsView.test.tsx` y `ConstitutionView.test.tsx`, y reemplaza el texto fijo `"Auto-sync 4s"` por el pill dinámico `cockpit-sse-status` conectado a `useRealtimeEvents()`, más `workspace_path` y `openspec_version` opcionales desde `projectQuery`.
- **Zona 1 — KPIs (`cockpit-kpis`, `grid-cols-2 lg:grid-cols-4 gap-3`)**:
  1. `cockpit-kpi-human-attention`: `humanAttention.total`, desglose `preg. · aprob. · estanc.`, acción `Preguntas` / `Ver bandeja` o badge `Pipeline autónomo`.
  2. `cockpit-kpi-engine-health`: estado `ACTIVO | ESTANCADO | BLOQUEADO | DETENIDO`, contador multi-agente (`${activeAgentsCount} agente(s) activo(s)` cuando `> 0`), change activo + cronómetro vivo en `APPLYING`.
  3. `cockpit-kpi-queue`: `executionQueue.length`, desglose explícito incluyendo `stories_pending` (`${activeQueueCount} en curso · ${planningQueueCount} planning · ${storiesPendingCount} pending · ${depQueueCount} dep.`).
  4. `cockpit-kpi-velocity`: KPI principal `Cerradas 7D` (`throughput.stories_completed_7d` + badge `trend_7d_pct` / `trend_7d_direction`), sub-línea `24H: ${tasks_completed_24h} tareas (${tasks_per_hour_24h} t/h)`.
- **Zona 2 — Métricas (`cockpit-metrics-row`, `grid-cols-1 lg:grid-cols-12 gap-4`)**:
  - `cockpit-progress-panel` (`lg:col-span-6`): toggle táctil **`Historias` | `Tareas`**, barra segmentada de **6 fases OpenSpec** (`PENDING`, `PLANNING`, `READY`, `APPLYING`, `VERIFYING`, `ARCHIVED`) con leyenda `grid-cols-2 sm:grid-cols-3`, nota `unestimated_stories_count` cuando `> 0`, y sub-sección **`cockpit-repo-coverage`** (`repository_coverage[]` con link `Ver mapa` a `/projects/:key/repositories` y tarjetas `grid-cols-1 sm:grid-cols-2 xl:grid-cols-3` enlazando a `/projects/:key/repositories/:repoRef`).
  - `cockpit-throughput-panel` (`lg:col-span-6`): selectores táctiles (`Tareas | Changes | Stories` y `24H | 7D`), gráfico de barras SVG responsivo, etiquetas de bucket legibles, resumen inferior adaptativo (`24H`: tareas/h y changes/24h; `7D`: completados vs `prev_7d` + `trend_7d_pct`), y `avg_change_cycle_minutes`.
- **Zona 3 — Foco Activo #1 & Bandeja de Bloqueos (`cockpit-focus-section`)**:
  - Layout `grid-cols-1 lg:grid-cols-12 gap-4` (alineado a Stitch `node_4626840747927329040` y apilado en móvil `node_2259157216580984441`):
    - `cockpit-active-focus-banner` (`lg:col-span-7`) o `cockpit-stalled-banner`: muestra `agent_name`, `elapsed_seconds` vivo, **stepper Pipeline OpenSpec** (`proposal`, `specs`, `design`, `tasks` en `grid-cols-2 sm:flex`, derivado de `activeHealth.artifact_status` — omitiendo el stepper si `artifact_status` no está presente), doble barra de progreso (Change / Story), botones `Ver Change` y `Ver Story`, y lista compacta **`cockpit-active-agents-list`** cuando `engineHealth.active_changes.length > 1`.
    - `cockpit-blockers-tray` (`lg:col-span-5`): colapsable con chevron, tabs táctiles `Humano (N)`, `Pipeline (N)`, `Dependencias (N)` (`text-[11px] sm:text-xs whitespace-nowrap`) y filas accionables (`Responder` -> `/questions?project=:key`, `Revisar` -> `change-inspect-sheet`).
- **Zona 4 — Columnas Inferiores (`cockpit-columns`, `grid-cols-1 lg:grid-cols-12 gap-4`)**:
  - `cockpit-pending-queue-panel` (`lg:col-span-7`): toggle `Por Estado | Por Módulo`, agrupamiento corregido con cubeta `Cola inicial (PENDING)` y badge `Pendiente` para `execution_state === 'PENDING'`.
  - `cockpit-recent-closures-panel` (`lg:col-span-5`): tabs `Stories (N) | Changes (N)` y agrupamiento por lotes (`>= 3` cierres en 120s).
- **Estados `loading` / `error`**:
  - `loading`: esqueletos estructurados (`cockpit-loading-state`, `aria-busy="true"`) preservando el shell.
  - `error`: banner `cockpit-error-state` (`role="alert"`) con mensaje sanitizado (`mapCockpitError`), botón `Reintentar` (`refetch()`) y enlace `Volver al inicio`.

## 3. Declaración Formal de Divergencias Stitch (`[A4](d)`)

> No se ejecutarán ni programarán `stitch:edit_screens` ni `stitch:update_screen` en `projects/17060361252442863318` (`DESIGN_V2` rechaza `edit_screens`, CLI sin autenticación y uploads HTML base64 grandes arriesgan truncamiento). Todas las divergencias guiadas por contrato y contenedores `data-container` adicionales se declaran explícitamente aquí y se sincronizarán en `npf-doc-technical-design/docs/05-frontend-web.md` (§5.1 filas 6 y 19, §5.2).

### 3.1. Divergencias frente a `node_4626840747927329040` (Desktop `1280x1431`) y `node_2259157216580984441` (Mobile `412x3275`)

1. **Shell y `Header.tsx` vivo sin datos fijos de mockup**: se conservan `APP_VERSION`, `getBackendDisplayHost()`, perfil real (`user.full_name || user.username`), botón `Cerrar sesión`, enlaces `Dashboard`, `Bandeja de Preguntas` y `Usuarios` (solo `is_system_admin`), sin IP fija (`192.168.31.30:8010`), versión estática (`CORE MANAGER v1.4.0`), switcher `OD`/`P12NT`, badge `3` ni avatar `AT`.
2. **Franja contextual `cockpit-header` dual**: en React se preserva la franja de acciones `cockpit-header` con estado SSE vivo (`cockpit-sse-status`: `Live`/`Reconectando`/`Polling`) y enlaces URL-encoded (`Tablero Kanban`, `Changes & Repos`, `Repositorios`, `Constitución`, `Notificaciones`, `Configuración`) para compatibilidad con vistas hermanas y tests, en complemento a la navegación unificada del `Header.tsx`.
3. **KPIs adaptados al contrato real de `npf-svc-core-manager`**: el mockup muestra 4 métricas simplificadas (`En Ejecución`, `Revisión`, `Pendientes`, `Cerradas 7D`). React preserva los 4 `data-container` canónicos ya inventariados en §5.2 (`cockpit-kpi-human-attention`, `cockpit-kpi-engine-health`, `cockpit-kpi-queue`, `cockpit-kpi-velocity`) integrando atención humana (`preg. · aprob. · estanc.`), salud multi-agente (`active_agents_count`, `ESTANCADO`, cronómetro vivo), cola con `stories_pending` y cierre `7D` (`trend_7d_pct`) + pulso `24H`.
4. **Cobertura por repositorio dinámica**: en lugar de 3 repositorios hardcodeados (`od-svc-core`, `od-web-console`, `od-cli-openspec`), `cockpit-repo-coverage` renderiza el arreglo real `repository_coverage[]` (incluyendo estado vacío y `coverage_pct === null`) y enlaces reales a `/projects/:key/repositories` y `/projects/:key/repositories/:repoRef`.
5. **Foco Activo `#1` multi-agente**: además del stepper OpenSpec (`proposal`, `specs`, `design`, `tasks`) tomado de `artifact_status`, se añade `agent_name`, doble barra de progreso (Change/Story), estado `cockpit-stalled-banner` cuando no hay tarea elegible y lista `cockpit-active-agents-list` cuando `active_changes.length > 1`.
6. **Tabs y estados reales en Bandeja de Bloqueos**: los tabs usan conteos vivos (`Humano`, `Pipeline`, `Dependencias`) con acciones reales (`Responder` hacia `/questions?project=:key`, `Revisar` abriendo `change-inspect-sheet`) y RBAC *fail-closed* `ARCHITECT+` / solo lectura en `ARCHIVED` (`[S2]`).
7. **Agrupación real de Pendientes Agrupados y Cierres por lotes**: el modo `Por Estado` añade 4 cubetas alineadas a los 8 valores de `DashboardExecutionState` (`En curso / Listas`, `En planificación`, `Cola inicial (PENDING)`, `Espera dependencia / Revisión`) en lugar de las 3 cubetas estáticas de ejemplo del mockup (`READY`, `PLANNING`, `PENDING`), añade modo `Por Módulo` (épica) y agrupa lotes de `>= 3` cierres en 120s.
8. **Tokens visuales y librería de iconos**: React usa `lucide-react` y tokens Tailwind `slate-*`/`indigo-*`/`emerald-*`/`amber-*`/`red-*`/`purple-*` en lugar de `Material Symbols Outlined` y tokens MD3 del HTML estático, manteniendo la misma jerarquía visual, contraste y comportamiento responsive `412px` / `1280px`.
9. **Menú móvil colapsable y selector rápido sin enlaces duplicados**: `app-mobile-nav-drawer` y `app-project-switcher-menu` se montan condicionalmente al abrirse (en vez de `hidden` en DOM), mejorando accesibilidad y evitando enlaces duplicados.
10. **Exclusión obligatoria de `/projects/new` y badge `counts.unread`**: el mockup no representa la ruta Wizard ni la ocultación condicional de la campana; `Header.tsx` excluye `'new'` (*case-insensitive*) y renderiza `app-notifications-badge` únicamente cuando `counts.unread > 0`.

### 3.2. Inventario Completo de `data-container` (`kebab-case`)

- **Ya existentes y preservados**: `app-header`, `app-brand`, `app-nav`, `app-admin-users-link`, `app-backend-status`, `app-notifications-link`, `app-user-session`, `app-profile-link`, `app-logout-button`, `cockpit-view`, `cockpit-header`, `cockpit-kpis`, `cockpit-kpi-human-attention`, `cockpit-kpi-engine-health`, `cockpit-kpi-queue`, `cockpit-kpi-velocity`, `cockpit-metrics-row`, `cockpit-progress-panel`, `cockpit-throughput-panel`, `cockpit-focus-section`, `cockpit-active-focus-banner`, `cockpit-stalled-banner`, `cockpit-blockers-tray`, `cockpit-columns`, `cockpit-pending-queue-panel`, `cockpit-recent-closures-panel`.
- **Nuevos contenedores añadidos en `NPF-34.1`**:
  - `Header.tsx`: `app-project-switcher`, `app-project-switcher-menu`, `app-project-nav`, `app-notifications-badge`, `app-mobile-menu-button`, `app-mobile-nav-drawer`.
  - `ProjectOperationsDashboard.tsx`: `cockpit-sse-status`, `cockpit-loading-state`, `cockpit-error-state`, `cockpit-repo-coverage`, `cockpit-active-agents-list`.

## 4. Riesgos y Mitigaciones

| Riesgo | Mitigación |
| :--- | :--- |
| Romper tests existentes de `Header.tsx` (`AuthRouting.test.tsx`, `AppAuthIntegration.test.tsx`) por fetches inesperados o enlaces duplicados | Cargar `projects` en `app-project-switcher` solo al abrir (`enabled: isSwitcherOpen`); activar `unread-badge` solo cuando `activeProjectKey` es válido (`!== 'new'`); montar `app-mobile-nav-drawer` y `app-project-switcher-menu` condicionalmente. |
| Overflow horizontal en móvil `412px` (`node_2259157216580984441`) | `grid-cols-2 lg:grid-cols-4` en KPIs, `grid-cols-1` en paneles, `px-4 sm:px-6` en shell y `Header`, ocultar host/nombre largo en `< sm`, `whitespace-nowrap` y texto compacto en tabs táctiles (`text-[11px] sm:text-xs`), y `truncate`/`min-w-0` en filas. |
| Inconsistencia en respuestas legacy de dashboard sin `phase_distribution` o `stories_pending` | Campos opcionales en TS y fallback seguro en `cockpitFormatters.ts`. |
| Fuga de errores/secretos en banner de error o badge de notificaciones (`[S1]`) | `mapCockpitError` sanitiza mensajes HTTP/red; el badge de notificaciones falla en silencio ante `403`/`500` y jamás muestra tokens ni payloads. |
