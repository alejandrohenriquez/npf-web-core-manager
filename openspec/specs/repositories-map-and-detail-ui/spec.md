# repositories-map-and-detail-ui Specification

## Purpose

TBD - created by archiving change npf-web-core-manager-npf-28-1. Update Purpose after archive.

## Requirements

### Requirement: Vista Mapa de Repositorios con KPIs y filtros reales
La aplicación SHALL exponer la ruta protegida `/projects/:projectKey/repositories` (`data-container="repositories-view"`) alineada con Stitch `node_13893959505202819783`, consumiendo `GET /api/v1/projects/{projectRef}/repositories/summary` y `GET /api/v1/projects/{projectRef}/repositories` sin inventar estados ni métricas ausentes del contrato (`[D1]`, `[A3]`, `[A4]`).

#### Scenario: Renderizado de KPIs reales y listado de repositorios
- **GIVEN** un usuario autenticado con rol `VIEWER` o superior en el proyecto `NPF`
- **WHEN** navega a `/projects/NPF/repositories`
- **THEN** la vista solicita `GET /api/v1/projects/NPF/repositories/summary` y `GET /api/v1/projects/NPF/repositories`
- **AND** muestra en `repositories-kpis` el total/activos/sincronizados (`active_repositories_count`, `total_repositories_count`, `synced_repositories_count`), Changes aplicados (`applied_changes_total`, `applied_changes_in_main`, `applied_changes_in_pr`, `applied_changes_today`), `latest_artifact` (o *"Sin artefactos"* si es `null`) y conteos reales de `github_status_counts` (`CONNECTED`, `SYNCING`, `ERROR`, `NOT_CONNECTED`)
- **AND** renderiza cada repositorio en `repo-matrix` con enlace hacia `/projects/NPF/repositories/:repoRef` (por nombre y acción de detalle), `applied_changes`, `recent_applied_changes`, `latest_artifact`, `github_status`, `last_commit_sha` corto y `last_commit_at` relativo

#### Scenario: Filtrado server-side por búsqueda q y github_status
- **GIVEN** el Mapa de Repositorios está cargado para el proyecto `NPF`
- **WHEN** el usuario escribe `"core"` en el buscador de `repositories-filter-toolbar` y selecciona `CONNECTED` en el filtro de estado GitHub
- **THEN** tras un debounce de `250 ms`, la vista consulta `GET /api/v1/projects/NPF/repositories?q=core&github_status=CONNECTED`
- **AND** el selector únicamente ofrece valores aceptados por el backend (`ALL`, `CONNECTED`, `SYNCING`, `ERROR`, `NOT_CONNECTED`), evitando los valores de mockup (`SYNCED`, `PR_OPEN`, `CI_FAILED`) que provocarían `422`

#### Scenario: Cambio entre vista Matriz y vista Grafo
- **GIVEN** el usuario está en `/projects/NPF/repositories`
- **WHEN** activa la opción `Grafo` en `repositories-view-toggle`
- **THEN** se oculta `repo-matrix` y se renderiza `ProjectRepositoryGraph` con `data-container="repo-graph"`
- **WHEN** vuelve a seleccionar `Matriz`
- **THEN** se restaura `repo-matrix` conservando los filtros activos

### Requirement: Sincronización GitHub en proyecto y repositorio con RBAC fail-closed y bloqueo de solo lectura
Los botones `Sincronizar GitHub` en `/projects/:projectKey/repositories` y `/projects/:projectKey/repositories/:repoRef` SHALL invocar `POST /api/v1/projects/{projectRef}/github/sync` y `POST /api/v1/projects/{projectRef}/repositories/{repoRef}/github/sync`, aplicando autorización *fail-closed* para `DEVELOPER+` / `is_system_admin` y deshabilitando la escritura cuando el proyecto esté en estado `ARCHIVED` (`[S1]`, `[S2]`).

#### Scenario: Sincronización de proyecto exitosa, parcial y fallida
- **GIVEN** un usuario con rol `DEVELOPER` (o `ARCHITECT`, `OWNER`, `is_system_admin`) en un proyecto `ACTIVE`
- **WHEN** pulsa `Sincronizar GitHub` en `repositories-filter-toolbar`
- **THEN** se ejecuta `POST /api/v1/projects/NPF/github/sync` con `{ include_packages: true }`
- **AND** al recibir HTTP `200`, la vista inspecciona `status`: muestra confirmación en `repositories-sync-feedback` si es `synced`, advertencia con conteos `synced_count`/`failed_count` si es `partial`, o error resumido si es `failed`
- **AND** invalida las cachés de `repositories`, `repositories_summary`, `repository_detail`, `repository_graph`, `project` y `notifications`

