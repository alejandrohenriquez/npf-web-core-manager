# Technical Design — `NPF-29.1` (`npf-web-core-manager`)

> **Historia**: `NPF-29` | **Change**: `NPF-29.1`
> **Constitución aplicable**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A2]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q3]`, `[Q4]`
> **Stitch canónico**: `projects/17060361252442863318` (`DESIGN_V2`) — pantalla `node_14441852055242600100` (*Constitución del Proyecto - OD*)

---

## 1. Arquitectura y Flujo de Datos

```mermaid
flowchart LR
    ROUTER["App.tsx\n/projects/:projectKey/constitution"] --> VIEW["ConstitutionView.tsx\n(constitution-view)"]
    VIEW --> Q_CONST["useProjectConstitutionQuery\n['project_constitution', projectKey, filters]"]
    VIEW --> Q_PROJ["useQuery(['project', projectKey])"]
    VIEW --> Q_ME["useUserProfileQuery\n['users', 'me']"]
    VIEW --> MUT["useCreateConstitutionAmendmentMutation"]
    VIEW --> DLG["ProposeAmendmentDialog\n(propose-amendment-dialog)"]
    DLG --> MUT
    Q_CONST --> SVC["projectsService.getProjectConstitution"]
    MUT --> SVC_POST["projectsService.createConstitutionAmendment"]
    SVC --> API_GET["GET /api/v1/projects/{ref}/constitution"]
    SVC_POST --> API_POST["POST /api/v1/projects/{ref}/constitution/amendments"]
    SSE["RealtimeEventsContext\n(openspec.sync.completed)"] -.->|"invalida ['project_constitution', projectKey]"| Q_CONST
