# Design: Vistas dedicadas de Detalle de Historia e Inspección de Change (`NPF-49.1`)

## 1. Contexto y Principios Aplicables

- **Historia padre**: `NPF-49` (*Vistas dedicadas de Detalle de Historia e Inspección de Change reemplazando el drawer lateral derecho*).
- **Change**: `NPF-49.1` (`dedicated-story-detail-and-change-inspect-views`) en `npf-web-core-manager`.
- **Principios constitucionales**:
  - `[D1]` / `[D3]`: artefactos OpenSpec en solo lectura desde backend/watcher; sin reglas inventadas ni enlaces ficticios a disco.
  - `[D2]`: auditoría `HUMAN_WEB` (`approval_source`, `answer_source`), autoría `ActorSummary` y badges `artifact-approval-source-badge` / `question-answer-source-badge` preservados.
  - `[A1]` / `[A3]`: SPA React Router v6 sobre `/api/v1`; cambios acotados reutilizando `ChangeInspectPanel`, `OpenSpecArtifactGraph`, `OpenSpecArtifactReadOnlyViewer`, `StoryTaskReadOnlyList`, `StoryActivityTimeline`, `QuestionInboxList` y `SafeMarkdownContent`.
  - `[A4]`: fidelidad con las 3 pantallas canónicas en Google Stitch (`projects/17060361252442863318`, inspeccionadas en solo lectura sin ediciones remotas HTML por estar en `DESIGN_V2` sin CLI autenticado) y declaración explícita de divergencias `[A4](d)` y contenedores `data-container` en `kebab-case`.
  - `[S1]`: errores HTTP sanitizados (incluyendo `409 AMBIGUOUS_ARTIFACT_ID`), sin IPs fijas ni stack traces.
  - `[S2]`: RBAC *fail-closed* `ARCHITECT+` / `OWNER` / `is_system_admin` y bloqueo en proyectos `ARCHIVED` preservados en `StoryDetailView` y `ChangeInspectView`.
  - `[Q1]`–`[Q4]`: especificación previa, validación `openspec validate --strict`, pruebas Vitest (`--testTimeout=15000`), `tsc && vite build` y sincronización de `05-frontend-web.md`.

## 2. Mapa de Rutas y Flujo de Navegación

```mermaid
flowchart TB
    BOARD["Tablero Kanban\n/projects/:projectKey/kanban"]
    COCKPIT["Cockpit Operativo\n/projects/:projectKey"]
    LEGACY["URL heredada\n/projects/:projectKey?story=:key"]
    CATALOG["Catálogo de Changes\n/projects/:projectKey/changes"]
    QUESTIONS["Bandeja de Preguntas\n/questions"]
    STORY["StoryDetailView (dedicada)\n/projects/:projectKey/stories/:storyRef"]
    CHANGE["ChangeInspectView (dedicada)\n/projects/:projectKey/changes/:ref"]
    REPO["RepositoryDetailView\n/projects/:projectKey/repositories/:repoRef"]

    LEGACY -->|"Navigate replace"| STORY
    BOARD -->|"Clic / Enter / Espacio en story-card"| STORY
    COCKPIT -->|"Cola / Cierres / Ver Story / Dependencia"| STORY
    COCKPIT -->|"Foco #1 / Agentes / Bloqueos / Cierres"| CHANGE
    QUESTIONS -->|"Link story_key"| STORY
    QUESTIONS -->|"Link change_key"| CHANGE
    CATALOG -->|"Inspeccionar (sin vista rápida Sheet)"| CHANGE
    STORY -->|"Inspeccionar / clave change"| CHANGE
    STORY -->|"Link repositorio"| REPO
    STORY -->|"Link dependencia"| STORY
    CHANGE -->|"Detalle Historia"| STORY
```

### Rutas protegidas (`<RequireAuth />` en `src/App.tsx`)

