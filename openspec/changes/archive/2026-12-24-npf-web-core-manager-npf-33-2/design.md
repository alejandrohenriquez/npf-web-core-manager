# Design — `npf-web-core-manager-npf-33-2` (`NPF-33.2`)

> **Historia padre**: `NPF-33` | **Change hermano**: `NPF-33.1` (`npf-svc-core-manager`, `ARCHIVED`)
> **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`)
> **Pantallas Stitch inspeccionadas (solo lectura vía `stitch:get_screen` + `stitch:download_file`)**:
> - `node_10119040237177992449` (*Nuevo Proyecto - Wizard - OpenData*, `1280×1156`, HTML `48600` bytes)
> - `node_3813525605763018188` (*Configuración del Proyecto - OD*, `1280×2572`, HTML `61925` bytes)
> **Decisiones aplicadas**: `b073dac5-f16d-4cec-adc4-3272ac68fd55` (`client_only_pre_bootstrap` — validación de formato local pre-bootstrap en Paso 2, estado `"Pendiente de verificación"` y guía a `/projects/:projectKey/settings`), `3f88c113-2bfc-4b90-a295-aafff0fbb72e` (`dedicated_route` — ruta dedicada protegida `/projects/new` con `wizard-view`, reemplazando `new-project-dialog`)
> **Principios constitucionales**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A2]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q2]`, `[Q3]`, `[Q4]`

## 1. Arquitectura y Contratos Reales Verificados (`[A1]`, `[A3]`, `[D1]`)

Toda la comunicación HTTP hacia `npf-svc-core-manager` ocurre vía `src/services/apiClient.ts` (`/api/v1`) sin lógica de negocio de servidor ni acceso directo a disco/BD en la SPA.

```mermaid
flowchart LR
    DASH["ProjectDashboardView (/)"]
    WIZ["ProjectWizardView (wizard-view)\nRuta protegida /projects/new"]
    SET["ProjectSettingsView\n(/projects/:projectKey/settings)"]
    SVC["projectsService.ts"]
    API_TPL["GET /api/v1/constitution-templates"]
    API_BOOT["POST /api/v1/projects/bootstrap"]
    API_PROJ["GET/PATCH /api/v1/projects/{ref}"]
    API_GH["POST /api/v1/projects/{ref}/github/verify-repository\n(post-alta desde /settings con PAT cifrado)"]

    DASH -->|"is_system_admin"| WIZ
    WIZ -->|"Paso 3"| SVC
    WIZ -->|"Paso 4"| SVC
    WIZ -->|"Post-alta: guía PAT"| SET
    SET -->|"settings-general-card"| SVC
    SVC --> API_TPL
    SVC --> API_BOOT
    SVC --> API_PROJ
    SET -.->|"Verificación post-alta"| API_GH
```

### 1.1. Matriz de Contratos Verificados contra `npf-svc-core-manager`

