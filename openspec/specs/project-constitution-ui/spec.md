# project-constitution-ui Specification

## Purpose

TBD - created by archiving change npf-web-core-manager-npf-29-1. Update Purpose after archive.

## Requirements

### Requirement: Vista dedicada de Constitución con metadatos estructurados y toggle Markdown
La aplicación SHALL exponer la ruta protegida `/projects/:projectKey/constitution` (`data-container="constitution-view"`) alineada con Google Stitch `node_14441852055242600100`, consumiendo `GET /api/v1/projects/{projectRef}/constitution` para mostrar versión, `SHA-256` corto, repositorio origen, última sincronización, jerarquía, idioma, principios estructurados y prohibiciones, con conmutador entre vista estructurada y Markdown raw (`[D1]`, `[D3]`, `[A4]`).

#### Scenario: Renderizado estructurado de encabezado, metadatos, principios y prohibiciones
- **GIVEN** un usuario autenticado con rol `VIEWER` o superior en el proyecto `NPF` con `CONSTITUTION.md` indexado (`has_constitution: true`)
- **WHEN** navega a `/projects/NPF/constitution`
- **THEN** la vista solicita `GET /api/v1/projects/NPF/constitution`
- **AND** muestra en `constitution-header` y `constitution-status-card` la versión (`metadata.version`), estado (`metadata.status`), `SHA-256` corto de 12 caracteres (`source_sha256`), repositorio origen (`repository_name` y `rel_path`), fecha efectiva (`metadata.effective_date`), última sincronización (`synced_at`), `active_principles_count` y `prohibitions_count`
- **AND** renderiza `constitution-metadata-strip` con `metadata.precedence_hierarchy`, la guía de uso en Changes y `metadata.language_convention` (sin textos de ejemplo de `proyecto-12nt`)
- **AND** agrupa los principios (`principles`) en tarjetas `constitution-principle-card` por `section`, renderiza las prohibiciones (`prohibitions`) en `constitution-prohibition-card` con sus chips `references`, y construye `constitution-sections-nav` desde `sections`

#### Scenario: Alternancia entre vista Estructurada y Markdown raw con copiado
- **GIVEN** la Constitución de `NPF` está cargada con contenido `content`
- **WHEN** el usuario activa la opción `Markdown` en el conmutador de vista de `constitution-header`
- **THEN** se muestra el texto Markdown sin procesar (`content`) en un bloque monospace `<pre>` (`data-container="constitution-raw-markdown"`) junto con la acción `Copiar`
- **WHEN** vuelve a seleccionar `Estructurada`
- **THEN** se restaura la vista estructurada conservando los filtros activos

#### Scenario: Constitución indexada sin entradas parseadas por formato personalizado
- **GIVEN** `GET /api/v1/projects/NPF/constitution` devuelve `has_constitution: true`, `content` no vacío, `principles: []` y `prohibitions: []` sin filtros activos
- **WHEN** se renderiza la vista en modo `Estructurada`
- **THEN** se muestra un aviso informativo junto con el contenido renderizado mediante `SafeMarkdownContent` para que el usuario pueda leer el documento completo

### Requirement: Filtros server-side por categoría y buscador de texto
La vista `/projects/:projectKey/constitution` SHALL ofrecer filtrado por categoría (`ALL`, `D`, `A`, `S`, `Q`, `PROHIBITIONS`) y buscador de texto `q` con debounce de `250 ms` contra `GET /api/v1/projects/{projectRef}/constitution`, preservando contadores globales (`[D1]`, `[A3]`, `[A4]`).

#### Scenario: Filtrado por categoría y término de búsqueda
- **GIVEN** la Constitución del proyecto `NPF` está cargada
- **WHEN** el usuario selecciona `Arquitectura [A]` en `constitution-filter-toolbar` y escribe `"Stitch"` en el buscador
- **THEN** tras un debounce de `250 ms`, el cliente solicita `GET /api/v1/projects/NPF/constitution?category=A&q=Stitch`
- **AND** mantiene los contadores globales en los KPIs y en los chips de categoría desde `counts_by_category`, `active_principles_count` y `prohibitions_count`
- **AND** renderiza únicamente los principios/prohibiciones devueltos por el backend

#### Scenario: Omisión de parámetros vacíos y categoría ALL
- **GIVEN** el usuario selecciona `Todos` y deja el buscador vacío o con solo espacios
- **WHEN** se realiza la consulta de Constitución
- **THEN** `projectsService.getProjectConstitution` llama a `GET /api/v1/projects/NPF/constitution` sin query params `category` ni `q`
- **AND** solo se aceptan y envían las categorías válidas del backend (`D`, `A`, `S`, `Q`, `PROHIBITIONS`) para evitar errores `422`

### Requirement: Propuesta de enmienda constitucional con RBAC fail-closed y bloqueo de proyectos archivados
La acción y diálogo `Proponer enmienda` (`propose-amendment-dialog`) SHALL estar conectada a `POST /api/v1/projects/{projectRef}/constitution/amendments`, permanecer visible y habilitada únicamente para usuarios `ARCHITECT+` / `OWNER` / `is_system_admin` sobre proyectos no archivados con repositorio de constitución configurado, y crear un borrador sin escribir directamente en disco ni en BD artefactos OpenSpec (`[D2]`, `[D3]`, `[S1]`, `[S2]`).

