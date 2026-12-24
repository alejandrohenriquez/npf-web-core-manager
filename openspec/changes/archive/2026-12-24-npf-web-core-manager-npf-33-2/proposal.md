# Proposal

> **Historia padre**: `NPF-33` (`NPF-E3` — Configuración Avanzada de Proyecto, Políticas OpenSpec y Wizard de Alta)
> **Change**: `NPF-33.2` (`npf-web-core-manager`)
> **Change hermano completado**: `NPF-33.1` (`npf-svc-core-manager`, `ARCHIVED` — migración `021_project_stitch_url.sql`, `validate_stitch_project_url`, exposición de `stitch_project_url` en `ProjectCreate`, `ProjectUpdate`, `ProjectBootstrapRequest` y `ProjectResponse`)
> **Dependencias de Historia cerradas**: `NPF-10` (`DONE`), `NPF-12` (`DONE`), `NPF-17` (`DONE`), `NPF-25` (`DONE`), `NPF-26` (`DONE`)
> **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`)
> **Pantallas Stitch de referencia**:
> - `node_10119040237177992449` (*Nuevo Proyecto - Wizard - OpenData*)
> - `node_3813525605763018188` (*Configuración del Proyecto - OD*)
> **Decisiones de diseño aplicadas (`NPF Open Questions`)**:
> - **`b073dac5-f16d-4cec-adc4-3272ac68fd55` (`client_only_pre_bootstrap`)**: Validación de formato local pre-bootstrap en Paso 2 (sin llamadas HTTP ficticias ni badges `"Token activo"`/`"Verificado"`). Cada repositorio se muestra como `"Pendiente de verificación"` y tras el alta se guía al usuario a configurar el PAT y verificar desde `/projects/:projectKey/settings`.
> - **`3f88c113-2bfc-4b90-a295-aafff0fbb72e` (`dedicated_route`)**: Ruta dedicada protegida `/projects/new` con `wizard-view` (reemplaza `new-project-dialog`). Los botones `"Nuevo Proyecto"` y `"Registrar Nuevo Proyecto"` en `/` navegan a `/projects/new` (protegida por `RequireAuth` + guarda `is_system_admin`).
> **Referencias de diseño**: `npf-doc-technical-design/docs/05-frontend-web.md` (§3.1, §3.8, §3.9, §4, §5.1 filas 5 y 16, §5.2), `npf-doc-technical-design/docs/03-backend-api.md` (§4.11.2), y contratos vivos en `npf-svc-core-manager/app/{api,schemas,domain,services,constitution_templates,github_api,github_sync}.py`
> **Principios constitucionales aplicables**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A2]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q2]`, `[Q3]`, `[Q4]`

## Why

Con `NPF-33.1` ya archivado en `npf-svc-core-manager` (sumado a `NPF-12.1` con `GET /api/v1/constitution-templates` y `POST /api/v1/projects/bootstrap`), la consola web `npf-web-core-manager` aún presenta dos brechas funcionales frente a la arquitectura y las pantallas canónicas de Google Stitch (`[A4]`):

1. El alta de proyectos desde `/` sigue usando el diálogo mínimo `new-project-dialog` (`POST /api/v1/projects` con solo `key`, `name` y `workspace_path`), sin permitir configurar `stitch_project_url`, descripción operativa, canal de Telegram, repositorios iniciales ni plantillas/políticas OpenSpec, ni ejecutar el alta atómica mediante `POST /api/v1/projects/bootstrap`.
2. `ProjectSettingsView` (`/projects/:projectKey/settings`, `settings-general-card`) todavía no muestra ni permite editar o limpiar `stitch_project_url`, aunque el backend ya lo persiste y devuelve en `ProjectResponse` y lo actualiza vía `PATCH /api/v1/projects/{project_ref}`.

Adicionalmente, la inspección de los contratos vivos de `npf-svc-core-manager` detectó una contradicción contractual material (`[D1]`, Prohibición 4): **no existe `POST /api/v1/github/verify-repository` global**; el único endpoint implementado es `POST /api/v1/projects/{project_ref}/github/verify-repository` (`app/github_api.py:39`), el cual exige un proyecto ya existente, rol `OWNER` y un `github_pat` cifrado previamente en `project_settings` (nunca acepta `github_pat` en el body por `[S1]`). Mediante la decisión `b073dac5-f16d-4cec-adc4-3272ac68fd55` (`client_only_pre_bootstrap`), el Paso 2 del Wizard realiza únicamente validación de formato local pre-bootstrap sin llamadas HTTP ficticias ni badges `"Token activo"`/`"Verificado"`, muestra cada repositorio como `"Pendiente de verificación"` y guía al usuario a configurar el PAT y verificar desde `/projects/:projectKey/settings` tras el alta.

## What Changes