| Endpoint Real | Archivo Fuente | Auth / RBAC (`[S2]`) | Request / Response Clave | Notas / Divergencias frente a la Historia |
| :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/constitution-templates` | `app/api.py:740`, `app/constitution_templates.py` | Público (sin dependencia `require_*`) | `200 List[ConstitutionTemplateResponse]` (`id`, `name`, `description`, `is_default`, `recommended_repo_types`, `default_rules`, `default_policies`, `markdown_template`) | 3 plantillas inmutables: `microservices-event-driven` (`85%`), `api-first-openspec` (`is_default: true`, `80%`), `monorepo-full-stack` (`75%`). |
| `POST /api/v1/projects/bootstrap` | `app/api.py:834`, `app/schemas.py:1832`, `app/services.py:1016` | `is_system_admin` o `X-NPF-Service-Token` (`403 FORBIDDEN` para usuarios no admin) | Request: `ProjectBootstrapRequest` (`key`, `name`, `description?`, `workspace_path?`, `stitch_project_url?`, `repositories[]`, `settings?`, `trigger_watcher_sync`). Response `201`: `{ project, repositories, settings, watcher_sync }`. | Valida `key` (`^[A-Z][A-Z0-9]{1,9}$`), `name` (`1..120`), duplicados case-insensitive en `repositories[].name`, `stitch_project_url` (HTTP/HTTPS, `<=500`, sin espacios ni userinfo) y `settings.constitution_template` (slug válido, Markdown con `#`/`\n` `<=20000`, o `null`). |
| `GET /api/v1/projects/{project_ref}` | `app/api.py:991`, `app/schemas.py:192` | `VIEWER+` | `200 ProjectResponse` incluyendo `stitch_project_url: Optional[str]` | Disponible desde `NPF-33.1`. |
| `PATCH /api/v1/projects/{project_ref}` | `app/api.py:1077`, `app/schemas.py:140` | `OWNER` o `is_system_admin` (`require_writable=True`, `409 PROJECT_ARCHIVED_READ_ONLY`) | Request: `ProjectUpdate` (`name?`, `description?`, `workspace_path?`, `stitch_project_url?`, `status?: "ACTIVE"\|"PAUSED"`). | `stitch_project_url` se actualiza solo si está en `model_fields_set`: omitido preserva; `null`/blanco limpia a `NULL`; válido actualiza. |
| `POST /api/v1/projects/{project_ref}/github/verify-repository` | `app/github_api.py:39`, `app/github_sync.py:182` | `OWNER` (`require_writable=True`) | Request: `{ repository?, org?, repo_name? }` (`extra="forbid"`, **sin `github_pat`**). Response: `GitHubVerifyRepositoryResponse`. | **Decisión aplicada (`b073dac5-f16d-4cec-adc4-3272ac68fd55` — `client_only_pre_bootstrap`)**: NO existe `POST /api/v1/github/verify-repository` global; exige proyecto creado + PAT Fernet persistido (`03-backend-api.md` §4.11.2 `[S1]`). El Wizard no invoca este endpoint: realiza validación de formato local pre-bootstrap y guía al usuario a configurar el PAT y verificar desde `/projects/:projectKey/settings` tras el alta. |

### 1.2. Validación Compartida de `stitch_project_url` (`src/modules/projects/projectValidation.ts`)

Replica de forma exacta `npf-svc-core-manager/app/domain.py::validate_stitch_project_url` sin restringir a un hostname fijo:

- Constante `STITCH_PROJECT_URL_MAX_LENGTH = 500`.
- `validateStitchProjectUrl(raw: string): { value: string | null; error: string | null }`:
  1. `const cleaned = raw.trim();` Si `!cleaned` → `{ value: null, error: null }`.
  2. Si `cleaned.length > 500` → error (`máx. 500 caracteres`).
  3. Si `/\s/.test(cleaned)` → error (`no debe contener espacios`).
  4. `new URL(cleaned)`: exige `protocol === 'http:' || protocol === 'https:'` y `Boolean(parsed.hostname)`.
  5. Si `parsed.username || parsed.password` → error (`no debe contener credenciales embebidas`, `[S1]`).
  6. Si pasa, devuelve `{ value: cleaned, error: null }`.
- Helper `isSafeExternalHttpUrl(raw?: string | null): boolean` reutilizando la misma regla (solo `http:`/`https:`, sin credenciales) para el enlace opcional de apertura en `ProjectSettingsView`.

## 2. Diseño de Tipos y Servicios

### 2.1. `src/types/index.ts`

- Extender `Project` con `stitch_project_url?: string | null;`.
- Añadir interfaces 1:1 con `app/schemas.py`:
  - `ConstitutionTemplateRule` (`id`, `category: 'D' | 'A' | 'S' | 'Q'`, `title`, `description`)
  - `ConstitutionTemplatePolicies` (`default_branch`, `openapi_ci_validation_mode`, `webhook_retry_policy`, `block_applying_on_open_questions`, `verify_test_coverage_before_verifying`, `min_openspec_coverage_pct`, `block_merge_on_open_questions`)
  - `ConstitutionTemplateResponse` (`id`, `name`, `description`, `is_default`, `recommended_repo_types`, `default_rules`, `default_policies`, `markdown_template`)
  - `BootstrapRepositoryInput` (`name`, `repo_type`, `repo_path?: string | null`, `specs_count?: number`, `specs_inventory?: string[]`)
  - `ProjectBootstrapRequest` (`key`, `name`, `description?: string | null`, `workspace_path?: string | null`, `stitch_project_url?: string | null`, `repositories?: BootstrapRepositoryInput[]`, `settings?: ProjectSettingsUpdate | null`, `trigger_watcher_sync?: boolean`)
  - `WatcherSyncStatus = 'SYNCED' | 'QUEUED' | 'NOT_CONFIGURED' | 'WORKSPACE_NOT_FOUND' | 'UNREACHABLE' | 'SKIPPED'`
  - `WatcherSyncStatusResponse` (`status`, `watcher_url_configured`, `project_registered`, `repositories_synced: number | null`, `message`, `checked_at`)
  - `ProjectBootstrapResponse` (`project: Project`, `repositories: ProjectRepository[]`, `settings: ProjectSettingsResponse`, `watcher_sync: WatcherSyncStatusResponse`)

