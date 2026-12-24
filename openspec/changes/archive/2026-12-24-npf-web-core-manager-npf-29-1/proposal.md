# Proposal

> **Historia padre**: `NPF-29` (`NPF-E2` — Enriquecimiento de Contratos Core, Cockpit, Kanban y Constitución)
> **Change**: `NPF-29.1` (`npf-web-core-manager`)
> **Dependencias cerradas**: `NPF-9` (`DONE` — parseo estructurado de la Constitución y flujo de propuesta de enmiendas en `npf-svc-core-manager`), `NPF-18` (`DONE` — vista de Inicio de Sesión Local, estados de error y guarda de sesión en Web Console)
> **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`)
> **Pantalla Stitch de referencia**:
> - `node_14441852055242600100` (*Constitución del Proyecto - OD*)
> **Referencias de diseño**: `npf-doc-technical-design/docs/05-frontend-web.md` (§3.4, §3.8, §3.9, §4, §5.1 filas 13 y 15, §5.2), `npf-doc-technical-design/docs/09-glosario.md` y contratos vivos en `npf-svc-core-manager/app/{api,auth,schemas,services,domain}.py`
> **Principios constitucionales aplicables**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A2]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q3]`, `[Q4]`

## Why

Aunque `npf-svc-core-manager` ya entrega el parseo estructurado de la Constitución (`metadata`, `principles`, `prohibitions`, `counts_by_category`, filtros `category`/`q`) y la creación de borradores de enmienda (`NPF-9.1`), en `npf-web-core-manager` la Constitución solo existe hoy como una sub-pestaña básica dentro de `/projects/:projectKey/changes` (`ProjectConstitutionView.tsx`) que renderiza Markdown plano:

1. No existe la ruta dedicada `/projects/:projectKey/constitution` (`constitution-view`) diseñada en Google Stitch (`node_14441852055242600100`).
2. No se aprovechan los filtros por categoría (`ALL`, `D`, `A`, `S`, `Q`, `PROHIBITIONS`) ni la búsqueda de texto `q`, ni se exponen metadatos estructurados (`version`, `status`, `effective_date`, `precedence_hierarchy`, `language_convention`), `SHA-256` corto ni los contadores reales (`active_principles_count`, `prohibitions_count`, `counts_by_category`).
3. No existe la acción ni el diálogo `Proponer enmienda` conectado a `POST /api/v1/projects/{project_ref}/constitution/amendments` con autorización *fail-closed* `ARCHITECT+` (`[S2]`) y bloqueo en proyectos `ARCHIVED`.

Implementar la vista dedicada fiel a `node_14441852055242600100`, preservando el principio de separación disco vs. BD (`[D3]`: lectura del índice verificado por `SHA-256` y enmienda como borrador `PENDING`/`NOT_CREATED` para materializar en disco con OpenSpec CLI), cierra la historia `NPF-29` sin modificar el backend ni el esquema SQL.

## What Changes

- **Alineación estricta con los contratos vivos de `npf-svc-core-manager` (`[D1]`, `[A3]`)**:
  - `GET /api/v1/projects/{project_ref}/constitution` (`VIEWER+`): parámetros opcionales `section`, `category` (`ALL` | `D` | `A` | `S` | `Q` | `PROHIBITIONS`; cualquier otro valor responde `422 VALIDATION_ERROR`) y `q`. Devuelve `ProjectConstitutionResponse` con `has_constitution`, `repository_id`, `repository_name`, `rel_path`, `source_sha256`, `synced_at`, `sections`, `content`, `metadata`, `principles`, `prohibitions`, `active_principles_count`, `prohibitions_count` y `counts_by_category` (los contadores y metadatos siempre son globales).
  - `POST /api/v1/projects/{project_ref}/constitution/amendments` (`ARCHITECT+`, `require_writable=True`): body `ConstitutionAmendmentCreateRequest` (`title`, `rationale`, `proposed_change`, `change_slug?`, `target_section?`, `target_principles?`, `story_ref?`). Responde `201 Created` con `ConstitutionAmendmentResponse` (`change_id`, `change_key`, `change_slug`, `change_ref`, `story_id`, `story_key`, `repository_id`, `repository_name`, `phase`, `sync_state`, `origin`, `proposal_draft_markdown`, `openspec_command`, `created_at`).
  - Errores mapeados de forma sanitizada (`[S1]`): `403 FORBIDDEN`, `404 STORY_NOT_FOUND`, `404 CONSTITUTION_SECTION_NOT_FOUND`, `409 PROJECT_ARCHIVED_READ_ONLY`, `409 CONSTITUTION_REPOSITORY_NOT_CONFIGURED`, `409 CHANGE_ALREADY_EXISTS`, `422 VALIDATION_ERROR`.
  - No se modifica `npf-svc-core-manager` ni el esquema de base de datos.