- **Contratos TypeScript y servicios HTTP (`src/types/index.ts`, `src/services/projectsService.ts`)**:
  - Añadir `stitch_project_url?: string | null;` a `Project`.
  - Definir tipos alineados 1:1 con `npf-svc-core-manager/app/schemas.py`: `ConstitutionTemplateRule`, `ConstitutionTemplatePolicies`, `ConstitutionTemplateResponse`, `BootstrapRepositoryInput`, `ProjectBootstrapRequest`, `WatcherSyncStatus`, `WatcherSyncStatusResponse` y `ProjectBootstrapResponse`.
  - Añadir `getConstitutionTemplates()` (`GET /api/v1/constitution-templates`) y `bootstrapProject(payload)` (`POST /api/v1/projects/bootstrap`) en `projectsService.ts`, y tipar `stitch_project_url?: string | null` en `createProject` y `updateProject`.
  - Extraer un helper reutilizable `validateStitchProjectUrl(rawUrl: string): string | null` que replique exactamente `npf-svc-core-manager/app/domain.py::validate_stitch_project_url` (`STITCH_PROJECT_URL_MAX_LENGTH = 500`, `http`/`https`, `hostname` válido, sin espacios internos, sin credenciales embebidas `[S1]`).
- **Wizard guiado de 4 pasos (`wizard-view`, Stitch `node_10119040237177992449`)**:
  - Reemplazar el alta básica de `new-project-dialog` por un asistente guiado de 4 pasos (`ProjectWizardView.tsx` + helpers) montado en la ruta dedicada protegida `/projects/new` (`RequireAuth` + guarda `is_system_admin === true`, `[S2]`). Los botones `"Nuevo Proyecto"` y `"Registrar Nuevo Proyecto"` en `/` navegan a `/projects/new`.
    1. **Identidad y Workspace (`wizard-step-identity`)**: `name` (requerido, máx. 120), `key` (requerido, `^[A-Z][A-Z0-9]{1,9}$`, máx. 10), `workspace_path` (opcional, máx. 500), `stitch_project_url` (opcional, URL `http`/`https`, máx. 500, sin espacios ni credenciales `[S1]`), `telegram_chat_id` (opcional, máx. 120, nunca enviado como `""`), y `description` (opcional).
    2. **Repositorios GitHub (`wizard-step-repositories`)**: `github_org` opcional (máx. 120), alta/eliminación de repositorios (`name`, `repo_type`, `repo_path` opcional), validación de formato local y detección de duplicados case-insensitive alineada con `ProjectBootstrapRequest`, sin llamadas HTTP ficticias ni badges `"Token activo"` ni `"Verificado"` (`[D1]`, `[S1]`). Cada repositorio se muestra con estado `"Pendiente de verificación"` y una guía informativa remite a configurar el PAT y verificar desde `/projects/:projectKey/settings` tras el alta.
    3. **Reglas OpenSpec & Constitución (`wizard-step-openspec`)**: carga dinámica de plantillas desde `GET /api/v1/constitution-templates` (con estados `loading`, `error` + `Reintentar`), tarjetas radio con `default_policies` y reglas recomendadas, slider/input `min_openspec_coverage_pct` (`0..100`, inicializado desde la plantilla seleccionada) y checkbox `block_merge_on_open_questions`.
    4. **Revisión y Confirmación (`wizard-step-review`)**: resumen consolidado de identidad, Stitch, Telegram, `github_org`, repositorios y políticas OpenSpec; acción `Crear Proyecto` ejecutando `POST /api/v1/projects/bootstrap` (prevención de doble envío, manejo sanitizado de `403`, `409`, `422`, `503` y errores de red preservando los datos del formulario `[S1]`); invalidación de `['projects']` y `['projects_summary']`; banner de éxito `wizard-success-banner` reflejando el estado **real** de `response.watcher_sync.status` (`SYNCED`, `QUEUED`, `NOT_CONFIGURED`, `WORKSPACE_NOT_FOUND`, `UNREACHABLE`, `SKIPPED`), botón `Abrir Cockpit` hacia `/projects/${response.project.key}` y guía/enlace hacia `/projects/${response.project.key}/settings` para configurar el PAT y verificar repositorios.
- **Soporte de `stitch_project_url` en `ProjectSettingsView` (`settings-general-card`, Stitch `node_3813525605763018188`)**:
  - Añadir el campo editable opcional `URL de proyecto Stitch (opcional)` (`#proj-stitch`, `name="stitch_project_url"`, `maxLength={500}`) dentro de `settings-general-card`.
  - Inicializar desde `project.stitch_project_url ?? ''`, validar con `validateStitchProjectUrl` antes de enviar `PATCH`, omitir si no cambió y enviar `stitch_project_url: trimmed || null` al modificar o limpiar explícitamente (alineado con `payload.model_fields_set` en `NPF-33.1`).
  - Respetar RBAC fail-closed (`OWNER` o `is_system_admin`, `[S2]`) y mostrar acceso de apertura externa segura (`rel="noopener noreferrer"`) solo cuando el valor persistido o validado sea `http://`/`https://` sin credenciales.
