# project-wizard-ui Specification

## Purpose

TBD - created by archiving change npf-web-core-manager-npf-33-2. Update Purpose after archive.

## Requirements

### Requirement: Acceso RBAC al Wizard guiado de Nuevo Proyecto alineado a Stitch
La aplicación SHALL reemplazar el diálogo básico de alta (`new-project-dialog`) por un Wizard guiado de 4 pasos (`data-container="wizard-view"`) fiel a Stitch `node_10119040237177992449` (`projects/17060361252442863318`), montado en la ruta dedicada protegida `/projects/new` (bajo `RequireAuth` y guarda `is_system_admin === true`, `[A4]`, `[S2]`). Los botones `"Nuevo Proyecto"` y `"Registrar Nuevo Proyecto"` en `/` SHALL navegar a `/projects/new`.

#### Scenario: Usuario administrador inicia el Wizard desde el Dashboard
- **GIVEN** un usuario autenticado con `is_system_admin: true` se encuentra en `/`
- **WHEN** activa el botón `"Nuevo Proyecto"` en `dashboard-header` o la tarjeta `"Registrar Nuevo Proyecto"` en `dashboard-projects-grid`
- **THEN** navega a la ruta protegida `/projects/new` y se renderiza el Wizard de 4 pasos (`wizard-view`) con `wizard-header`, `wizard-stepper`, `wizard-step-identity` activo (`Paso 1 de 4`) y `wizard-footer`

#### Scenario: Usuario no administrador tiene acceso denegado al Wizard
- **GIVEN** un usuario autenticado con `is_system_admin: false` navega directamente a `/projects/new`
- **WHEN** se evalúan sus permisos
- **THEN** no se renderiza el formulario editable ni se emite `POST /api/v1/projects/bootstrap`, mostrando un aviso de acceso restringido con retorno a `/`

### Requirement: Paso 1 Identidad y Workspace con validación de stitch_project_url
El paso `wizard-step-identity` SHALL recolectar `name` (requerido, máx. 120), `key` (requerido, regex `^[A-Z][A-Z0-9]{1,9}$`, máx. 10, normalizado a mayúsculas), `workspace_path` (opcional, máx. 500), `stitch_project_url` (opcional, máx. 500), `telegram_chat_id` (opcional, máx. 120) y `description` (opcional), validando `stitch_project_url` con las mismas reglas que `npf-svc-core-manager/app/domain.py::validate_stitch_project_url` (`[S1]`, `[A3]`).

#### Scenario: Validación exitosa de identidad y URL Stitch opcional
- **GIVEN** el administrador ingresa `name: "Plataforma Billing Core"`, `key: "pbc"`, `workspace_path: "/workspace/billing-core"`, `stitch_project_url: "  https://stitch.withgoogle.com/projects/12345  "` y `telegram_chat_id: "@npf_billing_ops"`
- **WHEN** pulsa `Siguiente`
- **THEN** `key` se normaliza a `PBC`, `stitch_project_url` se valida recortando espacios externos y el asistente avanza a `Paso 2 de 4` (`wizard-step-repositories`)

#### Scenario: Rechazo inline de clave inválida o stitch_project_url no permitida
- **GIVEN** el administrador ingresa una clave que no cumple `^[A-Z][A-Z0-9]{1,9}$` o una `stitch_project_url` con esquema distinto de `http`/`https`, espacios internos, más de 500 caracteres o credenciales embebidas (`https://user:pass@stitch.example/p`)
- **WHEN** pulsa `Siguiente`
- **THEN** el Wizard permanece en `wizard-step-identity`, muestra errores inline claros en español y no avanza al Paso 2