### 2.2. `src/services/projectsService.ts` y Hooks

- `getConstitutionTemplates(): Promise<ConstitutionTemplateResponse[]>` → `GET constitution-templates`.
- `bootstrapProject(payload: ProjectBootstrapRequest): Promise<ProjectBootstrapResponse>` → `POST projects/bootstrap`.
- `createProject`: aceptar opcionalmente `stitch_project_url?: string | null` (retrocompatible).
- `updateProject`: aceptar `stitch_project_url?: string | null` dentro del tipo del payload (retrocompatible).
- Hook `useConstitutionTemplatesQuery()` en `src/hooks/useConstitutionTemplatesQuery.ts` (o dentro de `useProjectsListQuery.ts`; preferimos archivo dedicado `src/hooks/useConstitutionTemplatesQuery.ts` siguiendo la convención `use<Dominio><Operacion>` de `05-frontend-web.md` §4, con `staleTime: 5 * 60 * 1000` ya que el catálogo es inmutable).

## 3. Diseño del Wizard de 4 Pasos (`ProjectWizardView.tsx`)

### 3.1. Estrategia de Presentación (Decisión aplicada: `dedicated_route`)

- Se registra `<Route path="/projects/new" element={<ProjectWizardView />} />` dentro de `<RequireAuth />` en `src/App.tsx` (`3f88c113-2bfc-4b90-a295-aafff0fbb72e`).
- `ProjectDashboardView` reemplaza el diálogo `new-project-dialog` por `<Link to="/projects/new">` en el botón `"Nuevo Proyecto"` (`dashboard-header`) y en la tarjeta punteada `"Registrar Nuevo Proyecto"` (`dashboard-projects-grid`).
- Dentro de `/projects/new`, la guarda `user?.is_system_admin === true` renderiza un banner de acceso restringido con enlace de regreso a `/` sin mostrar el formulario ni disparar `POST` cuando el usuario no es administrador del sistema (`[S2]`).

### 3.2. Flujo de los 4 Pasos y Reglas de Validación

