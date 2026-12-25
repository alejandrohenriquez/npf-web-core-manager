# Proposal: Vistas dedicadas de Detalle de Historia e Inspección de Change (`NPF-49.1`)

## Why

Hoy `npf-web-core-manager` despliega el Detalle de Historia en un drawer lateral (`StoryDetailSheet`) y ofrece vistas rápidas de inspección de Change en paneles `Sheet` laterales dentro del Cockpit y del Catálogo de Changes. Ese patrón restringe la legibilidad de artefactos OpenSpec, fragmenta la navegación, impide enlaces directos canónicos desde `/questions` o `/changes/:ref` y mantiene una divergencia `[A4](d)` frente a las pantallas Stitch de página completa. Además, `getArtifactActionId` prioriza `artifact_id` sobre `rel_path`, aumentando el riesgo de ambigüedad en changes multi-spec resuelto en backend por `NPF-35.1`.

## What Changes

- **Historia padre**: `NPF-49` (*Vistas dedicadas de Detalle de Historia e Inspección de Change reemplazando el drawer lateral derecho*), Change `NPF-49.1` en `npf-web-core-manager`.
- **Nueva ruta protegida `/projects/:projectKey/stories/:storyRef` (`StoryDetailView`)**: vista dedicada de página completa fiel a Stitch `node_11982215584617131856` (*Detalle de Historia (OD-14) - OD*), reemplazando por completo `StoryDetailSheet`.
- **Redirección de URLs heredadas**: `/projects/:projectKey?story=:key` redirige automáticamente con `replace` a `/projects/:projectKey/stories/:key` sin abrir ningún `Sheet` lateral ni disparar fetches innecesarios del Cockpit.
- **Navegación unificada sin drawers laterales**: `BoardView`, `ProjectOperationsDashboard`, `ChangesCatalogView`, `QuestionsInboxView`/`QuestionInteractiveCard` y `ChangeInspectView`/`ChangeInspectPanel` navegan siempre a `/projects/:projectKey/stories/:storyRef` y `/projects/:projectKey/changes/:ref`. Se elimina la vista rápida `Sheet` (`onQuickPreview` / `change-inspect-sheet` overlay) del Catálogo y del Cockpit.
- **Inspección de Change dedicada**: `/projects/:projectKey/changes/:ref` (`ChangeInspectView` + `ChangeInspectPanel`) permanece como única superficie de inspección fiel a `node_1952141778839719652` (*OD-14.1*) y `node_11192088549311678533` (*OD-14.2*), soportando salto opcional por query (`?panel=`/`?artifact=`) desde el Cockpit.
- **Resolución de artefactos `rel_path`-first (`NPF-35.1`)**: `getArtifactActionId` prioriza `rel_path` sobre `artifact_id` y `mapArtifactReviewError` maneja explícitamente `409 AMBIGUOUS_ARTIFACT_ID` con mensaje sanitizado (`[S1]`).
- **RBAC y bloqueo `ARCHIVED` preservados (`[S2]`)**: `StoryDetailView` y `ChangeInspectView` conservan evaluación *fail-closed* `ARCHITECT+` y bloqueo en proyectos `ARCHIVED`, junto a `artifact-approval-source-badge`, `question-answer-source-badge` y envío `HUMAN_WEB` (`[D2]`).
- **Eliminación de código muerto**: se elimina `StoryDetailSheet.tsx` (migrando sus pruebas a `StoryDetailView.test.tsx`), se retiran los estados/imports de drawers en `BoardView`, `ProjectOperationsDashboard`, `ChangesCatalogView` y `UngroupedChangesTable`, y se conserva `src/components/ui/sheet.tsx` porque `ProjectRepositoryGraph.tsx` continúa usándolo.
- **Documentación viva**: actualización de `npf-doc-technical-design/docs/05-frontend-web.md` (§3, §3.2–§3.5, §3.8, §4, §5.1 filas 6–12 y 19, §5.2).

## Capabilities

### Modified Capabilities
- `change-inspection-and-story-detail-ui`: reemplaza `StoryDetailSheet` por `StoryDetailView` en `/projects/:projectKey/stories/:storyRef` con redirección desde `?story=:key`, elimina la ruta de drawer para inspección, prioriza `rel_path` sobre `artifact_id` (`NPF-35.1`) y maneja `409 AMBIGUOUS_ARTIFACT_ID`.
- `kanban-pipeline-board-ui`: las tarjetas `story-card` navegan a `/projects/:projectKey/stories/:storyRef` en lugar de abrir `StoryDetailSheet`.
- `project-cockpit-ui`: las acciones del Cockpit navegan directamente a `/projects/:projectKey/stories/:storyRef` y `/projects/:projectKey/changes/:ref` y redirigen `?story=:key` sin montar drawers.
- `changes-catalog-and-grouping-ui`: se retira el botón de vista rápida y el `Sheet` lateral `change-inspect-sheet` dejando navegación directa a `/projects/:projectKey/changes/:ref`.
- `questions-inbox-ui`: los enlaces a historia apuntan a `/projects/:projectKey/stories/:storyKey` y la compatibilidad embebida de `QuestionInboxList` pasa a `StoryDetailView`.

## Impact

- **Principios constitucionales**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q2]`, `[Q3]`, `[Q4]`.
- **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, tipo `DESIGN_V2 / REMIX`). Pantallas inspeccionadas en solo lectura:
  - `node_11982215584617131856` — *Detalle de Historia (OD-14) - OD*
  - `node_1952141778839719652` — *Inspección de Change (OD-14.1) - OD*
  - `node_11192088549311678533` — *Inspección de Change (OD-14.2) - OD*
- **No se realizan cambios en backend (`npf-svc-core-manager`), MCP ni Stitch remoto** (`DESIGN_V2` sin CLI autenticado; todas las divergencias `[A4](d)` se declaran en `design.md` y se sincronizan en `05-frontend-web.md`).
- **Compatibilidad**: URLs heredadas `/projects/:projectKey?story=:key` continúan funcionando mediante redirección SPA `replace` hacia `/projects/:projectKey/stories/:key`.
- **Archivos de código afectados (fase implementación)**: `src/App.tsx`, `src/modules/stories/StoryDetailView.tsx` (nuevo), `src/modules/stories/StoryDetailSheet.tsx` (eliminado), `src/modules/changes/ChangeInspectView.tsx`, `src/modules/changes/ChangeInspectPanel.tsx`, `src/modules/changes/ChangesCatalogView.tsx`, `src/modules/changes/UngroupedChangesTable.tsx`, `src/modules/changes/changeFormatters.ts`, `src/modules/board/BoardView.tsx`, `src/modules/projects/ProjectOperationsDashboard.tsx`, `src/modules/questions/questionFormatters.ts` y suites Vitest asociadas.