#### Scenario: Bloqueo fail-closed para VIEWER, perfil no disponible o proyecto ARCHIVED
- **GIVEN** el usuario tiene rol `VIEWER`, o `GET /api/v1/users/me` está cargando/en error, o el proyecto tiene `status === 'ARCHIVED'`
- **WHEN** visualiza `/projects/NPF/repositories` o `/projects/NPF/repositories/npf-svc-core-manager`
- **THEN** el botón `Sincronizar GitHub` permanece deshabilitado y no dispara peticiones `POST`
- **AND** se muestra el banner informativo de solo lectura (`repositories-readonly-banner` o `repository-detail-readonly-banner`) explicando el motivo

#### Scenario: Manejo sanitizado de errores de sincronización GitHub
- **GIVEN** un usuario `DEVELOPER+` dispara la sincronización de proyecto o de repositorio
- **WHEN** el backend responde `422 GITHUB_NOT_CONFIGURED`, `409 PROJECT_ARCHIVED_READ_ONLY`, `403 FORBIDDEN`, `502` o `503`
- **THEN** el banner de feedback presenta un mensaje claro en español sin exponer tokens, cabeceras ni trazas (`[S1]`)
- **AND** ante `GITHUB_NOT_CONFIGURED`, incluye un enlace directo a `/projects/:projectKey/settings`

### Requirement: Vista Detalle de Repositorio con metadatos Git, Changes, PR, CI y Artefactos
La aplicación SHALL exponer la ruta protegida `/projects/:projectKey/repositories/:repoRef` (`data-container="repository-detail"`) alineada con Stitch `node_10604907603849960075`, consumiendo `GET /api/v1/projects/{projectRef}/repositories/{repoRef}` para mostrar metadatos Git, lista de Changes, Pull Request activo, checks de GitHub Actions y artefactos publicados (`[D1]`, `[A4]`, `[S1]`).

#### Scenario: Visualización completa de detalle de repositorio con PR, checks y artefactos
- **GIVEN** un usuario autenticado con rol `VIEWER+` en `NPF`
- **WHEN** abre `/projects/NPF/repositories/npf-svc-core-manager`
- **THEN** la cabecera `repository-detail-header` muestra nombre, `default_branch` / `active_branch`, `description` y enlace seguro a `github_url` (solo `http:`/`https:`, `rel="noopener noreferrer"`)
- **AND** `repository-detail-kpis` muestra `latest_artifact`, `applied_changes` (`total`, `in_main`, `in_pr`), resumen de `active_pr` / checks o `github_status`, y `last_commit_sha` corto con fecha relativa
- **AND** `repository-detail-changes` lista los `changes` del repositorio con filtro `Todos` / `Aplicados`, badges de fase, enlace a `/projects/NPF/changes` y versión de artefacto cuando `change_id` coincide
- **AND** `repository-detail-github-card` muestra `active_pr` (número, título, estado, `is_draft`, `is_ready_to_merge`, `mergeable_state`, ramas, autor y URL externa segura) y cada elemento de `ci_checks` con nombre, estado/conclusión, duración formateada (`duration_seconds`) y URL externa segura
- **AND** `repository-detail-artifacts-card` lista `published_artifacts` diferenciando `CONTAINER` (GHCR), `NPM`, `HELM` y `RELEASE`, destacando `latest_artifact`, mostrando `commit_sha` corto, fecha relativa, URL externa segura y chip del Change vinculado cuando exista

#### Scenario: Sincronización individual desde el detalle del repositorio
- **GIVEN** un usuario `DEVELOPER+` en un proyecto `ACTIVE` dentro de `/projects/NPF/repositories/npf-svc-core-manager`
- **WHEN** pulsa `Sincronizar GitHub` en `repository-detail-header`
- **THEN** se ejecuta `POST /api/v1/projects/NPF/repositories/npf-svc-core-manager/github/sync` con `{ include_packages: true }`
- **AND** muestra el resultado en `repository-detail-sync-feedback` y refresca las cachés `repository_detail`, `repositories`, `repositories_summary`, `repository_graph`, `project` y `notifications`

### Requirement: Estados Datos, Vacío, Error de red con Reintentar y seguridad de URLs
Ambas vistas SHALL implementar estados reales `loading`, `empty` y `error` con botón `Reintentar` (sin conmutadores de simulación ni IPs fijas) y sanitizar toda URL externa proveniente del backend (`[A4]`, `[S1]`).

#### Scenario: Estado vacío global y filtrado en Mapa de Repositorios
- **GIVEN** `GET /api/v1/projects/NPF/repositories` devuelve `[]`
- **WHEN** no hay filtros activos
- **THEN** `repositories-empty-state` informa que el proyecto no tiene repositorios registrados
- **WHEN** hay filtros activos (`q` o `github_status !== 'ALL'`)
- **THEN** `repositories-empty-state` ofrece la acción `Limpiar filtros` que restablece `q=""` y `github_status="ALL"`