| Paso | `data-container` | Campos / Controles | Validación antes de avanzar |
| :-: | :--- | :--- | :--- |
| 1 | `wizard-step-identity` | `name` (`#proj-name`, máx. 120, requerido), `key` (`#proj-code`, máx. 10, uppercase, badge preview `#proj-code-preview`), `workspace_path` (`#proj-path`, opcional, máx. 500), `stitch_project_url` (`#proj-stitch`, opcional, máx. 500), `telegram_chat_id` (`#proj-telegram`, opcional, máx. 120), `description` (`#proj-desc`, opcional). | `name` no vacío y `<=120`; `key` cumple `^[A-Z][A-Z0-9]{1,9}$`; `workspace_path <= 500`; `validateStitchProjectUrl` sin error; `telegram_chat_id <= 120`. |
| 2 | `wizard-step-repositories` | `github_org` (`#proj-gh-org`, opcional, máx. 120), entrada de repositorio (`#new-repo-input`), selector `repo_type` (`SERVICE`, `BFF`, `WEB`, `WORKER`, `JOB`, `CLI`, `LIB`, `DOC`, `INFRA`, `MCP`, `TOOL`, `TEMPLATE`, `OTHER`; default `SERVICE`), `repo_path` opcional (máx. 500), botón `Agregar`, lista editable/removible de repositorios. **Decisión aplicada `client_only_pre_bootstrap` (`b073dac5-f16d-4cec-adc4-3272ac68fd55`)**: validación de formato local pre-bootstrap (sin llamadas HTTP ficticias ni badges `"Token activo"` ni `"Verificado"`). Cada repositorio se muestra con estado `"Pendiente de verificación"` y un aviso informativo guía al usuario a configurar el PAT y verificar desde `/projects/:projectKey/settings` tras el alta. | `github_org <= 120`; nombres no vacíos (`<=120`), sin duplicados case-insensitive (`ProjectBootstrapRequest`). Permite avanzar con `0` repositorios (contrato backend `default_factory=list`). |
| 3 | `wizard-step-openspec` | Tarjetas radio cargadas desde `GET /api/v1/constitution-templates` (muestran `name`, `description`, badge `Recomendada` si `is_default`, `recommended_repo_types`), resumen plegable de `default_rules`, control `range` + lectura numérica `min_openspec_coverage_pct` (`0..100`, inicializado desde `tpl.default_policies.min_openspec_coverage_pct`), checkbox `block_merge_on_open_questions` (inicializado desde `tpl.default_policies.block_merge_on_open_questions`). | Si la consulta falla, permite `Reintentar` y continuar con selección opcional (`constitution_template: null`); cobertura finita en `[0, 100]`. |
| 4 | `wizard-step-review` | Resumen en 2 columnas (`Proyecto` y `Repositorios & Reglas`): todos los campos ingresados (mostrando *"Sin configurar"* o *"Cuenta personal (opcional)"* para opcionales vacíos). Botón `Crear Proyecto` dispara `POST /api/v1/projects/bootstrap` con `trigger_watcher_sync: true`. | Evita doble envío (`isPending`). Al recibir `201`: invalida `['projects']` y `['projects_summary']`, muestra `wizard-success-banner` con estado **real** de `watcher_sync`, botón `Abrir Cockpit` (`/projects/${res.project.key}`) y guía/enlace hacia `/projects/${res.project.key}/settings` para configurar el PAT y verificar los repositorios. |

### 3.3. Construcción Determinista del Payload `ProjectBootstrapRequest`

- `key`: `key.trim().toUpperCase()`.
- `name`: `name.trim()`.
- `description`: `description.trim() || null`.
- `workspace_path`: `workspace_path.trim() || null`.
- `stitch_project_url`: resultado `value` de `validateStitchProjectUrl` (`string` trimmed o `null`).
- `repositories`: array de `{ name, repo_type, repo_path: repo_path.trim() || null, specs_count: 0, specs_inventory: [] }`.
- `settings`: solo se omiten campos vacíos o se envían `null` donde backend admite `null` (**importante**: `telegram_chat_id` vacío se envía como `null` u omitido, **nunca `""`**, porque `ProjectSettingsUpdate.normalize_telegram_chat_id` rechaza `""` con `422`). Incluye:
  - `github_org`: `github_org.trim() || null`
  - `telegram_chat_id`: `telegram_chat_id.trim() || null`
  - `constitution_template`: `selectedTemplateId || null`
  - `min_openspec_coverage_pct`: `Number(coveragePct)`
  - `block_merge_on_open_questions`: `boolean`
  - *(y `default_branch`, `openapi_ci_validation_mode`, `webhook_retry_policy`, `block_applying_on_open_questions`, `verify_test_coverage_before_verifying` heredados de `selectedTemplate.default_policies` en el servidor al recibir `constitution_template` en `settings`, evitando duplicar reglas cliente).*
- `trigger_watcher_sync`: `true`.

### 3.4. Mapa de Errores Sanitizados (`[S1]`) y Estados de `watcher_sync`

- `409 PROJECT_ALREADY_EXISTS`: *"Ya existe un proyecto registrado con la clave <KEY>."*
- `422 VALIDATION_ERROR`: mensaje claro en español indicando revisar clave, nombre, ruta, URL Stitch, Chat ID, repositorios duplicados o cobertura (sin exponer payloads internos ni secretos).
- `403 FORBIDDEN`: *"Se requieren privilegios de Administrador del Sistema para crear proyectos."*
- `503 SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED`: *"La clave de cifrado del servidor (NPF_SETTINGS_ENCRYPTION_KEY) no está configurada."*
- `5xx` / red: mensaje genérico recuperable conservando todo el estado del formulario.
- **`watcher_sync.status` en `wizard-success-banner`**:
  - `SYNCED`: verde (*"Workspace sincronizado con npf-watcher"*).
  - `QUEUED`: azul/índigo (*"Sincronización en cola en npf-watcher"*).
  - `SKIPPED`: neutro (*"Sincronización omitida (sin ruta de workspace o desactivada)"*).
  - `NOT_CONFIGURED` / `WORKSPACE_NOT_FOUND` / `UNREACHABLE`: ámbar informativo aclarando que **el proyecto sí fue creado** y que la sincronización inicial de `npf-watcher` requiere revisión (mostrando `watcher_sync.message` sanitizado).