#### Scenario: Ocultamiento fail-closed para VIEWER, DEVELOPER o perfil no verificable
- **GIVEN** el usuario autenticado tiene rol `VIEWER` o `DEVELOPER` en `NPF` (sin `is_system_admin`), o `GET /api/v1/users/me` está cargando o falló
- **WHEN** visualiza `/projects/NPF/constitution`
- **THEN** el botón `Proponer enmienda` NO se renderiza en `constitution-status-card`
- **AND** se muestra `constitution-readonly-banner` indicando el motivo de solo lectura

#### Scenario: Bloqueo en proyecto ARCHIVED o sin repositorio de constitución configurado
- **GIVEN** el usuario tiene rol `ARCHITECT`, `OWNER` o `is_system_admin` en un proyecto con `status === 'ARCHIVED'` (o sin `repository_id` / `constitution_repository_id`, o mientras `GET /api/v1/projects/NPF` está cargando/en error)
- **WHEN** visualiza `/projects/NPF/constitution`
- **THEN** el botón `Proponer enmienda` permanece deshabilitado y no abre el diálogo ni emite peticiones `POST`
- **AND** se muestra `constitution-readonly-banner` (o aviso específico cuando falta el repositorio de constitución con enlace a `/projects/NPF/repositories`)

#### Scenario: Envío válido de propuesta de enmienda y confirmación con comando OpenSpec
- **GIVEN** un usuario `ARCHITECT` (o `OWNER` / `is_system_admin`) en un proyecto `ACTIVE` con repositorio de constitución configurado
- **WHEN** abre `Proponer enmienda`, completa `title`, `rationale`, `proposed_change` y campos opcionales válidos (`change_slug`, `target_section`, `target_principles`, `story_ref`), y pulsa `Crear borrador de enmienda`
- **THEN** el cliente envía `POST /api/v1/projects/NPF/constitution/amendments` omitiendo campos opcionales vacíos
- **AND** al recibir HTTP `201 Created`, cierra el diálogo, muestra `constitution-amendment-feedback` con `change_ref`, `repository_name`, estado `PENDING / NOT_CREATED`, `openspec_command` copiable, `proposal_draft_markdown` copiable y enlace hacia `/projects/NPF/changes/:ref` (URL-encoded)
- **AND** invalida las cachés `['changes', 'NPF']`, `['project_dashboard', 'NPF']`, `['projects']` y `['projects_summary']` (además de `['stories', 'NPF']` y `['story']` si se indicó `story_ref`)

#### Scenario: Validación cliente y errores sanitizados del backend en el diálogo de enmienda
- **GIVEN** el diálogo `propose-amendment-dialog` está abierto
- **WHEN** el usuario intenta enviar con `title` < 3 chars, `rationale` < 5 chars, `proposed_change` < 5 chars, un `change_slug` que no cumple `^[a-z0-9][a-z0-9-]{1,118}[a-z0-9]$`, o un código de principio inválido en `target_principles`
- **THEN** se bloquea el envío y se muestra un mensaje claro en `propose-amendment-error`
- **WHEN** el servidor responde `403 FORBIDDEN`, `404 STORY_NOT_FOUND`, `409 PROJECT_ARCHIVED_READ_ONLY`, `409 CONSTITUTION_REPOSITORY_NOT_CONFIGURED`, `409 CHANGE_ALREADY_EXISTS`, `422 VALIDATION_ERROR` o error de red
- **THEN** el diálogo permanece abierto y `propose-amendment-error` muestra un mensaje sanitizado en español sin exponer tokens, trazas ni payloads (`[S1]`)

### Requirement: Estados loading, empty, filtered empty y error con Reintentar y navegación integrada
La vista `/projects/:projectKey/constitution` SHALL implementar estados `loading`, `empty` (global sin Constitución indexada vs. filtrado sin coincidencias) y `error` con botón `Reintentar`, y mantener navegación coherente desde Cockpit, Mapa de Repositorios y la sub-pestaña de Changes (`[A3]`, `[A4]`, `[S1]`).

#### Scenario: Estado loading conservando cabecera de navegación
- **GIVEN** `GET /api/v1/projects/NPF/constitution` está en curso
- **WHEN** se renderiza `/projects/NPF/constitution`
- **THEN** se conserva `constitution-header` y se muestra `constitution-loading-state` con esqueletos

#### Scenario: Estado empty global y estado empty filtrado
- **GIVEN** `GET /api/v1/projects/NPF/constitution` responde `has_constitution: false`
- **THEN** se muestra `constitution-empty-state` distinguiendo si ya existe un `repository_name` vinculado pendiente de sincronizar o si aún no se vincula `<projectKey>-doc-constitution`, con enlace `Ir al Mapa de Repositorios` (`/projects/NPF/repositories`)
- **GIVEN** `has_constitution: true` pero una combinación activa de `category`/`q` devuelve `principles: []` y `prohibitions: []`
- **THEN** se muestra `constitution-filtered-empty-state` con el botón `Limpiar filtros` que restablece `category='ALL'` y `q=''`

#### Scenario: Estado error con Reintentar y navegación cruzada
- **GIVEN** `GET /api/v1/projects/NPF/constitution` falla por error HTTP o de red
- **THEN** se muestra `constitution-error-state` con mensaje sanitizado (sin IPs fijas ni trazas) y el botón `Reintentar` que relanza la consulta
- **AND** los enlaces `Constitución` en `RepositoriesMapView.tsx` y `cockpit-header` (`ProjectOperationsDashboard.tsx`), así como `"Abrir vista dedicada"` en `ProjectConstitutionView.tsx`, apuntan a `/projects/:projectKey/constitution` (URL-encoded)
