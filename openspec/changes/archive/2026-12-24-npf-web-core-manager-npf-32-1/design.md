# Design — `npf-web-core-manager-npf-32-1` (`NPF-32.1`)

> **Historia padre**: `NPF-32`
> **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`)
> **Principios aplicados**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A2]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q3]`, `[Q4]`

---

## 1. Contexto y Auditoría de Código Vivo

### 1.1 Contratos verificados en `npf-svc-core-manager`

| Endpoint | Rol / Guardia | Entrada | Respuesta real | Notas de contrato |
| :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/projects/{project_ref}/changes` | `VIEWER` | `ungrouped`, `repository_name`, `origin`, `phase`, `q`, `limit` (`1..200`, default `50`), `offset` (`>=0`) | `PaginatedResponse[ChangeResponse]` (`items`, `total`, `limit`, `offset`) | `q` escapado en SQL (`escape_ilike_pattern`) sobre `change_slug`, `key`, `archived_folder`. Orden: `(created_at DESC, id DESC)`. |
| `POST /api/v1/projects/{project_ref}/changes/group-into-story` | `DEVELOPER`, `require_writable=True` | `GroupChangesIntoStoryRequest` (`change_ids` min 1, `title` min 1, `description?`, `acceptance_criteria?`, `priority`, `epic_ref?`, `external_refs`, `depends_on`) | `201 Created` `StoryResponse` | Atómico en una sola transacción. Errores: `404 CHANGE_NOT_FOUND`, `422 CROSS_PROJECT_CHANGE`, `409 CHANGE_ALREADY_GROUPED`, `409 PROJECT_ARCHIVED_READ_ONLY`, `403 FORBIDDEN`. |
| `POST /api/v1/stories/{story_ref}/changes/attach` | `DEVELOPER`, proyecto escribible | `{ change_ids: string[] }` | `ChangeResponse[]` | Vincula changes seleccionados a una historia existente. |
| `GET /api/v1/changes/{change_ref}` | `VIEWER` | `change_ref` (UUID, `NPF-N.M` o `repo:slug`) | `ChangeDetailResponse` | Incluye `story_key`, `story_title`, `epic_key`, `epic_title`, `cited_principles`, `specs_count`, `artifacts_review_summary`, `last_pulse_at`, `last_agent_name`, `openspec_version`, `artifacts[]`, `tasks[]`. |
| `POST /api/v1/changes/{change_ref}/artifacts/{artifact_id}/approve` | `ARCHITECT`, proyecto escribible | sin body | `ArtifactResponse` | Persiste `approved_by_user_id`, `approved_by`, `approved_at`, `approved_sha256`, limpia `requested_changes_*`, emite `StoryLog`, notificación y SSE `change.updated`. |
| `POST /api/v1/changes/{change_ref}/artifacts/{artifact_id}/request-changes` | `ARCHITECT`, proyecto escribible | `ArtifactRequestChangesRequest` (`{ reason: string }`, `min_length=1`) | `ArtifactResponse` | Persiste `NEEDS_CHANGES`, limpia `approved_*`, guarda `requested_changes_reason`/`requested_changes_by`/`requested_changes_at`, emite `StoryLog`, notificación y SSE `change.updated`. |
| `GET /api/v1/projects/{project_ref}/epics` | `VIEWER` | — | `EpicResponse[]` | Usado en el selector opcional de épica de `GroupIntoStoryDialog`. |
| `GET /api/v1/projects/{project_ref}/repositories/summary` | `VIEWER` | — | `RepositoryMapSummaryResponse` | Reutilizado para KPI real `Cobertura OpenSpec` (`synced_repositories_count / total_repositories_count`). |
| `POST /api/v1/projects/{project_ref}/sync-openspec` | `DEVELOPER`, escribible | `SyncOpenspecRequest` completo | `200 OK` | Endpoint de ingesta exclusivo para `npf-watcher`; **no** se invoca desde la UI humana. |

### 1.2 Hallazgos y Deuda Contractual en Backend (fuera de alcance de `NPF-32.1`)

1. **`artifact_id` en rutas de revisión (`app/api.py:2863,2972,3443`)**: FastAPI declara `{artifact_id}` (single segment, no `:path`) y `api.py:3443` genera `art.artifact_id or art.rel_path.split(".")[0].split("/")[-1]`. Si un change contiene dos archivos `specs/a/spec.md` y `specs/b/spec.md` sin `artifact_id` explícito del watcher, ambos pueden quedar con `artifact_id = "spec"`. Mitigación en frontend: enviar `encodeURIComponent(artifact.artifact_id || artifact.rel_path)` y documentar la deuda para un change posterior en `npf-svc-core-manager`.
2. **KPIs agregados del catálogo**: `GET /api/v1/projects/{ref}/changes` no devuelve desglose por fase. Mitigación en frontend: 4 consultas livianas con `limit=1` (leyendo únicamente `total`: global, `phase=APPLYING`, `phase=READY`, `ungrouped=true`) + `repositories/summary` para cobertura real.
3. **Sin endpoint de disparo manual del watcher**: el botón `Sincronizar ahora` del mockup Stitch se reemplaza por `Refrescar` (refetch TanStack Query) y enlace al Mapa de Repositorios.
4. **Dependencia `mermaid` ausente en `package.json`**: no se instala `mermaid` en `NPF-32.1` (`[A3]`); los bloques ```` ```mermaid ```` se renderizan de forma segura como bloques monospace con etiqueta `"Diagrama Mermaid (fuente)"`.
5. **`ProjectOperationsDashboard.tsx` sin `?story=`**: se agrega soporte mínimo con `useSearchParams` para que el enlace `Detalle Historia` de `ChangeInspectView` (`/projects/:projectKey?story=:storyKey`) abra directamente `StoryDetailSheet`.