- **Nueva**: `/projects/:projectKey/stories/:storyRef` → `StoryDetailRouteView` → `<StoryDetailView projectKey={projectKey!} storyRef={storyRef!} />`.
- **Existente (ahora única superficie de inspección)**: `/projects/:projectKey/changes/:ref` → `ChangeInspectRouteView` → `<ChangeInspectView projectKey={projectKey!} changeRef={ref!} />`.
- **Redirección heredada**: dentro de `ProjectOperationsDashboard` (antes de disparar queries de dashboard, evitando llamadas HTTP innecesarias y cubriendo también renders directos en pruebas con `<MemoryRouter initialEntries={['/projects/NPF?story=NPF-32']}>`), si `searchParams.get('story')?.trim()` existe se retorna `<Navigate to={getStoryDetailPath(projectKey, storyParam)} replace />`.
- **`Header.tsx`**: ya evalúa `useMatch('/projects/:projectKey/*')` y excluye `'new'` (*case-insensitive*), por lo que `/projects/:projectKey/stories/:storyRef` activa correctamente el switcher, navegación contextual y campana de notificaciones sin cambios adicionales.

## 3. Auditoría de Pantallas Stitch y Divergencias `[A4](d)`

Proyecto canónico: `projects/17060361252442863318` (`np-factory`, tipo `DESIGN_V2 / REMIX`). Pantallas consultadas exclusivamente en **solo lectura** vía `stitch:get_screen` + `stitch:download_file` (sin `edit_screens`, `generate_screen_from_text`, `generate_variants` ni `update_screen`).

### 3.1. `node_11982215584617131856` — *Detalle de Historia (OD-14) - OD*

Estructura de la pantalla canónica:
- Subcabecera contextual con botón atrás, badge clave proyecto, `Historia OD-14`, breadcrumb `Proyecto / Épica / Historia` y enlaces `Cockpit` y `Changes` (más `Kanban` en React).
- Franja unificada de 4 KPIs (`story-detail-kpis`): *Avance de tareas*, *Changes vinculados*, *Cobertura OpenSpec*, *Dependencias*.
- Split asimétrico de 2 columnas (`data-container="story-detail-sheet"`, `grid grid-cols-1 lg:grid-cols-12 gap-6 items-start`):
  - **Columna izquierda (`lg:col-span-5`)**: badges (`pipeline_stage`, `priority`, `epic`, `external_refs`), `<h1>` `{key} — {title}`, bloque visible apilado `Descripción` + `Criterios de Aceptación` (ya no ocultos tras botón colapsable) y bloque `Dependencias` con pills enlazadas a `/projects/:projectKey/stories/:dep.key`.
  - **Columna derecha (`lg:col-span-7`)**: cabecera `Changes vinculados (1:N)` (`story-linked-changes`) con pill `Total historia: X/Y tareas (Z%)` y tarjetas seleccionables con enlace en clave + botón `Inspeccionar` hacia `/projects/:projectKey/changes/:ref`, enlace de repositorio hacia `/projects/:projectKey/repositories/:repoRef` y grilla 2×2 (`Proposal`, `Design`, `Specs`, `Tareas`).

Divergencias `[A4](d)` declaradas (sin edición remota HTML en `DESIGN_V2`):
1. `Header.tsx` vivo sin IP fija LAN, versión estática, switcher hardcodeado ni avatar `AT`.
2. Tokens Tailwind de la app (`slate-*`, `indigo-*`, `emerald-*`, `amber-*`, `red-*`) + `lucide-react` en lugar de `Material Symbols Outlined` / tokens MD3.
3. Datos dinámicos desde `GET /api/v1/stories/{ref}`, `GET /api/v1/changes/{ref}`, `GET /api/v1/questions?story_ref={ref}` y `GET /api/v1/stories/{ref}/logs` (sin fixtures `OD-14`/`JIRA-402`), con `SafeMarkdownContent` para `description` y `acceptance_criteria` (`mermaid-source-block`).
4. **4 pestañas operativas reales bajo el split**: el mockup Stitch OD-14 muestra únicamente el split superior; React añade debajo `OpenSpecArtifactGraph` (`openspec-artifact-graph`) y las 4 pestañas operativas (`Tareas & OpenSpec`, `Visor de Artefactos OpenSpec`, `Preguntas` y `Bitácora`) para el Change seleccionado, conservando `story-task-list`, `openspec-artifact-viewer`, `artifact-approval-source-badge`, `question-answer-source-badge` y `story-activity-timeline`.
5. Contenedores `data-container` adicionales en `kebab-case` propios de ruta dedicada: `story-detail-view`, `story-detail-header`, `story-detail-loading-state`, `story-detail-error-state` (se preserva `story-detail-sheet` en el split principal por fidelidad directa con Stitch).
6. Enlace contextual adicional a `Tablero Kanban` en `story-detail-header` además de `Cockpit` y `Changes`.