```

- **Separación de fuentes de verdad (`[D3]`)**: `CONSTITUTION.md` en disco (indexado por `npf-watcher` y verificado con `source_sha256`) es la única fuente de verdad del contenido normativo. El diálogo `Proponer enmienda` crea únicamente un borrador `Change` en PostgreSQL (`origin='NATIVE'`, `phase='PENDING'`, `sync_state='NOT_CREATED'`) y devuelve `openspec_command` + `proposal_draft_markdown` para que el equipo/agente materialice los archivos localmente en `<constitution_repo>/openspec/changes/<slug>/`.
- **Reutilización mínima (`[A3]`)**:
  - `canReviewArtifactsForProject` desde `src/modules/changes/changeFormatters.ts` (evita duplicar la lógica `ADMIN | OWNER | ARCHITECT`).
  - `formatShortSha` desde `src/modules/notifications/notificationUtils.ts`.
  - `SafeMarkdownContent` desde `src/modules/openspec/SafeMarkdownContent.tsx` para renderizar descripciones/cuerpo Markdown de forma segura sin HTML crudo.
  - `Dialog`, `Button`, `Badge`, `Card`, `Input` desde `src/components/ui/`.
  - `useUserProfileQuery` y `useRealtimeRefetchInterval`.

---

## 2. Contratos Exactos Verificados en `npf-svc-core-manager`

### 2.1. `GET /api/v1/projects/{project_ref}/constitution` (`app/api.py:1001`)
- **Auth**: `require_project_role("VIEWER")` (`401`, `403 FORBIDDEN`).
- **Query params**:
  - `section?: string` (`404 CONSTITUTION_SECTION_NOT_FOUND` si no existe).
  - `category?: string` — enum normalizado en `domain.py:1119`: `ALL | D | A | S | Q | PROHIBITIONS` (cualquier otro valor -> `422 VALIDATION_ERROR`). En web se omite cuando es `ALL`.
  - `q?: string` — búsqueda case-insensitive sobre `id`, `title`, `description`, `section` (principios) y `id`, `text`, `references` (prohibiciones). En web se omite si `q.trim() === ''`.
- **Response (`ProjectConstitutionResponse`, `app/schemas.py:263`)**:
  - `project_key: string`
  - `has_constitution: boolean`
  - `repository_id: string | null`
  - `repository_name: string | null`
  - `rel_path: string | null` (ej. `"CONSTITUTION.md"`)
  - `source_sha256: string | null`
  - `synced_at: string | null` (ISO-8601 UTC)
  - `sections: string[]`
  - `content: string | null` (Markdown completo o sección filtrada)
  - `metadata: { version: string | null, status: string | null, effective_date: string | null, precedence_hierarchy: string[], language_convention: string | null } | null`
  - `principles: Array<{ id: string, category: 'D' | 'A' | 'S' | 'Q', title: string, description: string, section: string, status: string, raw_markdown: string }>`
  - `prohibitions: Array<{ id: string, index: number, text: string, references: string[], raw_markdown: string }>`
  - `active_principles_count: number` (global, no filtrado)
  - `prohibitions_count: number` (global, no filtrado)
  - `counts_by_category: Record<'D' | 'A' | 'S' | 'Q' | 'PROHIBITIONS', number>` (global, no filtrado)
- **Comportamiento cuando `has_constitution === false`**: `repository_id` y `repository_name` pueden venir poblados (repo designado sin `CONSTITUTION.md` sincronizado) o en `null` (sin repo designado). `rel_path`, `source_sha256`, `synced_at`, `content`, `metadata` son `null`; listas vacías y contadores en `0`.

### 2.2. `POST /api/v1/projects/{project_ref}/constitution/amendments` (`app/api.py:1027`)
- **Auth**: `require_project_role("ARCHITECT", require_writable=True)` (`401`, `403 FORBIDDEN`, `409 PROJECT_ARCHIVED_READ_ONLY`).
- **Status éxito**: `201 Created`.
- **Request (`ConstitutionAmendmentCreateRequest`, `app/schemas.py:283`)**:
  - `title: string` (obligatorio, trimmed, `3..150` chars)
  - `rationale: string` (obligatorio, trimmed, `5..4000` chars)
  - `proposed_change: string` (obligatorio, trimmed, `5..8000` chars)
  - `change_slug?: string | null` (opcional, max `120`, `^[a-z0-9][a-z0-9-]{1,118}[a-z0-9]$`)
  - `target_section?: string | null` (opcional, max `180`)
  - `target_principles?: string[]` (opcional; el backend normaliza con `normalize_cited_principles` usando `^[A-Z][A-Z0-9_-]{0,19}$` y **descarta silenciosamente** códigos inválidos — por ello el diálogo web valida los códigos en cliente antes de enviar)
  - `story_ref?: string | null` (opcional; si se indica y no pertenece al proyecto -> `404 STORY_NOT_FOUND`)
- **Response (`ConstitutionAmendmentResponse`, `app/schemas.py:322`)**:
  - `change_id`, `change_key`, `change_slug`, `change_ref`, `story_id`, `story_key`, `repository_id`, `repository_name`, `phase`, `sync_state`, `origin`, `proposal_draft_markdown`, `openspec_command`, `created_at`.
  - Nota contractual: `build_amendment_openspec_command` devuelve `openspec new change "<slug>"` sin anteponer `cd <repo>`; la UI lo muestra literal con etiqueta del repositorio destino (`result.repository_name`).
  - `resolve_change` acepta `change_id`, `change_key` y `<repo_name>:<change_slug>`, por lo que `/projects/${encodeURIComponent(projectKey)}/changes/${encodeURIComponent(result.change_ref)}` resuelve de forma directa.
- **Errores conocidos**:
  - `403 FORBIDDEN`: sin rol `ARCHITECT+`.
  - `404 STORY_NOT_FOUND`: `story_ref` no encontrado en el proyecto.
  - `409 PROJECT_ARCHIVED_READ_ONLY`: proyecto archivado en solo lectura.
  - `409 CONSTITUTION_REPOSITORY_NOT_CONFIGURED`: proyecto sin `constitution_repository_id`.
  - `409 CHANGE_ALREADY_EXISTS`: slug duplicado en el repositorio de constitución.
  - `422 VALIDATION_ERROR`: validación Pydantic/slug.

---

## 3. Diseño de Componentes, Hooks y RBAC *Fail-Closed*

### 3.1. Tipos (`src/types/index.ts`)
- Mantener compatibilidad total con `ProjectConstitutionView.tsx` dejando opcionales los nuevos campos en `ProjectConstitutionResponse` (`metadata?`, `principles?`, `prohibitions?`, `active_principles_count?`, `prohibitions_count?`, `counts_by_category?`).
- Añadir `ConstitutionPrincipleCategory`, `ConstitutionCategoryFilter`, `ConstitutionMetadataResponse`, `ConstitutionPrincipleResponse`, `ConstitutionProhibitionResponse`, `GetProjectConstitutionParams`, `ConstitutionAmendmentCreateRequest`, `ConstitutionAmendmentResponse`.

### 3.2. Servicio (`src/services/projectsService.ts`)
- `getProjectConstitution(projectRef: string, paramsOrSection?: string | GetProjectConstitutionParams)`:
  - Mantiene compatibilidad si recibe un `string` (lo trata como `{ section }`).
  - Usa `encodeURIComponent(projectRef)`.
  - Construye query con `URLSearchParams`: incluye `section`, `category` (solo si `category !== 'ALL'`), `q` (solo si `q.trim() !== ''`).
- `createConstitutionAmendment(projectRef: string, payload: ConstitutionAmendmentCreateRequest)`:
  - `POST projects/${encodeURIComponent(projectRef)}/constitution/amendments` con JSON sin propiedades opcionales vacías.

### 3.3. Hooks (`src/hooks/useProjectConstitutionQuery.ts`)
- `useProjectConstitutionQuery(projectKey?: string, params?: GetProjectConstitutionParams)`:
  - `queryKey`: `['project_constitution', projectKey, { category: normCat, q: normQ }]` (la clave prefijo `['project_constitution', projectKey]` coincide exactamente con la invalidación existente en `RealtimeEventsContext.tsx:61` ante `openspec.sync.completed`).
  - `refetchInterval`: `useRealtimeRefetchInterval(15000)`.
- `useCreateConstitutionAmendmentMutation(projectKey: string)`:
  - En `onSuccess(_data, variables)`: invalida `['changes', projectKey]`, `['project_dashboard', projectKey]`, `['projects']`, `['projects_summary']`, y si `variables.story_ref` está definido invalida además `['stories', projectKey]` y `['story']`.

### 3.4. Helpers (`src/modules/constitution/constitutionFormatters.ts`)
- Constantes y etiquetas para las categorías (`ALL`, `D`, `A`, `S`, `Q`, `PROHIBITIONS`) y estilos badge.
- `slugifySectionAnchor(section: string): string` (idempotente para enlazar `constitution-sections-nav` con cada `<section id="...">`).
- `extractGovernanceSectionMarkdown(content?: string | null): string | null` (extrae únicamente el contenido real de la sección H2 `Gobernanza` cuando `category === 'ALL'` y `!q`, devolviendo `null` si no existe).
- `getConstitutionStatusMeta(status?: string | null)` (`ACTIVE` -> `Vigente`, `DRAFT` -> `Borrador`, etc.).
- `parseTargetPrinciplesInput(raw: string): { codes: string[]; invalid: string[] }` (separa por comas/espacios, quita `[]`, upper-case, deduplica preservando orden, valida contra `/^[A-Z][A-Z0-9_-]{0,19}$/`).
- `validateAmendmentSlug(raw: string): string | null` (valida `/^[a-z0-9][a-z0-9-]{1,118}[a-z0-9]$/`).
- `mapConstitutionLoadError(error: unknown): string` y `mapConstitutionAmendmentError(error: unknown): { message: string; showRepositoriesLink: boolean }` (mensajes sanitizados `[S1]`).
- `formatSyncedTimestamp(iso?: string | null): string`.
- Reutiliza `canReviewArtifactsForProject` de `../changes/changeFormatters`.

### 3.5. Política RBAC *Fail-Closed* en `ConstitutionView.tsx` (`[S2]`)
| Estado | Botón `Proponer enmienda` | Banner `constitution-readonly-banner` |
| :--- | :--- | :--- |
| `profileQuery.isLoading` | **Oculto** | *"Verificando permisos del usuario..."* |
| `profileQuery.isError` | **Oculto** | *"No se pudieron verificar tus permisos (modo solo lectura por seguridad)."* |
| `!canReviewArtifactsForProject(...)` (`VIEWER`, `DEVELOPER`, sin membresía) | **Oculto** | *"Modo solo lectura: se requiere rol ARCHITECT, OWNER o administrador del sistema para proponer enmiendas."* |
| `ARCHITECT+` y `projectQuery.isLoading` o `projectQuery.isError` | **Deshabilitado** | *"Verificando estado de escritura del proyecto..."* / *"No se pudo verificar si el proyecto está archivado (solo lectura por seguridad)."* |
| `ARCHITECT+` y `project.status === 'ARCHIVED'` | **Deshabilitado** | *"Proyecto archivado en modo solo lectura: no se admiten propuestas de enmienda."* |
| `ARCHITECT+`, proyecto escribible, sin repo de constitución (`!data?.repository_id && !project?.constitution_repository_id`) | **Deshabilitado** | Aviso inline en `constitution-status-card` con enlace a `/projects/:projectKey/repositories` |
| `ARCHITECT+`, proyecto escribible y con repo de constitución | **Visible y habilitado** | No se muestra |

### 3.6. Navegación y Compatibilidad
- `src/App.tsx`: añade `<Route path="/projects/:projectKey/constitution" element={<ConstitutionRouteView />} />` dentro de `<RequireAuth>`.
- `src/modules/projects/RepositoriesMapView.tsx`: cambia el enlace `Constitución` (línea 271) de `/projects/${encodedProjectKey}/changes` a `/projects/${encodedProjectKey}/constitution`.
- `src/modules/projects/ProjectOperationsDashboard.tsx`: añade enlace `Constitución` en `cockpit-header` hacia `/projects/${encodeURIComponent(projectKey)}/constitution`.
- `src/modules/projects/ProjectConstitutionView.tsx`: conserva intacta la sub-pestaña de `ChangesCatalogView.tsx` y agrega un botón/enlace `"Abrir vista dedicada"` hacia `/projects/${encodeURIComponent(projectKey)}/constitution`.

---

## 4. Trazabilidad Stitch y Divergencias Declaradas (`[A4](d)`)

- **Proyecto Stitch canónico**: `projects/17060361252442863318` (`DESIGN_V2`, sin edición remota HTML en Stitch).
- **Pantalla vinculada**: `node_14441852055242600100` (*Constitución del Proyecto - OD*).
- **Motivo de no edición remota**: `DESIGN_V2` rechaza `stitch:edit_screens`, el CLI de Stitch no está autenticado y las cargas base64 grandes vía `update_screen` arriesgan truncamiento; por ello, conforme a la Constitución `[A4](d)`, se declaran todas las divergencias guiadas por contrato aquí y se actualizan en `npf-doc-technical-design/docs/05-frontend-web.md`.

### 4.1. Divergencias Declaradas vs. Mockup `node_14441852055242600100`
| # | Aspecto en Stitch (`node_14441852055242600100`) | Implementación React (`npf-web-core-manager`) | Justificación |
| :-: | :--- | :--- | :--- |
| 1 | `Header` estático con `192.168.31.30:8010`, `CORE MANAGER v1.4.0`, switcher `OD`/`P12NT`, badge `3`, avatar `AT` y drawer móvil fijo | `Header.tsx` vivo de la SPA sin IP fija ni datos hardcodeados | `[S1]`, `[D1]`, consistencia transversal |
| 2 | Textos y contadores estáticos de `proyecto-12nt` (`P12NT`, `SRS-12NT`, `27`, `9`, `D1–D8`, `A1–A9`, `S1–S5`, `Q1–Q5`, `p12nt-doc-constitution`, `2026-11-25`) | Datos reales devueltos por `GET /api/v1/projects/{ref}/constitution` (`metadata`, `principles`, `prohibitions`, `counts_by_category`, `sections`, `source_sha256`, `synced_at`) | `[D1]`, contrato `NPF-9.1` |
| 3 | Sin metadatos de `SHA-256` corto ni `Última sincronización` en tarjeta de gobernanza | Muestra `SHA-256` corto (12 chars + copiar) y `Última sincronización` formateada | Requerimiento `NPF-29` (`[D3]`) |
| 4 | Sin conmutador a Markdown raw | Añade toggle **`Estructurada \| Markdown`** (raw `<pre>` monospace con `Copiar`) en `constitution-header` | Requerimiento `NPF-29` |
| 5 | Botón `Proponer enmienda` simulado con toast `#amendment-toast` (`p12nt-doc-constitution`) | Abre `propose-amendment-dialog` conectado a `POST /api/v1/projects/{ref}/constitution/amendments`, con RBAC *fail-closed* `ARCHITECT+`, bloqueo `ARCHIVED` y banner `constitution-amendment-feedback` real | Requerimiento `NPF-29`, `[D2]`, `[D3]`, `[S2]` |
| 6 | Sin estados explícitos de carga, vacío global, vacío filtrado ni error con `Reintentar` | Implementa `constitution-loading-state`, `constitution-empty-state`, `constitution-filtered-empty-state` (con `Limpiar filtros`), `constitution-error-state` (`Reintentar`) y `constitution-readonly-banner` | `05-frontend-web.md` §3.9, `NPF-29` |
| 7 | `Material Symbols Outlined` y tokens MD3 (`surface-container-*`, `primary-fixed`, `on-surface`) | `lucide-react` y tokens Tailwind de la SPA (`slate-*`, `indigo-*`, `emerald-*`, `amber-*`, `red-*`, `rose-*`) | Stack oficial (`05-frontend-web.md` §2) |
| 8 | Solo `data-container="constitution-view"` declarado en `<main>` del HTML Stitch | Contenedores `kebab-case` granulares adicionales detallados en §4.2 | Trazabilidad y pruebas Vitest (`[A4](c)-(d)`) |