### 1.3 Llamadores existentes impactados en `npf-web-core-manager`

- `src/services/changesService.ts` es consumido por:
  - `src/App.tsx` (`ChangesAndReposView`, que se extrae a `src/modules/changes/ChangesCatalogView.tsx`)
  - `src/hooks/useUngroupedChangesQuery.ts`
  - `src/modules/stories/StoryDetailSheet.tsx`
  - `src/modules/projects/ProjectOperationsDashboard.tsx`
- `OpenSpecArtifactReadOnlyViewer.tsx` es consumido por `App.tsx`, `StoryDetailSheet.tsx` y `ProjectOperationsDashboard.tsx`; sus nuevas props (`onRequestChanges`, `canReviewArtifacts`, `isArchived`) serán opcionales con fallback *fail-closed* seguro para no romper compilación ni tests existentes.
- `RealtimeEventsContext.tsx` ya invalida `['changes', projectKey]`, `['change_detail']`, `['stories', projectKey]` y `['project_dashboard', projectKey]` en `openspec.sync.completed`, `change.updated`, `story.updated` y `stream.reset`, por lo que no requiere modificaciones.

---

## 2. Arquitectura Frontend y Componentes

```mermaid
flowchart TB
  subgraph Routes["Rutas React Router (App.tsx)"]
    R_CAT["/projects/:projectKey/changes\nChangesCatalogView"]
    R_DET["/projects/:projectKey/changes/:ref\nChangeInspectView"]
    R_CKP["/projects/:projectKey?story=:key\nProjectOperationsDashboard"]
    R_KBN["/projects/:projectKey/kanban\nBoardView"]
  end

  subgraph Shared["Componentes Compartidos"]
    TBL["UngroupedChangesTable\n(paginación + filtros + selección)"]
    GRP["GroupIntoStoryDialog\n(group-into-story / attach)"]
    INSP["ChangeInspectPanel\n(4 paneles Stitch + grafo)"]
    REQ["RequestArtifactChangesDialog\n(motivo obligatorio)"]
    SDS["StoryDetailSheet\n(KPIs + cards 1:N + 4 tabs)"]
    TASK["StoryTaskReadOnlyList\n(READY/APPLYING/DONE)"]
    VIEW["OpenSpecArtifactReadOnlyViewer\n(autoría + stale + review)"]
  end

  subgraph Data["Servicios y Hooks"]
    SVC["changesService.ts\n(PaginatedResponse + encodeURIComponent)"]
    Q_CAT["useChangesCatalogQuery.ts"]
    Q_DET["useChangeDetailQuery.ts"]
    FMT["changeFormatters.ts\n(RBAC, errores, status, rutas)"]
  end

  R_CAT --> TBL
  R_CAT --> GRP
  R_CAT -->|"Quick preview Sheet"| INSP
  R_CAT -->|"Inspeccionar"| R_DET
  R_DET --> INSP
  R_CKP --> SDS
  R_KBN --> SDS
  SDS -->|"Inspeccionar"| R_DET
  INSP --> TASK
  INSP --> REQ
  VIEW --> REQ
  SDS --> VIEW
  SDS --> TASK
  TBL --> Q_CAT
  INSP --> Q_DET
  Q_CAT --> SVC
  Q_DET --> SVC
  INSP --> FMT
  R_CAT --> FMT
```

### 2.1 Tipos y Servicio (`src/types/index.ts`, `src/services/changesService.ts`)