### 3.2. `node_1952141778839719652` — *Inspección de Change (OD-14.1) - OD* y `node_11192088549311678533` — *Inspección de Change (OD-14.2) - OD*

Estructura preservada en `/projects/:projectKey/changes/:ref` (`ChangeInspectView` + `ChangeInspectPanel` con `data-container="change-inspect-sheet"`):
- Cabecera `change-inspect-header` con retorno al Catálogo, enlace **`Detalle Historia {story_key}`** apuntando ahora a `/projects/:projectKey/stories/:story_key`, `Tablero Kanban`, `Catálogo de Changes` y `Refrescar`.
- Tarjeta de contexto con clave, fase, origen, resumen de revisión, `openspec_version`, repositorio/slug, épica, enlace a historia, `last_agent_name`, `last_pulse_at`, `sync_state` y chips `cited_principles`.
- `openspec-artifact-graph` + 4 paneles apilados: `openspec-proposal-panel`, `openspec-design-panel` (con banner ámbar en variante *OD-14.2* cuando falta o está `UNREVIEWED`), `openspec-spec-panel` (con selector multi-spec y badge `N Specs`) y `story-task-list`.

Divergencias `[A4](d)` declaradas (sin edición remota HTML en `DESIGN_V2`):
1. `Header.tsx` vivo sin IP fija, versión estática, switcher ni avatar `AT`.
2. Bloques ```` ```mermaid ```` renderizados como bloque monospace `"Diagrama Mermaid (fuente)"` (`mermaid-source-block`) sin dependencia runtime `mermaid` (`[A3]`).
3. Contenido Markdown/YAML real indexado por `npf-watcher`, autoría `ActorSummary`, `artifact-stale-banner` (`is_approval_stale`), `artifact-approval-source-badge` (`HUMAN_WEB`, `REVIEWER_AGENT`, `AUTO_POLICY`, `SERVICE_TOKEN`), diálogo obligatorio `request-changes-dialog` y envío por defecto `approval_source: "HUMAN_WEB"`.
4. Revisión `Validar y aprobar` / `Solicitar cambios` en `proposal`, `design` y `specs` (sin duplicar botones en `tasks.md`); `lucide-react` + tokens Tailwind de la app.
5. Enlace a historia padre actualizado desde `?story=:key` hacia `/projects/:projectKey/stories/:storyKey`.
6. Contenedores `data-container` adicionales React: `change-inspect-header`, `change-inspect-readonly-banner`, `change-inspect-review-feedback`, `change-inspect-loading-state`, `change-inspect-error-state`, `request-changes-dialog`, `request-changes-error`, `artifact-stale-banner`, `artifact-approval-source-badge`, `mermaid-source-block`.

### 3.3. Mapa `data-container` afectado (`kebab-case`)

| Vista / Módulo | Contenedores | Acción |
| :--- | :--- | :--- |
| `StoryDetailView` (`/projects/:projectKey/stories/:storyRef`) | `story-detail-view`, `story-detail-header`, `story-detail-loading-state`, `story-detail-error-state`, `story-detail-kpis`, `story-detail-sheet`, `story-linked-changes`, `openspec-artifact-graph`, `story-task-list`, `openspec-artifact-viewer`, `artifact-approval-source-badge`, `question-answer-source-badge`, `story-activity-timeline` | Nuevo / migrado desde `StoryDetailSheet` |
| `ChangeInspectView` / `ChangeInspectPanel` (`/projects/:projectKey/changes/:ref`) | `change-inspect-header`, `change-inspect-loading-state`, `change-inspect-error-state`, `change-inspect-sheet`, `change-inspect-readonly-banner`, `change-inspect-review-feedback`, `openspec-artifact-graph`, `openspec-proposal-panel`, `openspec-design-panel`, `openspec-spec-panel`, `story-task-list`, `request-changes-dialog`, `request-changes-error`, `artifact-stale-banner`, `artifact-approval-source-badge`, `mermaid-source-block` | Conservado solo en ruta dedicada |
| `ChangesCatalogView` (`/projects/:projectKey/changes`) | Se elimina `change-inspect-sheet` overlay | Retirado |
| `ProjectOperationsDashboard` (`/projects/:projectKey`) | Se eliminan `story-detail-sheet` y `change-inspect-sheet` overlays | Retirado |

## 4. Diseño Detallado por Archivo

### 4.1. Helpers de rutas y resolución `rel_path` (`NPF-35.1`)
- `src/modules/changes/changeFormatters.ts`:
  - **`getArtifactActionId`**: invertir precedencia para priorizar `artifact.rel_path?.trim()` sobre `artifact.artifact_id?.trim()` (`NPF-35.1`). Esto protege automáticamente tanto a `ChangeInspectPanel` como a `OpenSpecArtifactReadOnlyViewer` (ambos usan este helper). `changesService.ts` ya usa `encodeURIComponent(artifactId)` compatible con `{artifact_id:path}` (`%2F`).
  - **`mapArtifactReviewError`**: añadir rama explícita para `error.code === 'AMBIGUOUS_ARTIFACT_ID'` (HTTP `409`) devolviendo mensaje sanitizado en español (`"Más de un artefacto coincidió con la referencia enviada. Refresca el Change e intenta nuevamente."`).
  - **`getStoryDetailPath(projectKey, storyKey)`**: nuevo helper canónico que retorna `/projects/${encodeURIComponent(projectKey)}/stories/${encodeURIComponent(storyKey)}`. Actualizar `getStoryDeepLinkPath` para delegar en `getStoryDetailPath` (o mantener alias temporal para evitar churn innecesario en imports externos).
  - **`getChangeInspectPath(projectKey, change, options?)`**: soportar opcionalmente `{ panel?: 'proposal' | 'specs' | 'design' | 'tasks'; artifact?: string }` añadiendo query params URL-encoded para deep-scroll desde `cockpit-blockers-tray`.
- `src/modules/questions/questionFormatters.ts`:
  - Actualizar `getQuestionStoryPath(projectKey, storyKey)` para retornar `/projects/${encodeURIComponent(projectKey)}/stories/${encodeURIComponent(storyKey)}`.

### 4.2. Nueva vista `src/modules/stories/StoryDetailView.tsx` y `src/App.tsx`
- Crear `StoryDetailView.tsx` tomando como base la lógica viva de `StoryDetailSheet.tsx` y el layout split de `node_11982215584617131856`:
  - Consume `storiesService.getStory(storyRef)`, `changesService.getChange(baseChange.key || baseChange.id)`, `questionsService.getQuestions({ story_ref: storyRef })`, `storiesService.getStoryLogs(storyRef)`, `projectsService.getProject(projectKey)` y `useUserProfileQuery()` (usando `useRealtimeRefetchInterval(4000)` / `5000` si aplica coherente con SSE, o `refetchInterval: 4000` como el componente previo).
  - Estados explícitos: `story-detail-loading-state` (skeleton), `story-detail-error-state` (sanitizado con `Reintentar` + enlaces a Cockpit y Kanban) y estado principal `story-detail-view`.
  - Cabecera `story-detail-header`: retorno al Cockpit (`/projects/:projectKey`), clave proyecto, `Historia {key}`, breadcrumb `project / epic / story`, enlaces `Cockpit`, `Kanban`, `Changes` y `Refrescar`.
  - 4 KPIs reales `story-detail-kpis`: Avance (`progress_pct`, `tasks_completed/tasks_total`), Changes vinculados (`1:N` + resumen por fase), Cobertura OpenSpec (`specs` y `proposals` indexados) y Dependencias (`total`, pendientes y cerradas).
  - Split `story-detail-sheet`:
    - Izquierda (`lg:col-span-5`): `pipeline_stage`, `priority`, `epic`, `external_refs`, `<h1>`, `Descripción` y `Criterios de Aceptación` siempre visibles vía `SafeMarkdownContent`, y `Dependencias` con `<Link to={getStoryDetailPath(projectKey, dep.key)}>`.
    - Derecha (`lg:col-span-7`): `story-linked-changes` con tarjetas seleccionables, enlace en clave + botón `Inspeccionar` hacia `getChangeInspectPath(projectKey, ch)`, enlace de repositorio hacia `/projects/:projectKey/repositories/:repoRef` (URL-encoded) y grilla 2×2 (`Proposal`, `Design`, `Specs`, `Tareas`).
  - Bajo el split (ancho completo): `OpenSpecArtifactGraph` + 4 pestañas (`Tareas & OpenSpec`, `Visor de Artefactos OpenSpec`, `Preguntas`, `Bitácora`) reutilizando `StoryTaskReadOnlyList`, `OpenSpecArtifactReadOnlyViewer`, `QuestionInboxList` (`embedded`, `projectKey`, `isArchived`) y `StoryActivityTimeline`.
  - Invalida `['changes', projectKey]`, `['story']`, `['stories', projectKey]`, `['change_detail']`, `['project_dashboard', projectKey]` al aprobar o solicitar cambios.
  - Mantiene RBAC *fail-closed* `ARCHITECT+` y bloqueo `ARCHIVED` (`[S2]`) para revisión de artefactos y respuesta/descarte de preguntas.
- Registrar en `src/App.tsx` bajo `<RequireAuth />`:
  - `<Route path="/projects/:projectKey/stories/:storyRef" element={<StoryDetailRouteView />} />`.

### 4.3. Migración de consumidores y retiro de drawers laterales
- `src/modules/board/BoardView.tsx`:
  - Eliminar import/estado `selectedStory` y `<StoryDetailSheet />`.
  - Usar `useNavigate()` y navegar a `getStoryDetailPath(projectKey, story.key)` en `onStoryClick` (manteniendo clic + `Enter`/`Espacio` accesibles en `BoardStoryCard`).
- `src/modules/projects/ProjectOperationsDashboard.tsx`:
  - Dividir en un guard ligero para `?story=:key`: si `searchParams.get('story')?.trim()` existe, retornar `<Navigate to={getStoryDetailPath(projectKey, storyParam)} replace />` **antes** de montar el contenido y ejecutar `useProjectDashboardQuery`.
  - Eliminar todos los estados, queries e imports exclusivos de drawers: `StoryDetailSheet`, `Sheet`, `StoryTaskReadOnlyList`, `OpenSpecArtifactGraph`, `OpenSpecArtifactReadOnlyViewer`, `useUserProfileQuery`, `canReviewArtifactsForProject`, `selectedStoryKey`, `selectedStoryDetail`, `inspectedChangeRef`, `inspectedChangeDetail`, `inspectTab`, `selectedArtifactPath`, `openChangeDrawer`, `handleCloseStorySheet`, `handleSelectStageFromGraph`, `invalidateReviewQueries`, `handleApproveInspectedArtifact`, `handleRequestInspectedArtifactChanges`, `CheckSquare`, `FileText`. (Conservar `projectQuery` porque `cockpit-header` usa `workspace_path` y `openspec_version`.)
  - Reemplazar todos los handlers de clic por `navigate(...)` / `<Link>`:
    - Historias (`cockpit-active-focus-banner` `Ver Story`, `cockpit-pending-queue-panel`, `cockpit-recent-closures-panel` Stories y lotes, `cockpit-blockers-tray` `PENDING_DEPENDENCY`) → `getStoryDetailPath(projectKey, storyKey)`.
    - Changes (`cockpit-active-focus-banner` `Ver Change`, `cockpit-active-agents-list`, `cockpit-blockers-tray` `ARTIFACT_APPROVAL` con `?panel=<stage>&artifact=<rel_path>` / `STALLED_CHANGE` / `VERIFYING_ARCHIVE` / `ANSWERED_QUESTION`, `cockpit-recent-closures-panel` Changes y lotes) → `getChangeInspectPath(projectKey, { id, key }, opts)`.
- `src/modules/changes/ChangesCatalogView.tsx` y `src/modules/changes/UngroupedChangesTable.tsx`:
  - Eliminar `Sheet`, `ChangeInspectPanel`, `useChangeDetailQuery`, `previewChange`, `previewRef`, `previewDetailQuery`, `activePreviewChange`, `canReviewArtifacts`, `canReviewArtifactsForProject` y `<Sheet containerName="change-inspect-sheet" />` de `ChangesCatalogView.tsx`.
  - Eliminar prop `onQuickPreview`, import `Eye` y botón `Vista rápida` de `UngroupedChangesTable.tsx`, dejando únicamente el enlace directo `Inspeccionar` hacia `getChangeInspectPath(projectKey, ch)`.
- `src/modules/changes/ChangeInspectView.tsx` y `src/modules/changes/ChangeInspectPanel.tsx`:
  - `ChangeInspectView`: usar `useSearchParams()` para leer `?panel=` y `?artifact=` y pasarlos opcionalmente a `ChangeInspectPanel` (para preseleccionar el spec y hacer `scrollIntoView` al panel solicitado). Actualizar `Detalle Historia {story_key}` al nuevo `getStoryDetailPath(projectKey, change.story_key)`.
  - `ChangeInspectPanel`: retirar la prop muerta `embeddedInSheet` (renderiza siempre `<div data-container="change-inspect-sheet">`), aceptar opcionales `initialPanel` / `initialArtifactPath` para enfocar/seleccionar el spec o panel, y asegurar que `getArtifactActionId` prioriza `rel_path`.

### 4.4. Auditoría de código muerto
| Archivo / Símbolo | Decisión | Motivo verificado |
| :--- | :---: | :--- |
| `src/modules/stories/StoryDetailSheet.tsx` | **Eliminar** | Cero consumidores tras migrar `BoardView` y `ProjectOperationsDashboard` a `StoryDetailView`. |
| `src/modules/stories/__tests__/StoryDetailSheet.test.tsx` | **Reemplazar** por `StoryDetailView.test.tsx` | Prueba el componente vivo `StoryDetailView` y la redirección `?story=:key`. |
| `src/components/ui/sheet.tsx` | **Conservar** | Todavía consumido por `src/modules/projects/ProjectRepositoryGraph.tsx` (líneas 33, 347, 456) para el detalle de nodo del grafo de repositorios. |
| `src/modules/openspec/OpenSpecArtifactReadOnlyViewer.tsx` | **Conservar** | Consumido por `StoryDetailView.tsx` (pestaña *Visor de Artefactos OpenSpec*). |
| `src/modules/stories/StoryTaskReadOnlyList.tsx` | **Conservar** | Consumido por `StoryDetailView.tsx` y `ChangeInspectPanel.tsx`. |
| `src/modules/stories/StoryActivityTimeline.tsx` | **Conservar** | Consumido por `StoryDetailView.tsx` (pestaña *Bitácora*). |
| `src/modules/questions/QuestionInboxList.tsx` | **Conservar** | Consumido por `QuestionsInboxView.tsx` y `StoryDetailView.tsx`. |
| `embeddedInSheet` en `ChangeInspectPanel.tsx` | **Eliminar** | Ya no existen callers embebidos en `Sheet`. |
| `onQuickPreview` en `UngroupedChangesTable.tsx` | **Eliminar** | El catálogo navega exclusivamente a `/projects/:projectKey/changes/:ref`. |

## 5. Estrategia de Verificación (`[Q3]`, `[Q4]`)

- Actualizar y ampliar suites Vitest (ejecutando con `.\node_modules\.bin\vitest.cmd run --testTimeout=15000` en Windows):
  - `changeFormatters.test.ts`: `getArtifactActionId` prioriza `rel_path` sobre `artifact_id` (con fallback a `artifact_id`), `mapArtifactReviewError` para `409 AMBIGUOUS_ARTIFACT_ID`, `getStoryDetailPath` / `getStoryDeepLinkPath`, y `getChangeInspectPath` con `?panel=`/`?artifact=`.
  - `questionFormatters.test.ts` y `QuestionInteractiveCard.test.tsx`: enlace a `/projects/NPF/stories/NPF-31` en lugar de `?story=NPF-31`.
  - `StoryDetailView.test.tsx` (migrado desde `StoryDetailSheet.test.tsx`): renderizado completo split `node_11982215584617131856`, 4 KPIs, `story-linked-changes`, dependencias enlazadas, 4 pestañas, `artifact-approval-source-badge`, `question-answer-source-badge`, `HUMAN_WEB`, RBAC `ARCHITECT+`/`ARCHIVED`, estados `loading`/`error` sanitizados y redirección desde `/projects/NPF?story=NPF-32`.
  - `ChangeInspectView.test.tsx`: enlace `Detalle Historia` apunta a `/projects/NPF/stories/NPF-32`, aprobación multi-spec envía `specs%2Fui%2Fspec.md`, manejo de `409 AMBIGUOUS_ARTIFACT_ID`, y soporte `?panel=specs&artifact=...`.
  - `BoardView.test.tsx`: clic y `Enter`/`Espacio` navegan a `/projects/NPF/stories/:key` sin montar `StoryDetailSheet`.
  - `ChangesCatalogView.test.tsx`: ausencia de botón `Vista rápida` / `change-inspect-sheet` overlay; clic en `Inspeccionar` navega a `/projects/NPF/changes/:ref`.
  - `ProjectOperationsDashboard.test.tsx`: redirección `?story=NPF-34` → `/projects/NPF/stories/NPF-34` sin montar Cockpit ni `StoryDetailSheet`; clics en foco/agentes/bloqueos/cola/cierres navegan a `/stories/:key` y `/changes/:ref` sin `Sheet`.
- Ejecutar `npm run build` (`tsc && vite build`) en `npf-web-core-manager`.
- Actualizar `npf-doc-technical-design/docs/05-frontend-web.md`:
  - Diagrama de navegación de §3 (reemplazar nodo `INSPECT` por rutas dedicadas de Historia y Change).
  - §3.2 (enlace de historia en `/questions`), §3.3 (navegación desde `BoardView`), §3.4 (retiro de `change-inspect-sheet` rápido en `ChangesCatalogView`), §3.5 (*Vista 5: `StoryDetailView` dedicada*), §3.8 (*Cockpit Operativo* e *Inspección Técnica de Change* sin `Sheet`, con `rel_path`-first `NPF-35.1` y `409 AMBIGUOUS_ARTIFACT_ID`).
  - §4 (árbol modular: `StoryDetailView.tsx` reemplazando `StoryDetailSheet.tsx`).
  - §5.1 filas 6, 7, 8, 9, 10, 11, 12 y 19 (retirando la divergencia de `Sheet` lateral en filas 9–11 y registrando las divergencias `[A4](d)` de `StoryDetailView`).
  - §5.2 mapa canónico `data-container` (`story-detail-view`, `story-detail-header`, `story-detail-loading-state`, `story-detail-error-state`, retiro de `change-inspect-sheet` en `Changes`).