## 4. Extensión de `ProjectSettingsView.tsx` (`settings-general-card`)

- Añadir `stitch_project_url: string;` en `ProjectIdentityFormState`.
- Inicializar desde `project.stitch_project_url ?? ''` dentro del `useEffect` existente de `initializedProjectKeyRef`.
- Renderizar dentro de `settings-general-card` (bajo `Ruta del workspace local`, `sm:col-span-2`):
  - `<label htmlFor="proj-stitch">URL de proyecto Stitch <span className="text-slate-400 font-normal">(opcional)</span></label>`
  - `<Input id="proj-stitch" name="stitch_project_url" type="url" maxLength={500} value={projectForm.stitch_project_url} disabled={controlsDisabled} placeholder="https://stitch.withgoogle.com/projects/..." className="font-mono text-xs" />`
  - Si `isSafeExternalHttpUrl(projectForm.stitch_project_url)` es `true`, enlace compacto `Abrir en Stitch` (`target="_blank" rel="noopener noreferrer"`).
  - Texto de ayuda: *"URL http:// o https:// del proyecto canónico en Google Stitch (máx. 500 caracteres, sin espacios ni credenciales)."*
  - Error inline `fieldErrors.stitch_project_url` si falla `validateStitchProjectUrl`.
- En `handleSave`:
  - Validar `validateStitchProjectUrl(projectForm.stitch_project_url)`.
  - Comparar valor normalizado (`trimmed || null`) contra `project.stitch_project_url ?? null`.
  - Si difiere, incluir `stitch_project_url: trimmed || null` en `projectPayload` hacia `PATCH /api/v1/projects/{project_ref}`; si no difiere, omitirla (respeta `model_fields_set`).
  - Actualizar `projectForm.stitch_project_url` desde `updatedProject.stitch_project_url ?? ''` tras guardar.
  - Conservar sin cambios RBAC fail-closed (`controlsDisabled = !canEditSettings || isSaving`), `settings-readonly-banner` y el manejo de errores `403`/`409`/`422` (`PROJECT_ARCHIVED_READ_ONLY` incluido si el backend responde `409`).
- *Nota de pruebas*: `src/modules/settings/__tests__/ProjectSettingsView.test.tsx` línea 326 contiene una aserción previa (`not.toMatch(/stitch_project_url/i)`); se actualizará para cubrir renderizado, inicialización, validación, guardado, limpieza explícita a `null`, preservación al omitir y modo solo lectura. (Además, la etiqueta visible usa `"URL de proyecto Stitch"` en español.)

## 5. Trazabilidad Google Stitch y Divergencias Declaradas (`[A4](d)`)

> No se ejecutan `stitch:edit_screens` ni `stitch:update_screen` (CLI no autenticado; `DESIGN_V2` rechaza `edit_screens`; uploads HTML grandes arriesgan truncamiento). Conforme a la Constitución **`[A4](d)`**, todas las divergencias guiadas por contrato y los `data-container` adicionales de React se declaran aquí y se sincronizarán en `npf-doc-technical-design/docs/05-frontend-web.md` (§5.1 y §5.2) en la tarea `5.1`.

### 5.1. Pantalla `node_10119040237177992449` (*Nuevo Proyecto - Wizard - OpenData*)

**`data-container` presentes en HTML Stitch**: `app-shell`, `app-header`, `app-nav`, `wizard-view`.