- Nuevos tipos en `src/types/index.ts`:
  - `ActorSummary`: `{ id, username, full_name, name, primary_role, project_role?, role }`.
  - `TaskStatus`: `'READY' | 'APPLYING' | 'DONE'`.
  - `ArtifactsReviewStatus`: `'NONE' | 'UNREVIEWED' | 'APPROVED' | 'STALE' | 'NEEDS_CHANGES'`.
  - `ArtifactsReviewSummary`: `{ status, total_count, approved_count, unreviewed_count, needs_changes_count, stale_count, key_artifacts_approved }`.
  - `ListChangesParams`: `{ ungrouped?, repository_name?, origin?, phase?, q?, limit?, offset? }`.
  - `GroupChangesIntoStoryPayload`: `{ change_ids, title, description?, acceptance_criteria?, priority?, epic_ref?, external_refs?, depends_on? }`.
  - `ArtifactRequestChangesPayload`: `{ reason }`.
- Extensiones retrocompatibles:
  - `TaskItem.status?: TaskStatus`.
  - `ChangeArtifact`: `approved_by_user_id?`, `approved_by?: ActorSummary | null`, `approved_at?`, `requested_changes_reason?`, `requested_changes_by_user_id?`, `requested_changes_by?: ActorSummary | null`, `requested_changes_at?`, `reviewed_by?: ActorSummary | null`.
  - `Change`: `story_key?`, `story_title?`, `epic_key?`, `epic_title?`, `cited_principles?`, `specs_count?`, `artifacts_review_summary?`, `last_pulse_at?`, `last_agent_name?`, `openspec_version?`.
- `changesService`:
  - `getChanges(projectRef, params?)` → `Promise<PaginatedResponse<Change>>` (default `limit: 20`, clamp `1..200`, `offset >= 0`, omite valores vacíos, `encodeURIComponent(projectRef)`).
  - `getChange(changeRef)` → `Promise<Change>`.
  - `groupChangesIntoStory(projectRef, payload)` → `Promise<Story>` (`POST projects/${encodeURIComponent(projectRef)}/changes/group-into-story`).
  - `attachChangesToStory(storyRef, changeIds)` → `Promise<Change[]>`.
  - `approveArtifact(changeRef, artifactId)` → `Promise<ChangeArtifact>`.
  - `requestArtifactChanges(changeRef, artifactId, payload)` → `Promise<ChangeArtifact>`.

### 2.2 Hooks (`src/hooks/`)

- `useChangesCatalogQuery(projectKey, params)`: `queryKey: ['changes', projectKey, 'catalog', normalizedParams]`, `useRealtimeRefetchInterval(4000)`, `placeholderData: keepPreviousData` para evitar saltos visuales al paginar.
- `useChangesCatalogKpisQuery(projectKey)`: 4 consultas `limit: 1` en paralelo (`['changes', projectKey, 'kpi', ...]`) que leen únicamente `total` (global, `APPLYING`, `READY`, `ungrouped=true`) + `useRepositoriesSummaryQuery(projectKey)` para `synced_repositories_count / total_repositories_count`.
- `useChangeDetailQuery(changeRef)`: `queryKey: ['change_detail', changeRef]`, `useRealtimeRefetchInterval(4000)`, `enabled: Boolean(changeRef)`.
- `useUngroupedChangesQuery(projectKey, filters?)`: actualizado a `ListChangesParams` y `PaginatedResponse<Change>`.

### 2.3 Helpers y RBAC *fail-closed* (`src/modules/changes/changeFormatters.ts`)

| Helper | Responsabilidad |
| :--- | :--- |
| `canGroupChangesForProject(profile, isProfileError, projectKey)` | `true` solo si `!isProfileError && profile && (is_system_admin \|\| role ∈ {OWNER, ARCHITECT, DEVELOPER})`. |
| `canReviewArtifactsForProject(profile, isProfileError, projectKey)` | `true` solo si `!isProfileError && profile && (is_system_admin \|\| role ∈ {OWNER, ARCHITECT})`. |
| `resolveTaskStatus(task)` | Si `task.is_completed` o `task.status === 'DONE'` → `'DONE'`; si `task.status === 'APPLYING'` → `'APPLYING'`; resto → `'READY'`. |
| `getArtifactActionId(artifact)` | `artifact.artifact_id || artifact.rel_path`. |
| `getChangeInspectPath(projectKey, change)` | `/projects/${encodeURIComponent(projectKey)}/changes/${encodeURIComponent(change.key || change.id)}`. |
| `classifyArtifactsByPanel(artifacts)` | Agrupa en `{ proposal, design, specs[], tasks, extras[] }` preservando orden alfabético en `specs[]`. |
| `getArtifactReviewMeta(artifact)` | Estado legible (`APPROVED`, `NEEDS_CHANGES`, `UNREVIEWED`, `STALE`), estilos Tailwind, autoría (`approved_by` / `requested_changes_by`). |
| `getReviewSummaryMeta(summary)` | Badge compacto para tabla y `StoryDetailSheet` con precedencia `NEEDS_CHANGES > UNREVIEWED > STALE > APPROVED > NONE`. |
| `formatRelativePulse(isoDate)` | Reutiliza `formatRelativeNotificationTime` de `../notifications/notificationUtils`. |
| `mapChangesLoadError` / `mapChangeDetailError` / `mapGroupChangesError` / `mapArtifactReviewError` | Mensajes en español sanitizados sin trazas, secretos ni IPs (`[S1]`). |

