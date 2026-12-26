# multi-project-dashboard-ui Specification

## Purpose

TBD - created by archiving change npf-web-core-manager-npf-26-1. Update Purpose after archive.

## Requirements

### Requirement: KPIs globales respaldados por GET /api/v1/projects/summary
La vista raíz `/` (`data-container="dashboard-view"`) SHALL consumir `GET /api/v1/projects/summary` para renderizar los KPIs globales dentro de `data-container="dashboard-kpis"` sin derivar totales locales incompletos ni invocar `GET /api/v1/questions` desde el dashboard.

#### Scenario: Renderizado exitoso de los 4 KPIs globales
- **GIVEN** un usuario autenticado accede a `/`
- **AND** `GET /api/v1/projects/summary` responde con `total_projects_count: 3`, `active_projects_count: 2`, `connected_repositories_count: 7`, `synced_repositories_count: 6`, `open_questions_count: 4`, `blocking_questions_count: 2`, `stories_completed_count: 10`, `stories_total_count: 16`, `outdated_projects_count: 1`, `target_openspec_version: "2.4.1"`, `last_sync_at`, `watcher_status: "ONLINE"`, `watcher_last_heartbeat_at` y `watcher_version: "0.1.0"`
- **WHEN** la vista termina de cargar
- **THEN** `dashboard-kpi-questions` muestra `4` preguntas pendientes, indica `2` bloqueantes y ofrece el enlace directo `Responder` hacia `/questions`
- **AND** `dashboard-kpi-projects` muestra `2` proyectos activos (de `3`), `7` repositorios y el avance global `10 / 16` historias (`6` pendientes/en curso)
- **AND** `dashboard-kpi-openspec` muestra `6 / 7` repositorios sincronizados, la versión objetivo `v2.4.1` y el indicador `1 desact.`
- **AND** `dashboard-kpi-sync` muestra el semáforo en estado `ONLINE` (*En línea*), la versión de `npf-watcher` (`0.1.0`) y la versión OpenSpec CLI/objetivo (`v2.4.1`)

#### Scenario: Semáforo de npf-watcher en estados ONLINE, STALE y OFFLINE
- **GIVEN** `GET /api/v1/projects/summary` devuelve `watcher_status` con valor `ONLINE`, `STALE` u `OFFLINE`
- **WHEN** se renderiza `dashboard-kpi-sync`
- **THEN** `ONLINE` se presenta con indicador verde (*En línea*), `STALE` con indicador ámbar (*Sin pulso reciente*) y `OFFLINE` con indicador rojo (*Desconectado*)
- **AND** si `watcher_version` o `target_openspec_version` es `null`, se muestra un marcador neutro (`—` o *Sin reporte*) sin lanzar errores de renderizado

#### Scenario: Cero preguntas pendientes oculta el CTA de respuesta
- **GIVEN** `GET /api/v1/projects/summary` devuelve `open_questions_count: 0`
- **WHEN** se renderiza el dashboard
- **THEN** `dashboard-kpi-questions` muestra `0` con indicador visual completado y no muestra el botón `Responder`
- **AND** `dashboard-header` no renderiza el botón `Ver N Preguntas`

### Requirement: Tarjeta ProjectDashboardCard enriquecida y modos de proyecto
Cada elemento de `dashboard-projects-grid` SHALL renderizarse con `ProjectDashboardCard` (`data-container="project-card"`) utilizando exclusivamente campos reales de `ProjectResponse` (`[D1]`, `[A3]`, `[A4]`, `[S1]`), incluyendo enlaces Stitch seguros derivados únicamente de `project.stitch_repositories`.

#### Scenario: Proyecto activo con historias y tareas estimadas
- **GIVEN** un proyecto `ACTIVE` con `repositories_count: 4`, `synced_repositories_count: 4`, `stories_completed_count: 12`, `stories_total_count: 16`, `progress_pct: 75`, `openspec_version: "2.4.1"`, `is_openspec_outdated: false`, `ungrouped_changes_count: 2` y `open_questions_count: 1`
- **WHEN** se renderiza su tarjeta `project-card`
- **THEN** muestra clave, badge `ACTIVE`, `workspace_path`, `4 repositorios`, badge de `1` pregunta enlazado a `/questions?project=<KEY>`, enlace de configuración hacia `/projects/<KEY>/settings`, `12 / 16 (75%)` con barra de progreso al `75%` y desglose real (`12 completadas · 4 en curso/pendientes`)
- **AND** muestra el indicador OpenSpec `v2.4.1 · al día` y las acciones de navegación `Cockpit` (`/projects/<KEY>`), `Kanban` (`/projects/<KEY>/kanban`) y `Changes` (`/projects/<KEY>/changes`)