### 4.2. Inventario Completo de `data-container` (`kebab-case`)
- Base Stitch: `constitution-view`
- Adicionales en React (a reflejar en `05-frontend-web.md` §5.1 fila 15 y §5.2):
  - `constitution-header`
  - `constitution-readonly-banner`
  - `constitution-loading-state`
  - `constitution-empty-state`
  - `constitution-filtered-empty-state`
  - `constitution-error-state`
  - `constitution-metadata-strip`
  - `constitution-sidebar`
  - `constitution-status-card`
  - `constitution-amendment-feedback`
  - `constitution-sections-nav`
  - `constitution-filter-toolbar`
  - `constitution-raw-markdown`
  - `constitution-rules-list`
  - `constitution-principle-card`
  - `constitution-prohibitions-section`
  - `constitution-prohibition-card`
  - `propose-amendment-dialog`
  - `propose-amendment-error`

---

## 5. Estrategia de Pruebas (`[Q3]`, `[Q4]`)

- `src/services/__tests__/projectsServiceConstitution.test.ts`:
  - `getProjectConstitution` sin params, con `string` legacy (`section`), con `category='ALL'` (omitido), `category='A'`, `q` trimmed/vacío y encoding de `projectRef`.
  - `createConstitutionAmendment` (`POST` URL-encoded, omisión de opcionales vacíos, retorno `201`).