### Requirement: Paso 2 Repositorios GitHub sin estados simulados
El paso `wizard-step-repositories` SHALL permitir ingresar `github_org` (opcional, máx. 120) y repositorios (`name`, `repo_type`, `repo_path` opcional y `stitch_project_id` opcional para repositorios `WEB`/UI) con validación local pre-bootstrap y sin duplicados case-insensitive (`[D1]`, `[S1]`). Cada repositorio SHALL mostrarse como `"Pendiente de verificación"`, sin llamadas HTTP ficticias ni badges simulados, guiando a `/projects/:projectKey/settings` tras el alta.

#### Scenario: Alta de repositorios con prevención de duplicados case-insensitive
- **GIVEN** el administrador se encuentra en `wizard-step-repositories`
- **WHEN** agrega `od-org/pbc-api-gateway` (`SERVICE`) y luego intenta agregar `OD-ORG/PBC-API-GATEWAY`
- **THEN** el primer repositorio se añade a la lista con estado `"Pendiente de verificación"` (sin llamadas HTTP ni badges `"Token activo"`/`"Verificado"`), se muestra una guía para configurar el PAT y verificar desde `/projects/:projectKey/settings` tras el alta, y el segundo es rechazado con un mensaje inline de duplicado

#### Scenario: Alta de múltiples repositorios WEB con stitch_project_id normalizado
- **GIVEN** el administrador está en `wizard-step-repositories` y selecciona tipo `WEB`
- **WHEN** agrega `app-web-admin` con `https://stitch.withgoogle.com/projects/3433082274676256234` y luego `app-web-portal` con `projects/8842109351742091102`
- **THEN** el campo opcional `#new-repo-stitch-id` valida/normaliza ambos valores a `3433082274676256234` y `8842109351742091102`, muestra la vista previa del enlace derivado `https://stitch.withgoogle.com/projects/{id}` (`rel="noopener noreferrer"`) en el formulario y en `#repo-list`, y rechaza inline entradas inválidas sin agregar el repositorio

#### Scenario: Avance permitido sin repositorios iniciales
- **GIVEN** el administrador no agrega ningún repositorio en `wizard-step-repositories`
- **WHEN** pulsa `Siguiente`
- **THEN** el Wizard avanza a `wizard-step-openspec` (`Paso 3 de 4`) permitiendo enviar `repositories: []` en el bootstrap

### Requirement: Paso 3 Reglas OpenSpec y catálogo dinámico de plantillas de Constitución
El paso `wizard-step-openspec` SHALL obtener las plantillas desde `GET /api/v1/constitution-templates`, manejar los estados `loading` y `error` con botón `Reintentar`, preseleccionar la plantilla con `is_default === true`, y permitir ajustar `min_openspec_coverage_pct` (`0..100`) y `block_merge_on_open_questions` (`[A1]`, `[A3]`, `[D1]`).

#### Scenario: Carga dinámica del catálogo y aplicación de políticas por defecto
- **GIVEN** `GET /api/v1/constitution-templates` responde con las 3 plantillas (`microservices-event-driven`, `api-first-openspec` con `is_default: true` y `80%`, `monorepo-full-stack` con `75%`)
- **WHEN** el usuario entra a `wizard-step-openspec` y luego selecciona `microservices-event-driven`
- **THEN** inicialmente queda seleccionada `api-first-openspec` con cobertura `80%`
- **AND** al seleccionar `microservices-event-driven`, la cobertura se actualiza a `85%` y el checkbox de bloqueo de merge refleja `default_policies.block_merge_on_open_questions`

#### Scenario: Error al cargar catálogo con Reintentar
- **GIVEN** `GET /api/v1/constitution-templates` falla por error HTTP o de red
- **WHEN** se renderiza `wizard-step-openspec`
- **THEN** se muestra un aviso de error con botón `Reintentar` sin fabricar plantillas simuladas ni bloquear al usuario si desea continuar con `constitution_template: null`