#### Scenario: Proyecto con versión OpenSpec desactualizada o ausente
- **GIVEN** un proyecto tiene `openspec_version: "2.3.0"` e `is_openspec_outdated: true`
- **WHEN** se renderiza `project-card`
- **THEN** muestra `v2.3.0 · desactualizado` en estilo de advertencia ámbar
- **AND** si otro proyecto tiene `openspec_version: null`, muestra `Sin versión detectada` sin marcarlo como desactualizado

#### Scenario: Estado inicial "Organizar Historias" cuando stories_total_count es 0
- **GIVEN** un proyecto tiene `stories_total_count: 0` y `ungrouped_changes_count: 14`
- **WHEN** se renderiza `project-card`
- **THEN** muestra el texto *"Sin historias definidas"* junto a *"14 changes en historial"*
- **AND** renderiza la acción `Organizar Historias` enlazada a `/projects/<KEY>/changes`

#### Scenario: Proyecto con historias existentes pero sin tareas estimadas
- **GIVEN** un proyecto tiene `stories_total_count: 3`, `stories_completed_count: 0` y `progress_pct: null`
- **WHEN** se renderiza `project-card`
- **THEN** muestra `0 / 3` y el estado *"Sin tareas estimadas"* con la barra en `0%`
- **AND** no muestra la pantalla inicial *"Organizar Historias"*

#### Scenario: Proyecto ARCHIVED en modo solo lectura
- **GIVEN** un proyecto tiene `status: "ARCHIVED"` y `workspace_path: null`
- **WHEN** se renderiza `project-card`
- **THEN** muestra el badge `ARCHIVED` acompañado de la etiqueta `Solo lectura` con estilo visual atenuado distinto de `ACTIVE`
- **AND** muestra *"Workspace desvinculado"* en lugar de una ruta vacía
- **AND** conserva disponibles los enlaces de lectura hacia `Cockpit`, `Kanban`, `Changes` y `Configuración`

#### Scenario: Ausencia de enlaces externos no respaldados por ProjectResponse
- **GIVEN** `ProjectResponse` no incluye `github_org` ni entradas válidas en `stitch_repositories`
- **WHEN** se renderiza la grilla de proyectos
- **THEN** `project-card` no renderiza enlaces externos simulados a GitHub o Stitch ni dispara peticiones adicionales a `/projects/:projectKey/settings`

#### Scenario: Enlaces Stitch reales desde stitch_repositories y ausencia de enlaces mock
- **GIVEN** `ProjectResponse` incluye `stitch_repositories` con `p12nt-web-admin` y `p12nt-web-portal` y URLs canónicas HTTPS
- **WHEN** se renderiza `project-card`
- **THEN** muestra chips de enlace seguro (`target="_blank" rel="noopener noreferrer"`) únicamente para cada entrada válida de `stitch_repositories` (identificando el repositorio en `title`/`aria-label`)
- **AND** cuando una entrada contiene una URL insegura (ej. `javascript:...`), no renderiza ningún enlace `<a href>` hacia dicha URL

### Requirement: Búsqueda, filtros y paginación sobre GET /api/v1/projects
La sección `dashboard-projects-section` SHALL filtrar y paginar la lista de proyectos enviando los parámetros soportados por `GET /api/v1/projects` (`q`, `openspec_outdated`, `status`, `limit`, `offset`) y leyendo el envelope canónico `PaginatedResponse[ProjectResponse]`.

#### Scenario: Filtrado por OpenSpec desactualizado y por proyectos archivados
- **GIVEN** el usuario pulsa la pill `OpenSpec desactualizado`
- **WHEN** se actualiza la consulta
- **THEN** se invoca `GET /api/v1/projects` con `openspec_outdated=true` y `offset=0`
- **AND** al pulsar `Archivados`, se invoca `GET /api/v1/projects` con `status=ARCHIVED` y `offset=0`