**`data-container` adicionales declarados en React (`kebab-case`)**:
- `wizard-header` (enlace de retorno, badge `ASISTENTE DE ALTA`, título `<h1>` y contador `Paso N de 4`)
- `wizard-stepper` (barra de navegación de 4 pasos)
- `wizard-step-identity` (panel Paso 1)
- `wizard-step-repositories` (panel Paso 2)
- `wizard-step-openspec` (panel Paso 3)
- `wizard-step-review` (panel Paso 4)
- `wizard-error-banner` (banner de error sanitizado de validación/bootstrap)
- `wizard-success-banner` (banner post-creación con estado real `watcher_sync` y `Abrir Cockpit`)
- `wizard-footer` (controles `Anterior`, `Cancelar`, `Siguiente` / `Crear Proyecto`)

**Divergencias guiadas por contrato respecto del HTML estático de Stitch**:

| Elemento en Stitch | Diseño HTML estático | Implementación React (`NPF-33.2`) | Justificación contractual / constitucional |
| :--- | :--- | :--- | :--- |
| Header global | `CORE MANAGER v1.4.0`, `192.168.31.30:8010`, badge `3`, avatar `AT` | Reutiliza `Header.tsx` vivo (`app-header`, `app-nav`, `app-user-session`, etc.) | Sin datos fijos ni IP embebida (`[D1]`, `[A3]`). |
| Valores iniciales Paso 1 | Prefilled `Plataforma Billing Core`, `PBC`, `/workspace/billing-core`, `pbc-billing-ui`, `@npf_billing_ops` | Inputs vacíos controlados con placeholders guía | Alta real de proyecto (`[D1]`). |
| `proj-code` `maxlength` | `maxlength="6"` | `maxLength={10}` (`^[A-Z][A-Z0-9]{1,9}$`) | Contrato real `ProjectBootstrapRequest.key` (`app/schemas.py:1851`). |
| Ayuda de `proj-stitch` | *"URL o identificador del proyecto en Stitch"* | *"URL http:// o https:// (máx. 500 caracteres, sin espacios ni credenciales)"* | Contrato real `validate_stitch_project_url` (`NPF-33.1`, `[S1]`). |
| Badge de token y estado repos Paso 2 | Badge fijo *"Token de repositorio activo"* y 3 repos marcados *"Verificado"* | Sin llamadas HTTP ficticias ni badges `"Token activo"`/`"Verificado"`; cada repo se muestra como `"Pendiente de verificación"` y se guía a `/projects/:projectKey/settings` tras el alta | No existe `POST /api/v1/github/verify-repository` global; decisión `client_only_pre_bootstrap` (`b073dac5-f16d-4cec-adc4-3272ac68fd55`) (`[D1]`, `[S1]`). |
| Plantillas y slider Paso 3 | 3 tarjetas estáticas y `range min="60" value="85"` | Catálogo vivo `GET /api/v1/constitution-templates` y `min="0" max="100"` inicializado desde `default_policies` | `monorepo-full-stack` usa `75%` y `api-first-openspec` (default) usa `80%`; backend acepta `0..100`. |
| Banner de éxito Paso 4 | Texto fijo *"El workspace ya está sincronizado"* | Estado real de `response.watcher_sync.status` (`SYNCED`/`QUEUED`/`SKIPPED`/`NOT_CONFIGURED`/`WORKSPACE_NOT_FOUND`/`UNREACHABLE`) y guía/enlace hacia `/projects/:projectKey/settings` | Veracidad operativa (`[D1]`) y verificación GitHub post-alta (`b073dac5-f16d-4cec-adc4-3272ac68fd55`). |
| Iconografía / tokens CSS | Material Symbols + clases `bg-surface-container-*` | `lucide-react` + clases Tailwind `slate-*`/`indigo-*`/`emerald-*`/`amber-*`/`red-*` de la app | Consistencia con `ProjectDashboardView`, `ProjectSettingsView` y `NotificationsView` (`[A3]`). |
| Ruta y contenedor `new-project-dialog` | `05-frontend-web.md` §5.1 fila 5 lista `/ (modal/wizard)` y `new-project-dialog` | Ruta dedicada protegida `/projects/new` (`RequireAuth` + guarda `is_system_admin`) con `wizard-view`; reemplaza `new-project-dialog` | Decisión `dedicated_route` (`3f88c113-2bfc-4b90-a295-aafff0fbb72e`). |

### 5.2. Pantalla `node_3813525605763018188` (*Configuración del Proyecto - OD*)

