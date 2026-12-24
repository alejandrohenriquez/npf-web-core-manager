## Why

Historia padre: **`NPF-40`** (*Completar filtros SQL pendientes en `list_stories` y `list_questions`*, Épica `NPF-E7`).

En `NPF-30.1` (`BoardView`) y `NPF-31.1` (`QuestionsInboxView`) se introdujeron respaldos temporales en cliente (`filterStoriesByExternalRef` y `filterQuestionsLocally`) porque `npf-svc-core-manager` aún no aplicaba `external_ref` en SQL, filtraba `has_open_questions` en Python tras `COUNT`/`LIMIT`/`OFFSET` y no exponía `phase` ni `q` en `/api/v1/questions*`. Con `NPF-40.1` completado en backend (tabla normalizada `story_external_refs` 1FN, `has_open_questions` pre-paginación y filtros `phase`/`q` en `/questions` y `/questions/summary`), este Change retira la lógica compensatoria en cliente para garantizar conteos exactos, una única fuente de verdad SQL (`[A1]`, `[D1]`) y menor complejidad (`[A3]`).

## What Changes

- **Kanban (`BoardView`, `boardFormatters.ts`, `BoardFilterToolbar.tsx`)**:
  - **REMOVED** el respaldo local `filterStoriesByExternalRef` y los comentarios/tooltips de la mitigación temporal `send_all_plus_client_external_ref_guard` (`b150376c-df7a-4f1f-9ac0-ec4bea500eb8`).
  - Se delegan los 6 filtros (`q`, `epic_ref`, `repository_name`, `priority`, `external_ref`, `has_open_questions`) al backend `GET /api/v1/projects/{project_ref}/stories` manteniendo `limit=500` (`DEFAULT_BOARD_STORIES_LIMIT`) y la firma `Story[]` en `storiesService.getStories`.
- **Bandeja de Preguntas (`src/types/index.ts`, `questionsService.ts`, `useQuestionsInboxQuery.ts`, `questionFormatters.ts`, `QuestionsInboxView.tsx`, `QuestionInboxList.tsx`)**:
  - **MODIFIED** `QuestionsSummaryParams` y `QuestionsListParams` para incluir `phase` y `q`.
  - **MODIFIED** `appendScopeParams` en `questionsService.ts` y `normalizeSummaryParams` en `useQuestionsInboxQuery.ts` para serializar y normalizar `phase` (omitir vacío/`ALL`, uppercase) y `q` (trim, omitir vacío) en `GET /api/v1/questions` y `GET /api/v1/questions/summary` (manteniendo `status` fuera de `/summary`).
  - **REMOVED** `filterQuestionsLocally`, `LocalQuestionFilters`, `hasLocalFilters`, `totalServerCount` y el aviso de filtrado local en `QuestionInboxList`, de modo que los 5 chips de estado reflejen directamente el alcance filtrado en SQL.
- **Pruebas automatizadas (`[Q3]`)**: Actualizar `BoardKanbanView.test.tsx`, `BoardView.test.tsx`, `questionFormatters.test.ts`, `questionsService.test.ts` y `QuestionsInboxView.test.tsx` (añadiendo cobertura de `phase`, `q`, `ALL`/blancos y validación `422`), preservando los cambios vigentes de `NPF-36.2` (`answer_source`, `question-answer-source-badge`, `approval_mode`).
- **Documentación (`npf-doc-technical-design`)**: Actualizar `docs/05-frontend-web.md` (§3.2, §3.3, §5.1 nota de rango `stitch_synced` y filas 7–8) y `docs/06-roadmap.md` (Fase 4 `55` -> `62` tests, `migrations/001..026`, `NPF-41` `[x]`, nota de cierre para `NPF-40`).
- **Alcance Stitch `[A4]` (solo lectura)**: Sin cambios visuales nuevos ni ediciones remotas sobre el proyecto canónico `projects/17060361252442863318` (`DESIGN_V2`). Pantallas afectadas verificadas en solo lectura: `node_e87a37a23ec740b99cab3d42ee969ed0` (*Tablero Kanban de Historias Transversales - OD*) y `node_e1430b2a3b5e4496bbfa52dc9445002c` (*Bandeja de Preguntas Abiertas - OD*).

## Capabilities

### New Capabilities
- *(Ninguna; ambas vistas ya existen en `openspec/specs/`.)*

### Modified Capabilities
- `kanban-pipeline-board-ui`: Retira el respaldo local `external_ref` y documenta la delegación SQL completa de `external_ref` y `has_open_questions` en `GET /api/v1/projects/{project_ref}/stories`.
- `questions-inbox-ui`: Delega `phase` y `q` al backend en `GET /api/v1/questions` y `GET /api/v1/questions/summary`, retira `filterQuestionsLocally` y el aviso de filtrado local, y cubre el manejo sanitizado de `422 VALIDATION_ERROR`.

## Impact

- **Repositorios**: `npf-web-core-manager` (código y tests) y `npf-doc-technical-design` (`docs/05-frontend-web.md`, `docs/06-roadmap.md`).
- **Dependencias**: Requiere `NPF-40.1` desplegado en `npf-svc-core-manager` (`story_external_refs`, `has_open_questions` pre-paginación, `phase` y `q` en `/questions*`). No requiere cambios en `npf-mcp-core-manager`, `npf-watcher` ni migraciones nuevas.
- **Compatibilidad y seguridad**: Mantiene intactos los controles RBAC *fail-closed*, bloqueo `ARCHIVED`, redacción de errores (`[S1]`, `[S2]`), atributos `data-container` existentes (`[A4]`) y cambios locales de `NPF-36.2`.