### 2.4 Flujo de Revisión de Artefactos (`Validar y aprobar` / `Solicitar cambios`)

```mermaid
sequenceDiagram
  actor U as Usuario (ARCHITECT+)
  participant UI as ChangeInspectPanel / Viewer
  participant DLG as RequestArtifactChangesDialog
  participant API as npf-svc-core-manager
  participant QC as TanStack Query Cache

  alt Validar y aprobar
    U->>UI: Clic "Validar y aprobar"
    UI->>API: POST /changes/{ref}/artifacts/{id}/approve
    API-->>UI: 200 ArtifactResponse (APPROVED, approved_by, is_approval_stale=false)
    UI->>QC: invalidate ['change_detail'], ['changes', key], ['stories', key], ['story'], ['project_dashboard', key]
  else Solicitar cambios
    U->>UI: Clic "Solicitar cambios"
    UI->>DLG: Abre diálogo (reason obligatorio)
    U->>DLG: Escribe motivo y confirma
    DLG->>API: POST /changes/{ref}/artifacts/{id}/request-changes { reason }
    API-->>DLG: 200 ArtifactResponse (NEEDS_CHANGES, requested_changes_by, reason)
    DLG->>QC: invalidate mismas queryKeys
  end
```

### 2.5 Estrategia de Invalidación y Seguridad

- Todas las mutaciones invalidan `['changes', projectKey]`, `['change_detail']`, `['stories', projectKey]`, `['story']` (si hay `story_key`) y `['project_dashboard', projectKey]`.
- Los errores `403`, `404`, `409 PROJECT_ARCHIVED_READ_ONLY`, `409 CHANGE_ALREADY_GROUPED`, `422` y errores de red se mapean a mensajes claros en español (`[S1]`).
- Ninguna acción de escritura se envía cuando `project.status === 'ARCHIVED'` o el perfil falla/está cargando (`[S2]`).
- En `RequestArtifactChangesDialog`, el motivo se recorta con `.trim()` y se bloquea el envío si queda vacío.

---

## 3. Trazabilidad Visual Stitch y Divergencias Declaradas (`[A4](d)`)