**`data-container` presentes en HTML Stitch**: `app-shell`, `app-header`, `app-nav`, `settings-header`, `settings-view`, `settings-readonly-banner`, `settings-nav`, `settings-general-card`, `settings-github-card`, `settings-openspec-card`, `settings-webhooks-card`, `settings-telegram-card`, `settings-telegram-feedback`, `settings-telegram-error`, `settings-danger-card`.

**Divergencia declarada añadida por `NPF-33.2`**:
- Dentro de `settings-general-card`, el HTML estático de Stitch solo incluye `#proj-name`, `#proj-code` y `#proj-path`. React añade el campo opcional `#proj-stitch` (`name="stitch_project_url"`, `sm:col-span-2`) y el enlace seguro `Abrir en Stitch` respaldados por `ProjectResponse.stitch_project_url` y `PATCH /api/v1/projects/{project_ref}` (`NPF-33.1`).
- *(Se mantienen las divergencias ya documentadas de `NPF-25.1`: sin IP fija, sin `@npf_opendata_ops`, sin 4.º toggle silencioso de Telegram, `settings-telegram-feedback` unificado para éxito/error y `archive-project-dialog` como diálogo React.)*

## 6. Plan de Pruebas (`[Q3]`, `[Q4]`)

1. **`projectValidation` + `projectsService`**: casos límite de `validateStitchProjectUrl` (vacío/blanco → `null`, `http`/`https`, `500` vs `501`, espacios internos, `javascript:`/`ftp:`, sin host, credenciales `user:pass@`), `getConstitutionTemplates()`, `bootstrapProject()`, `updateProject({ stitch_project_url: null })`.
2. **`ProjectWizardView.test.tsx`**:
   - RBAC (`is_system_admin === false` en acceso directo a `/projects/new` no muestra formulario ni envía `POST`, mostrando enlace de regreso a `/`).
   - Navegación 4 pasos con validaciones en Paso 1 (`key`, `name`, `stitch_project_url`, `telegram_chat_id`), Paso 2 (duplicados case-insensitive, `repo_type`, estado `"Pendiente de verificación"` sin llamadas HTTP ficticias ni badges `"Token activo"`/`"Verificado"`, y guía hacia `/projects/:projectKey/settings`), Paso 3 (`GET /constitution-templates` carga/error+retry/default `api-first-openspec` -> `80%`, cambio a `microservices-event-driven` -> `85%` y `monorepo-full-stack` -> `75%`, ajuste de slider y checkbox), Paso 4 (resumen fiel, `POST /api/v1/projects/bootstrap` exacto sin `telegram_chat_id: ""`, invalidación de `['projects']` y `['projects_summary']`, manejo de `watcher_sync.status` `SYNCED` vs `WORKSPACE_NOT_FOUND`/`UNREACHABLE`, guía/enlace hacia `/projects/:projectKey/settings` tras el alta, errores `409`/`422`/`403`/`503` preservando entradas sin filtrar secretos, prevención de doble envío).
   - Presencia de todos los `data-container` declarados (`wizard-view`, `wizard-header`, `wizard-stepper`, `wizard-step-*`, `wizard-footer`, `wizard-success-banner`, `wizard-error-banner`).
3. **`ProjectDashboardView.test.tsx`**: actualizar casos de creación de proyecto para reflejar la navegación de `"Nuevo Proyecto"` y `"Registrar Nuevo Proyecto"` hacia `/projects/new` en reemplazo de `new-project-dialog` (`is_system_admin` vs no admin), preservando el resto de aserciones KPIs/filtros/paginación/estados.
4. **`ProjectSettingsView.test.tsx`**: cobertura completa de `#proj-stitch` (`stitch_project_url` inicializado, validado, omitido cuando no cambia, guardado cuando cambia, limpiado explícitamente a `null`, enlace externo seguro omitido ante esquema inválido/credenciales, deshabilitado en roles `ARCHITECT`/`DEVELOPER`/`VIEWER` y cuando `GET /users/me` falla/carga).
5. **Checks de cierre**: `npm test` (Vitest) y `npm run build` (`tsc && vite build`) en verde, y `openspec validate npf-web-core-manager-npf-33-2 --strict`.