#### Scenario: Estado vacío y error de red con Reintentar en Detalle de Repositorio
- **GIVEN** `GET /api/v1/projects/NPF/repositories/npf-svc-core-manager` devuelve `changes: []`, `active_pr: null`, `ci_checks: []` y `published_artifacts: []`
- **THEN** cada bloque renderiza su estado vacío explícito sin datos de ejemplo
- **GIVEN** la consulta falla por error de red o HTTP `5xx` / `404`
- **THEN** `repository-detail-error` muestra el error sanitizado (sin IP fija), un enlace `Revisar conexión` hacia `/projects/NPF/settings` y el botón `Reintentar` que relanza la consulta

#### Scenario: Rechazo de URLs externas inseguras en GitHub, PRs, Checks y Artefactos
- **GIVEN** `github_url`, `active_pr.url`, `ci_checks[].url` o `published_artifacts[].url` contiene un esquema distinto de `http:`/`https:` (ej. `javascript:alert(1)`)
- **WHEN** se renderiza la vista
- **THEN** no se genera ningún enlace `<a href>` con dicha URL; se muestra el contenido como texto plano o se omite el botón externo

### Requirement: Normalización y derivación segura de stitch_project_id en cliente
El módulo `projectValidation.ts` SHALL proveer `normalizeStitchProjectId` y `buildStitchProjectUrl` con paridad exacta respecto a `npf-svc-core-manager/app/domain.py`, aceptando ID directo, `projects/<id>` o URL canónica `https://stitch.withgoogle.com/projects/<id>`, y rechazando entradas no válidas antes de emitir peticiones HTTP (`[A3]`, `[S1]`).

#### Scenario: Normalización de ID directo, recurso y URL canónica HTTPS
- **GIVEN** un usuario ingresa `"17060361252442863318"`, `"projects/17060361252442863318/"` o `"  https://stitch.withgoogle.com/projects/17060361252442863318/  "`
- **WHEN** se ejecuta `normalizeStitchProjectId`
- **THEN** devuelve `{ value: "17060361252442863318", url: "https://stitch.withgoogle.com/projects/17060361252442863318", error: null }`
- **AND** cadenas vacías o `null` devuelven `{ value: null, url: null, error: null }`

#### Scenario: Rechazo de esquemas inseguros, puertos, credenciales, query, fragmento y longitud excesiva
- **GIVEN** un usuario ingresa `http://stitch.withgoogle.com/projects/123`, `https://evil.example/projects/123`, `https://stitch.withgoogle.com:443/projects/123`, `https://user:pass@stitch.withgoogle.com/projects/123`, `https://stitch.withgoogle.com/projects/123?node-id=1`, `https://stitch.withgoogle.com/projects/123#top`, un valor con espacios, un ID de `121` caracteres o una entrada de `501` caracteres
- **WHEN** se ejecuta `normalizeStitchProjectId`
- **THEN** devuelve `value: null`, `url: null` y un mensaje `error` localizado en español sin aceptar la entrada

### Requirement: Enlaces Stitch seguros en Mapa de Repositorios y Detalle
`RepositoriesMapView` (`repo-matrix`, Stitch `node_13893959505202819783`) y `RepositoryDetailView` (`repository-detail-header`, Stitch `node_10604907603849960075`) SHALL mostrar el enlace externo seguro `"Abrir en Stitch"` (`target="_blank" rel="noopener noreferrer"`) únicamente cuando `stitch_project_id` esté presente y `stitch_project_url` pase sanitización `http:`/`https:` sin credenciales (`[A4]`, `[S1]`).

#### Scenario: Columna Proyecto Stitch en repo-matrix y enlace en cabecera de detalle
- **GIVEN** `npf-web-admin` tiene `stitch_project_id: "3433082274676256234"` y `stitch_project_url: "https://stitch.withgoogle.com/projects/3433082274676256234"`, mientras `npf-svc-core-manager` tiene ambos en `null`
- **WHEN** el usuario visualiza `/projects/NPF/repositories` y luego `/projects/NPF/repositories/npf-web-admin`
- **THEN** la columna `Proyecto Stitch` de `repo-matrix` muestra el ID y un enlace `"Abrir en Stitch"` seguro para `npf-web-admin` y `—` para `npf-svc-core-manager`
- **AND** `repository-detail-header` renderiza el enlace `"Abrir en Stitch"` con `rel="noopener noreferrer"`

#### Scenario: Omisión de enlace externo ante stitch_project_url insegura
- **GIVEN** un repositorio devuelve `stitch_project_url: "javascript:alert(1)"`
- **WHEN** se renderiza `repo-matrix` o `repository-detail-header`
- **THEN** no se genera ningún elemento `<a href>` hacia dicha URL y se muestra un aviso de URL insegura omitida