- **Capa de tipos, servicios HTTP y hooks TanStack Query (`[A1]`)**:
  - Ampliar `src/types/index.ts` con `ConstitutionCategory`, `ConstitutionCategoryFilter`, `ConstitutionMetadataResponse`, `ConstitutionPrincipleResponse`, `ConstitutionProhibitionResponse`, `GetProjectConstitutionParams`, `ConstitutionAmendmentCreateRequest` y `ConstitutionAmendmentResponse`, extendiendo `ProjectConstitutionResponse` con los campos opcionales reales (`metadata`, `principles`, `prohibitions`, `active_principles_count`, `prohibitions_count`, `counts_by_category`) sin romper `ProjectConstitutionView.tsx`.
  - Ampliar `src/services/projectsService.ts`: extender `getProjectConstitution(projectRef, paramsOrSection?)` (soportando `category`, `q`, `section`, omitiendo vacíos/`category='ALL'` y usando `encodeURIComponent(projectRef)`) y añadir `createConstitutionAmendment(projectRef, payload)`.
  - Crear `src/hooks/useProjectConstitutionQuery.ts` con `useProjectConstitutionQuery(projectKey, params)` (reutilizando la clave base `['project_constitution', projectKey]` ya invalidada por `RealtimeEventsContext` en `openspec.sync.completed` y `useRealtimeRefetchInterval(15000)`) y `useCreateConstitutionAmendmentMutation(projectKey)` (invalidando `['changes', projectKey]`, `['project_dashboard', projectKey]`, `['projects']`, `['projects_summary']`, y `['stories', projectKey]` / `['story']` cuando se envíe `story_ref`).
- **Módulo `src/modules/constitution/` fiel a `node_14441852055242600100` (`[A4]`)**:
  - `constitutionFormatters.ts`: helpers puros para categorías/etiquetas, slug de ancla por sección, extracción segura de la sección `Gobernanza` desde `content`, validación/normalización cliente de `change_slug` y `target_principles`, mapeo sanitizado de errores (`[S1]`) y reutilización de `canReviewArtifactsForProject` (`src/modules/changes/changeFormatters.ts`) y `formatShortSha` (`src/modules/notifications/notificationUtils.ts`).
  - `ConstitutionView.tsx`: ruta dedicada `/projects/:projectKey/constitution` (`constitution-view`) con:
    - Cabecera de contexto (`constitution-header`) con regreso al Cockpit, clave del proyecto, `<h1>Constitución del Proyecto</h1>`, metadatos cortos (repo/ruta, versión, `SHA-256` corto, última sincronización), control segmentado (`Catálogo de Changes`, `Mapa de Repositorios`, `Constitución`) y conmutador **`Estructurada | Markdown`** (raw con botón `Copiar`).
    - Banner de solo lectura (`constitution-readonly-banner`) cuando el proyecto está `ARCHIVED`, el perfil/proyecto está cargando o en error, o el usuario no es `ARCHITECT+` / `is_system_admin` (`[S2]`).
    - Franja superior de 3 bloques (`constitution-metadata-strip`): *Jerarquía de Precedencia*, *Uso en Changes* y *Convención de Idioma* alimentados por `metadata` real (sin textos de `proyecto-12nt`).
    - Layout de 2 columnas (`lg:grid-cols-12`):
      - Sidebar izquierda (`constitution-sidebar`): tarjeta de gobernanza (`constitution-status-card`) con versión, estado, KPIs globales (`active_principles_count`, `prohibitions_count`), fecha efectiva, repo fuente, `SHA-256` corto + copiar, última sincronización, botón **`Proponer enmienda`** (visible solo para `ARCHITECT+` *fail-closed*; deshabilitado si `ARCHIVED`, si `projectQuery` está cargando/en error o si no hay repositorio de constitución configurado) y confirmación persistente `constitution-amendment-feedback` (con `change_ref`, `openspec_command` copiable, vista/copia de `proposal_draft_markdown` y enlace a `/projects/:projectKey/changes/:ref`); más índice navegable de capítulos (`constitution-sections-nav`) derivado de `data.sections`.
      - Columna principal (`lg:col-span-8`): barra de filtros (`constitution-filter-toolbar`) con buscador `q` (*debounce* `250 ms`), pills `Todos` (`ALL`), `Dominio [D]` (`D`), `Arquitectura [A]` (`A`), `Seguridad [S]` (`S`), `Calidad [Q]` (`Q`), `Prohibiciones` (`PROHIBITIONS`) con contadores reales de `counts_by_category`, y `Limpiar filtros`; listado estructurado (`constitution-rules-list`) con tarjetas `constitution-principle-card`, `constitution-prohibitions-section`/`constitution-prohibition-card` (chips de referencias `[D*]`, `[A*]`, `[S*]`, `[Q*]`), sección `Gobernanza` real si está presente en `content` cuando no hay filtros activos, o vista `Markdown` raw (`<pre>` monospace con `Copiar`).
    - Estados explícitos `constitution-loading-state`, `constitution-empty-state` (global: repo vinculado sin `CONSTITUTION.md` vs sin repo configurado, con acceso a `/projects/:projectKey/repositories`), `constitution-filtered-empty-state` (con `Limpiar filtros`) y `constitution-error-state` con botón `Reintentar`.
  - `ProposeAmendmentDialog.tsx` (`propose-amendment-dialog`): reutiliza `Dialog` (`src/components/ui/dialog.tsx`) con validación alineada al contrato Pydantic (`title`, `rationale`, `proposed_change`, `change_slug?`, `target_section?`, `target_principles?`, `story_ref?`), error sanitizado inline (`propose-amendment-error`, sin cerrar el diálogo) y limpieza de estado al cerrar/enviar.