#### Scenario: Búsqueda por clave, nombre o ruta de workspace
- **GIVEN** el usuario escribe `npf` en el buscador de proyectos
- **WHEN** transcurre el debounce de búsqueda
- **THEN** se invoca `GET /api/v1/projects` con `q=npf` y `offset=0`
- **AND** el placeholder del buscador indica búsqueda por clave, nombre o ruta (sin prometer búsqueda por Stitch)

#### Scenario: Paginación cuando total supera el tamaño de página
- **GIVEN** `GET /api/v1/projects` devuelve `total: 65`, `limit: 50`, `offset: 0`
- **WHEN** se renderiza `dashboard-projects-section`
- **THEN** muestra controles de paginación que permiten solicitar `offset=50` y volver a `offset=0`

### Requirement: Control de acceso RBAC para creación de proyectos
En concordancia con `POST /api/v1/projects/bootstrap` (`[S2]`), la creación de proyectos desde el dashboard SHALL restringirse a usuarios con `is_system_admin === true`. Los botones `"Nuevo Proyecto"` y `"Registrar Nuevo Proyecto"` en `/` SHALL navegar a la ruta dedicada protegida `/projects/new` (`RequireAuth` + guarda `is_system_admin === true`), que renderiza el Wizard guiado de 4 pasos (`wizard-view`, `node_10119040237177992449`) en reemplazo de `new-project-dialog`.

#### Scenario: Usuario administrador ve y usa las acciones de creación
- **GIVEN** el usuario autenticado tiene `is_system_admin: true`
- **WHEN** accede a `/` y activa `"Nuevo Proyecto"` en `dashboard-header` o la tarjeta punteada `"Registrar Nuevo Proyecto"` al final de `dashboard-projects-grid`
- **THEN** navega a la ruta protegida `/projects/new`, donde se renderiza el Wizard guiado de 4 pasos (`wizard-view`) que ejecuta `POST /api/v1/projects/bootstrap` e invalida las queries `['projects']` y `['projects_summary']` al completarse con `201 Created`

#### Scenario: Usuario no administrador no ve acciones de creación
- **GIVEN** el usuario autenticado tiene `is_system_admin: false`
- **WHEN** accede a `/`
- **THEN** no se renderiza el botón `"Nuevo Proyecto"` ni la tarjeta `"Registrar Nuevo Proyecto"`

#### Scenario: Error de validación o conflicto en new-project-dialog
- **GIVEN** un administrador envía el formulario del Wizard en `/projects/new` (`wizard-view`, que reemplaza a `new-project-dialog`)
- **WHEN** `POST /api/v1/projects/bootstrap` responde `409 PROJECT_ALREADY_EXISTS`, `422 VALIDATION_ERROR`, `403 FORBIDDEN` o `503 SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED`
- **THEN** el asistente permanece en `/projects/new` conservando los valores ingresados y muestra `wizard-error-banner` sanitizado sin exponer trazas ni secretos (`[S1]`)

### Requirement: Estados loading, empty y error con Reintentar
La vista raíz `/` SHALL implementar de forma uniforme los estados `loading`, `empty` y `error` (`05-frontend-web.md` §3.9).

#### Scenario: Carga inicial con esqueletos preservando el shell
- **GIVEN** las consultas `/projects/summary` y `/projects` están en curso
- **WHEN** el usuario navega a `/`
- **THEN** se muestran indicadores de carga tipo esqueleto en `dashboard-kpis` y `dashboard-projects-grid` manteniendo visible `dashboard-header` y el encabezado global

#### Scenario: Estado vacío sin proyectos vs sin resultados de filtro
- **GIVEN** `GET /api/v1/projects` devuelve `items: []` y `total: 0`
- **WHEN** no hay filtros activos
- **THEN** se muestra un mensaje claro indicando que aún no hay proyectos registrados (con CTA de creación solo si `is_system_admin`)
- **AND** cuando existen filtros activos (`q`, `openspec_outdated` o `status`), se muestra *"Ningún proyecto coincide con los filtros actuales"* junto a un botón `Limpiar filtros`