### Requirement: Paso 4 Revisión, bootstrap atómico y estado real de watcher_sync
El paso `wizard-step-review` SHALL resumir los parámetros (incluyendo vista previa de enlaces Stitch por repositorio `WEB` cuando existan) y ejecutar `POST /api/v1/projects/bootstrap` enviando `stitch_project_id` normalizado por repositorio, invalidando `['projects']` y `['projects_summary']` y previniendo doble envío. `wizard-success-banner` SHALL mostrar `response.watcher_sync`, `Abrir Cockpit` y la guía hacia `/projects/:projectKey/settings` (`[D1]`, `[S1]`).

#### Scenario: Creación atómica exitosa con estado watcher_sync SYNCED
- **GIVEN** el administrador revisa el resumen y pulsa `Crear Proyecto`
- **WHEN** `POST /api/v1/projects/bootstrap` responde `201 Created` con `project.key: "PBC"` y `watcher_sync.status: "SYNCED"`
- **THEN** el botón se deshabilita mientras dura la petición, el payload omite `""` en `telegram_chat_id` (envía `null` o lo omite), se invalidan `['projects']` y `['projects_summary']`, y `wizard-success-banner` muestra el estado sincronizado, el enlace `Abrir Cockpit` hacia `/projects/PBC` y la guía/enlace hacia `/projects/PBC/settings` para configurar el PAT y verificar repositorios

#### Scenario: Creación atómica exitosa con múltiples apps WEB y enlaces Stitch
- **GIVEN** el administrador revisa el resumen con `app-web-admin` (`3433082274676256234`) y `app-web-portal` (`8842109351742091102`) y pulsa `Crear Proyecto`
- **WHEN** `POST /api/v1/projects/bootstrap` responde `201 Created` con `project.key: "PBC"`
- **THEN** `wizard-step-review` previsualiza ambos enlaces seguros `https://stitch.withgoogle.com/projects/{id}` y el payload envía `stitch_project_id` normalizado en cada repo `WEB` (omitiendo la clave en repos sin vínculo o `SERVICE`)

#### Scenario: Creación exitosa cuando npf-watcher reporta WORKSPACE_NOT_FOUND o UNREACHABLE
- **GIVEN** `POST /api/v1/projects/bootstrap` responde `201 Created` con `watcher_sync.status: "UNREACHABLE"`
- **WHEN** se renderiza `wizard-success-banner`
- **THEN** informa que el proyecto fue creado correctamente pero advierte de forma explícita que `npf-watcher` no pudo sincronizar aún (sin afirmar que ya está sincronizado) y conserva el enlace `Abrir Cockpit`

#### Scenario: Error sanitizado en bootstrap preservando el formulario
- **GIVEN** `POST /api/v1/projects/bootstrap` responde `409 PROJECT_ALREADY_EXISTS`, `422 VALIDATION_ERROR`, `403 FORBIDDEN` o `503 SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED`
- **WHEN** se procesa la respuesta
- **THEN** `wizard-error-banner` muestra un mensaje localizado y sanitizado sin trazas ni secretos, conserva todos los datos cargados en los pasos 1–3 y permite volver a corregir y reintentar

### Requirement: Contenedores data-container canónicos y divergencias declaradas del Wizard
El Wizard SHALL exponer los atributos `data-container` en `kebab-case` declarados en `design.md` (`wizard-view`, `wizard-header`, `wizard-stepper`, `wizard-step-identity`, `wizard-step-repositories`, `wizard-step-openspec`, `wizard-step-review`, `wizard-error-banner`, `wizard-success-banner`, `wizard-footer`) y mantener actualizadas sus divergencias contractuales frente a Stitch `node_10119040237177992449` en `npf-doc-technical-design/docs/05-frontend-web.md` (`[A4]`).

#### Scenario: Presencia de data-container en el Wizard
- **GIVEN** un administrador abre el Wizard de Nuevo Proyecto
- **WHEN** se inspecciona el DOM a través de los 4 pasos
- **THEN** los contenedores `wizard-view`, `wizard-header`, `wizard-stepper`, `wizard-footer` y el panel activo `wizard-step-*` están presentes en `kebab-case`
