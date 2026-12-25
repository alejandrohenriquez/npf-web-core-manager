## MODIFIED Requirements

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