- `src/modules/constitution/__tests__/ProposeAmendmentDialog.test.tsx`:
  - Validación cliente (`title`, `rationale`, `proposed_change`, `change_slug`, códigos inválidos en `target_principles`).
  - Envío exitoso y limpieza al cerrar/confirmar.
  - Manejo sanitizado de `403`, `404 STORY_NOT_FOUND`, `409 PROJECT_ARCHIVED_READ_ONLY`, `409 CONSTITUTION_REPOSITORY_NOT_CONFIGURED`, `409 CHANGE_ALREADY_EXISTS`, `422` y error de red sin cerrar el diálogo.
- `src/modules/constitution/__tests__/ConstitutionView.test.tsx`:
  - Renderizado completo de metadata (`version`, `status`, `effective_date`, `precedence_hierarchy`, `language_convention`), `SHA-256` corto, `repository_name/rel_path`, `synced_at`, `counts_by_category`, principios, prohibiciones con referencias e índice de capítulos.
  - Filtros por categoría (`ALL`, `D`, `A`, `S`, `Q`, `PROHIBITIONS`) y buscador `q` con debounce `250 ms` manteniendo contadores globales.
  - Toggle `Estructurada | Markdown` raw con copia.
  - Fallback seguro cuando `has_constitution: true` sin entradas parseadas.
  - Flujo completo `Proponer enmienda` visible/habilitado para `ARCHITECT` / `OWNER` / `is_system_admin`, mostrando `constitution-amendment-feedback` con comando OpenSpec y enlace a `/projects/:projectKey/changes/:ref`.
  - RBAC *fail-closed*: oculto para `VIEWER`, `DEVELOPER`, perfil cargando o en error; deshabilitado para `ARCHITECT+` en proyecto `ARCHIVED` o sin repositorio de constitución configurado (o mientras `projectQuery` carga/falla).
  - Estados `loading`, `empty` global (con y sin `repository_name`), `empty` filtrado (`Limpiar filtros`) y `error` (`Reintentar`).