- **Ruteo y navegación cruzada**:
  - Registrar la ruta protegida `/projects/:projectKey/constitution` bajo `RequireAuth` en `src/App.tsx`.
  - Actualizar el enlace `Constitución` en `src/modules/projects/RepositoriesMapView.tsx` (actualmente apunta a `/projects/:projectKey/changes`) para navegar a `/projects/:projectKey/constitution`.
  - Añadir botón/enlace `Constitución` en `cockpit-header` (`src/modules/projects/ProjectOperationsDashboard.tsx`).
  - Preservar la sub-pestaña `Constitución` en `src/modules/changes/ChangesCatalogView.tsx` y añadir un enlace `"Abrir vista dedicada"` en `src/modules/projects/ProjectConstitutionView.tsx` hacia `/projects/:projectKey/constitution` para no romper flujos existentes (`[A3]`).
- **Documentación y declaración explícita de divergencias `[A4](d)`**:
  - Sin ediciones remotas HTML en Google Stitch (`DESIGN_V2` rechaza `edit_screens` y CLI sin autenticar). Todas las divergencias guiadas por contrato y contenedores `data-container` adicionales se declaran explícitamente en `design.md`, y se incluye tarea para actualizar `npf-doc-technical-design/docs/05-frontend-web.md` (§3.8, §4, §5.1 filas 13 y 15, §5.2).
- **Pruebas automatizadas (`[Q3]`, `[Q4]`)**:
  - Vitest + React Testing Library cubriendo `projectsService` (filtros de constitución y creación de enmienda), `constitutionFormatters`, `ProposeAmendmentDialog` y `ConstitutionView` (metadata/SHA/sync, filtros por categoría y búsqueda `q`, toggle `Estructurada | Markdown`, RBAC `VIEWER`/`DEVELOPER`/`ARCHITECT`/`OWNER`/`is_system_admin`/perfil en error, bloqueo `ARCHIVED`, estados `loading`/`empty` global y filtrado/`error` con `Reintentar`).

### Alcance Diferido / No-Objetivos

- **Cambios en `npf-svc-core-manager`, `npf-watcher` o base de datos**: todos los contratos existen desde `NPF-9.1`.
- **Edición remota HTML en Google Stitch (`stitch:edit_screens` / `stitch:update_screen`)**: explícitamente excluida; se mantiene trazabilidad vía `[A4](d)` en `design.md` y `05-frontend-web.md`.
- **Edición inline de `CONSTITUTION.md` o escritura directa en disco desde web**: prohibida por `[D3]` y `[A2]`; las enmiendas crean un borrador `Change` en `PENDING`/`NOT_CREATED` para materializar con OpenSpec CLI y sincronizar vía `npf-watcher`.
- **Designación de `constitution_repository_id`**: permanece en `ProjectRepositoryMatrix` / `/projects/:projectKey/changes` (`PUT /api/v1/projects/{ref}/constitution-repository`), enlazada desde el estado vacío de la vista.

## Capabilities

### New Capabilities
- `project-constitution-ui`: Vista dedicada `/projects/:projectKey/constitution` (`constitution-view`) alineada con Stitch `node_14441852055242600100`, con encabezado de versión/SHA-256 corto/repositorio/última sincronización, metadatos estructurados, filtros server-side por categoría (`ALL`, `D`, `A`, `S`, `Q`, `PROHIBITIONS`) y búsqueda `q`, toggle `Estructurada | Markdown`, diálogo `Proponer enmienda` con RBAC *fail-closed* `ARCHITECT+` y bloqueo `ARCHIVED`, estados `loading`/`empty`/`error` con `Reintentar` y trazabilidad `data-container` en `kebab-case`.

## Impact

- **`npf-web-core-manager`**:
  - Nuevos: `src/hooks/useProjectConstitutionQuery.ts`, `src/modules/constitution/constitutionFormatters.ts`, `src/modules/constitution/ProposeAmendmentDialog.tsx`, `src/modules/constitution/ConstitutionView.tsx`, y pruebas en `src/services/__tests__/projectsServiceConstitution.test.ts`, `src/modules/constitution/__tests__/ConstitutionView.test.tsx` y `src/modules/constitution/__tests__/ProposeAmendmentDialog.test.tsx`.
  - Modificados: `src/types/index.ts`, `src/services/projectsService.ts`, `src/App.tsx`, `src/modules/projects/RepositoriesMapView.tsx`, `src/modules/projects/ProjectOperationsDashboard.tsx` y `src/modules/projects/ProjectConstitutionView.tsx`.
- **`npf-doc-technical-design`**: actualización de `docs/05-frontend-web.md` (§3.8, §4, §5.1 filas 13 y 15, §5.2).
- **`npf-svc-core-manager`, `npf-watcher` y Google Stitch**: sin modificaciones.