### Requirement: Tarjeta repository-detail-stitch-card para ver, copiar, editar y limpiar stitch_project_id
`RepositoryDetailView` SHALL incluir `data-container="repository-detail-stitch-card"` (alineado a `node_8547544683912100036` y `node_10604907603849960075`) para ver/copiar el ID y editar o limpiar `stitch_project_id` vía `PATCH /api/v1/projects/{projectRef}/repositories/{repoRef}`, exigiendo `OWNER` / `is_system_admin` *fail-closed* y bloqueando proyectos `ARCHIVED` (`[A4]`, `[S2]`).

#### Scenario: Edición y limpieza de stitch_project_id por OWNER o is_system_admin
- **GIVEN** un `OWNER` (o `is_system_admin`) abre `/projects/NPF/repositories/npf-web-admin` en un proyecto `ACTIVE`
- **WHEN** copia el ID, lo actualiza ingresando `projects/8842109351742091102` y pulsa `Guardar`, y luego pulsa `Limpiar`
- **THEN** `Guardar` envía `PATCH /api/v1/projects/NPF/repositories/npf-web-admin` con `{ stitch_project_id: "8842109351742091102" }`
- **AND** `Limpiar` envía `PATCH` con `{ stitch_project_id: null }`
- **AND** invalida las cachés `repositories`, `repository_detail`, `project` y `projects`

#### Scenario: Bloqueo fail-closed para roles inferiores a OWNER, perfil en error o proyecto ARCHIVED
- **GIVEN** el usuario es `ARCHITECT`, `DEVELOPER` o `VIEWER`, o `GET /api/v1/users/me` falla/carga, o el proyecto está en estado `ARCHIVED`
- **WHEN** visualiza `repository-detail-stitch-card`
- **THEN** el input y los botones `Guardar` y `Limpiar` permanecen deshabilitados sin emitir `PATCH`
- **AND** la tarjeta conserva el modo lectura (copia/enlace seguro si existe) e informa la restricción `OWNER` / `is_system_admin` / `ARCHIVED`

#### Scenario: Manejo sanitizado de errores 403, 409 y 422 al guardar stitch_project_id
- **GIVEN** `PATCH /api/v1/projects/NPF/repositories/npf-web-admin` responde `403 FORBIDDEN`, `409 PROJECT_ARCHIVED_READ_ONLY` o `422 VALIDATION_ERROR`
- **WHEN** se procesa la respuesta
- **THEN** `repository-detail-stitch-card` muestra un mensaje sanitizado en español sin trazas ni secretos y conserva el borrador ingresado

### Requirement: Per-Repository OpenSpec Version and Status Indicators
`RepositoriesMapView` (`repo-matrix`, Stitch `node_13893959505202819783`) and `RepositoryDetailView` (`repository-detail-header`, Stitch `node_10604907603849960075`) SHALL display `openspec_version` and `openspec_version_status` (`UP_TO_DATE`, `OUTDATED`, `UNKNOWN`) inside `data-container="openspec-version-status-badge"` without extra HTTP calls (`[D1]`, `[A3]`, `[A4]`).

#### Scenario: Repositories map shows dedicated OpenSpec column with distinct statuses
- **GIVEN** `GET /api/v1/projects/NPF/repositories` returns repos with `UP_TO_DATE` (`"2.4.2"`), `OUTDATED` (`"2.3.0"`), and `UNKNOWN` (`null`)
- **WHEN** `/projects/NPF/repositories` renders `repo-matrix`
- **THEN** the `OpenSpec` column displays `v2.4.2` with emerald `"Al día"`, `v2.3.0` with amber `"Desactualizado"`, and `—` with neutral slate `"Sin verificar"` inside `openspec-version-status-badge`
- **AND** no additional requests to `/projects/summary` are triggered

#### Scenario: Repository detail header displays OpenSpec version status badge
- **GIVEN** `GET /api/v1/projects/NPF/repositories/npf-web-core-manager` returns `openspec_version: "2.4.2"` and `openspec_version_status: "UP_TO_DATE"` (or `UNKNOWN` when omitted)
- **WHEN** `/projects/NPF/repositories/npf-web-core-manager` renders `repository-detail-header`
- **THEN** it renders `openspec-version-status-badge` with the formatted version and exact status label (`"Al día"`, `"Desactualizado"`, or `"Sin verificar"`)

#### Scenario: Missing openspec_version_status defaults fail-safe to UNKNOWN
- **GIVEN** a legacy repository payload includes `openspec_version: "2.4.2"` but omits `openspec_version_status`
- **WHEN** `RepositoriesMapView` or `RepositoryDetailView` renders
- **THEN** `resolveRepositoryOpenSpecStatus` returns `"UNKNOWN"` (`"Sin verificar"`) without assuming `"UP_TO_DATE"`