#### Scenario: Error independiente con botón Reintentar
- **GIVEN** `GET /api/v1/projects/summary` falla con error HTTP o de red mientras `GET /api/v1/projects` responde `200 OK`
- **WHEN** se renderiza `/`
- **THEN** `dashboard-kpis` muestra un banner de error con mensaje sanitizado y botón `Reintentar` que re-ejecuta `summary.refetch()`
- **AND** `dashboard-projects-grid` continúa mostrando las tarjetas de proyecto obtenidas
- **AND** si `GET /api/v1/projects` falla, `dashboard-projects-section` muestra un banner de error con botón `Reintentar` que re-ejecuta `projects.refetch()`

### Requirement: Fidelidad de contenedores data-container y trazabilidad Stitch
La vista `/` SHALL exponer los atributos `data-container` canónicos en `kebab-case` vinculados a la pantalla Google Stitch `node_3142751962608551881` (*Dashboard de Proyectos - OpenData*, `projects/17060361252442863318`) (`[A4]`).

#### Scenario: Presencia de todos los data-container canónicos
- **GIVEN** la vista `/` se encuentra renderizada con al menos un proyecto
- **WHEN** se inspecciona el DOM
- **THEN** existen los contenedores `dashboard-view`, `dashboard-header`, `dashboard-kpis`, `dashboard-kpi-questions`, `dashboard-kpi-projects`, `dashboard-kpi-openspec`, `dashboard-kpi-sync`, `dashboard-projects-section`, `dashboard-projects-grid` y `project-card`

### Requirement: Distinct OpenSpec Version Status Badges on Dashboard KPIs and Project Cards
`ProjectDashboardView` (`dashboard-kpi-openspec`) and `ProjectDashboardCard` (`project-card`) SHALL display `openspec_version_status` (`UP_TO_DATE`, `OUTDATED`, `PARTIAL`, `UNKNOWN`) inside `data-container="openspec-version-status-badge"` with distinct visual treatments and backend breakdown counts, never collapsing `PARTIAL` or `UNKNOWN` into `"Al día"` (`[D1]`, `[A4]`).

#### Scenario: Summary KPI renders PARTIAL and UNKNOWN counts instead of false "Al día"
- **GIVEN** `GET /api/v1/projects/summary` returns `outdated_projects_count: 0`, `partial_projects_count: 1`, `unknown_projects_count: 2`, `up_to_date_projects_count: 1`, `openspec_version_status: "PARTIAL"`, and `target_openspec_version: "2.4.2"`
- **WHEN** `/` renders `dashboard-kpi-openspec`
- **THEN** `openspec-version-status-badge` displays `"Parcial"` (distinct from emerald `"Al día"` and amber `"Desactualizado"`)
- **AND** renders non-zero chips for `"1 parcial"` and `"2 sin verif."` without displaying `"Al día"`

#### Scenario: Project card differentiates UP_TO_DATE, OUTDATED, PARTIAL, and UNKNOWN
- **GIVEN** four projects return `openspec_version_status` values `"UP_TO_DATE"`, `"OUTDATED"`, `"PARTIAL"` (with `openspec_unknown_repositories_count: 1`), and `"UNKNOWN"` (with `openspec_version: null`)
- **WHEN** `dashboard-projects-grid` renders the four `project-card` items
- **THEN** `UP_TO_DATE` shows emerald `"Al día"`, `OUTDATED` shows amber `"Desactualizado"`, `PARTIAL` shows sky `"Parcial"` (noting unknown repos count), and `UNKNOWN` shows neutral slate `"Sin verificar"`
- **AND** hovering/inspecting `title` exposes the repository breakdown (`al día`, `desact.`, `sin verif.`) and target version when available

#### Scenario: Safe legacy fallback when openspec_version_status is omitted
- **GIVEN** a transitional project payload omits `openspec_version_status`
- **WHEN** `ProjectDashboardCard` resolves status
- **THEN** `is_openspec_outdated: true` resolves to `OUTDATED`, a present `openspec_version` with `is_openspec_outdated: false` resolves to `UP_TO_DATE`, and a missing `openspec_version` resolves to `UNKNOWN`
- **AND** `GET /api/v1/projects` continues sending only supported query parameters (`q`, `openspec_outdated`, `status`, `limit`, `offset`)