- **Proyecto Stitch canónico**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`).
- **Política de sincronización remota**: **No** se ejecutan `stitch:edit_screens` ni `stitch:update_screen` (CLI no autenticado, `DESIGN_V2` rechaza `edit_screens`, riesgo de truncamiento en HTML base64). En cumplimiento de `[A4](d)`, todas las divergencias guiadas por contrato y los contenedores `data-container` adicionales se declaran aquí y se reflejarán en `npf-doc-technical-design/docs/05-frontend-web.md` (§3.4, §3.5, §3.8, §4, §5.1 filas 9–12 y §5.2).

### 3.1 Pantallas Stitch auditadas (`get_screen` + `download_file`)

| Stitch Screen ID | Nombre | Ruta React | `data-container` en HTML Stitch | Contenedores React adicionales declarados (`kebab-case`) |
| :--- | :--- | :--- | :--- | :--- |
| `node_6722a36539ce4e0ba139bdc5761ca3b3` | *Catálogo de Changes & Cobertura OpenSpec - OD* | `/projects/:projectKey/changes` | `app-shell`, `app-header`, `app-nav`, `changes-view`, `changes-filter-toolbar` | `changes-header`, `changes-tabs`, `changes-readonly-banner`, `changes-kpis`, `changes-catalog-table`, `changes-pagination`, `changes-loading-state`, `changes-empty-state`, `changes-error-state`, `group-into-story-dialog`, `group-into-story-error` |
| `node_11982215584617131856` | *Detalle de Historia (OD-14) - OD* | `/projects/:projectKey?story=:key` (y desde Kanban) | `app-shell`, `app-header`, `app-nav`, `app-main`, `story-detail-sheet` | `story-detail-kpis`, `story-linked-changes`, `story-task-list`, `story-activity-timeline`, `openspec-artifact-graph`, `openspec-artifact-viewer` |
| `node_1952141778839719652` | *Inspección de Change (OD-14.1) - OD* | `/projects/:projectKey/changes/:ref` y drawer `change-inspect-sheet` | `app-shell`, `app-header`, `app-nav`, `app-main`, `change-inspect-sheet`, `openspec-artifact-graph`, `openspec-proposal-panel`, `openspec-design-panel`, `openspec-spec-panel`, `story-task-list` | `change-inspect-header`, `change-inspect-readonly-banner`, `change-inspect-review-feedback`, `change-inspect-loading-state`, `change-inspect-error-state`, `request-changes-dialog`, `request-changes-error`, `artifact-stale-banner` |
| `node_11192088549311678533` | *Inspección de Change (OD-14.2) - OD* | `/projects/:projectKey/changes/:ref` (variante `design` pendiente + `1 Spec`) | mismos 10 contenedores de `node_1952141778839719652` | mismos adicionales + estado de banner pendiente dentro de `openspec-design-panel` |

### 3.2 Divergencias guiadas por contrato declaradas explícitamente (`[A4](d)`)

1. **Shell y `Header.tsx` vivos**: sin IP fija (`192.168.31.30:8010`), versión estática (`CORE MANAGER v1.4.0`), switcher de proyecto `OD`/`P12NT`, badge fijo `3` ni avatar `AT`.
2. **Switchers de mockup (`Datos | Vacío | Error red`) omitidos**: los estados se derivan exclusivamente de TanStack Query real.
3. **Catálogo (`node_6722a36539ce4e0ba139bdc5761ca3b3`)**:
   - Sin datos estáticos `OD-14.1`, `od-svc-core-manager`, `/workspace/opendata`, ni IP fija en banner de error.
   - Se añaden filtro `origin` (`NATIVE`, `IMPORTED_ACTIVE`, `IMPORTED_ARCHIVE`), fase completa (`PENDING`, `PLANNING`, `BLOCKED`, `READY`, `APPLYING`, `VERIFYING`, `ARCHIVED`, `CANCELLED`), badge `artifacts_review_summary`, paginación real `limit`/`offset`/`total` y `Limpiar filtros`.
   - Botón `Sincronizar ahora` del mockup reemplazado por `Refrescar` (refetch de queries) + enlace a `/projects/:projectKey/repositories`, dado que `POST /projects/{ref}/sync-openspec` exige payload completo de `npf-watcher`.
   - Pestañas existentes preservadas (`Catálogo de Changes`, `Mapa de Repositorios`, `Grafo de Datos`, `Constitución`).
4. **Inspección de Change (`node_1952141778839719652`, `node_11192088549311678533`)**:
   - Bloques ```` ```mermaid ```` renderizados como bloque monospace `"Diagrama Mermaid (fuente)"` sin agregar la librería `mermaid` (`[A3]`).
   - En lugar de textos estáticos (`SQLite WAL`, `od-watcher`), se muestra el contenido Markdown/YAML real indexado por `npf-watcher`, con `cited_principles`, `last_agent_name`, `last_pulse_at`, `openspec_version`, autoría real (`ActorSummary`), aviso `is_approval_stale` y diálogo de motivo obligatorio `request-changes-dialog`.
   - Se omite botón `Aprobar` / `Cambios` duplicado sobre `tasks.md` cuando el backend ya evalúa revisión sobre artefactos clave (`proposal.md`, `design.md`, `specs/`), manteniéndolo solo si el artefacto está indexado (según permiso `ARCHITECT+` y proyecto escribible) con etiqueta consistente `Validar y aprobar` / `Solicitar cambios`.
   - Iconos `lucide-react` + tokens Tailwind `slate-*`/`indigo-*`/`emerald-*`/`amber-*`/`red-*`/`purple-*`/`sky-*` en lugar de `Material Symbols Outlined` / tokens MD3.
5. **Detalle de Historia (`node_11982215584617131856`)**:
   - Se conserva como `Sheet` lateral (`story-detail-sheet`) abierto desde `Kanban` y Cockpit (`/projects/:projectKey?story=:key`), mostrando los 4 KPIs y tarjetas `Changes vinculados (1:N)` fieles al mockup más las 4 pestañas operativas reales (`Tareas & OpenSpec`, `Visor de Artefactos OpenSpec`, `Preguntas`, `Bitácora`).