- **Trazabilidad Stitch sin edición remota (`[A4](d)`)**:
  - No se ejecutarán ni programarán llamadas `stitch:edit_screens` ni `stitch:update_screen` (CLI sin autenticación; `DESIGN_V2` rechaza `edit_screens`; uploads HTML grandes arriesgan truncamiento).
  - En su lugar, `design.md` declara explícitamente todas las divergencias guiadas por contrato y todos los `data-container` adicionales en React respecto de `node_10119040237177992449` y `node_3813525605763018188`, y `tasks.md` incluye la actualización obligatoria de `npf-doc-technical-design/docs/05-frontend-web.md` (§3.1, §3.8, §4, §5.1 filas 5 y 16, y §5.2) para llegar al archivo sin divergencias no declaradas.
- **Pruebas automatizadas (`[Q3]`, `[Q4]`)**:
  - Nuevas pruebas unitarias y de integración en Vitest + React Testing Library para `validateStitchProjectUrl`, `projectsService` (`getConstitutionTemplates`, `bootstrapProject`, `updateProject` con `stitch_project_url`), `ProjectWizardView`, `ProjectDashboardView` (reemplazo del diálogo básico y RBAC) y `ProjectSettingsView` (inicialización, validación, guardado, limpieza a `null` y solo lectura de `stitch_project_url`).

### Alcance Diferido / No-Objetivos

- **Cambios en `npf-svc-core-manager` o migraciones SQL**: `NPF-33.1` ya está archivado y la verificación remota de repositorios GitHub se mantiene post-creación en `/projects/:projectKey/settings` (`b073dac5-f16d-4cec-adc4-3272ac68fd55`, `client_only_pre_bootstrap`).
- **Enlaces externos a Stitch en `ProjectDashboardCard` (`/`)**: fuera del alcance de `NPF-33`; `project-card` conserva su contrato actual.
- **Modificaciones a los archivos HTML remotos en Google Stitch (`edit_screens` / `update_screen`)**: explícitamente omitidas por las restricciones operativas de `DESIGN_V2`, cubiertas vía declaración formal `[A4](d)` en `design.md` y `npf-doc-technical-design/docs/05-frontend-web.md`.
- **Migración de `PATCH /projects/{ref}` (`status: "ARCHIVED"`) hacia `POST /projects/{ref}/archive`**: deuda preexistente en `ProjectSettingsView.tsx` fuera del alcance de `NPF-33.2`.
- **Edición del campo `telegram_bot_token` en el Wizard**: el mockup `node_10119040237177992449` omite tokens secretos; se mantienen gestionados exclusivamente en `/projects/:projectKey/settings` (`SecretRotationField`, `[S1]`).

## Capabilities

### New Capabilities
- `project-wizard-ui`: Wizard guiado de 4 pasos (`wizard-view`, Stitch `node_10119040237177992449`) para alta atómica de proyectos mediante `GET /api/v1/constitution-templates` y `POST /api/v1/projects/bootstrap`, con validación estricta de `stitch_project_url`, RBAC `is_system_admin`, estado real de `watcher_sync` y trazabilidad `data-container`.

### Modified Capabilities
- `multi-project-dashboard-ui`: Actualización de `Control de acceso RBAC para creación de proyectos` para reflejar el reemplazo del diálogo básico `new-project-dialog` (`POST /api/v1/projects`) por la navegación a la ruta protegida `/projects/new` (`wizard-view`, `POST /api/v1/projects/bootstrap`).
- `project-settings-and-telegram-ui`: Actualización de `Base Project Settings and Danger Zone Persistence` y `Google Stitch Alignment and Named Containers Contract` para incorporar lectura, validación, guardado y limpieza explícita a `null` de `stitch_project_url` en `settings-general-card`, y declarar las divergencias `[A4](d)` frente a `node_3813525605763018188`.

## Impact

- **`npf-web-core-manager`**:
  - Nuevos: `src/modules/projects/ProjectWizardView.tsx` (y helper/validador `src/modules/projects/projectValidation.ts` o similar), más `src/modules/projects/__tests__/ProjectWizardView.test.tsx` y `src/services/__tests__/projectsServiceBootstrap.test.ts` (o extensión de `projectsServiceDashboard.test.ts`).
  - Modificados: `src/types/index.ts`, `src/services/projectsService.ts`, `src/App.tsx`, `src/modules/projects/ProjectDashboardView.tsx`, `src/modules/settings/ProjectSettingsView.tsx`, `src/modules/projects/__tests__/ProjectDashboardView.test.tsx` y `src/modules/settings/__tests__/ProjectSettingsView.test.tsx`.
- **`npf-doc-technical-design`**: actualización de `docs/05-frontend-web.md` (§3.1, §3.8, §4, §5.1 filas 5 y 16, y §5.2) para declarar la arquitectura final, el estado `Implementada (NPF-33.2)` y el inventario de `data-container` / divergencias `[A4](d)`.
- **`npf-svc-core-manager`**: sin cambios.
- **Google Stitch (`projects/17060361252442863318`)**: inspección de solo lectura completada (`node_10119040237177992449`, `node_3813525605763018188`); sin ediciones remotas.
