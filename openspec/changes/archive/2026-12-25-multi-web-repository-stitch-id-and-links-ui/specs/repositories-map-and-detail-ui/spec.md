## ADDED Requirements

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
