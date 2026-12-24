## Context

`NPF-40` salda la deuda contractual documentada en `NPF-30.1` (`BoardView`) y `NPF-31.1` (`QuestionsInboxView`). El cambio hermano `NPF-40.1` en `npf-svc-core-manager` ya fue implementado (`13/13`, en `VERIFYING`/`APPROVED`) con el contrato siguiente, verificado directamente en `app/api.py`, `app/schemas.py` y `app/domain.py`:

### Contrato Backend Verificado (`NPF-40.1`)

1. **`GET /api/v1/projects/{project_ref}/stories`** (`app/api.py:2151`):
   - `external_ref: Optional[str] = None`: si no está en blanco, aplica `EXISTS` en SQL sobre `StoryExternalRef` (`core_manager.story_external_refs`, 1FN) con `func.lower(StoryExternalRef.ref).like(f"%{escape_ilike_pattern(external_ref).lower()}%", escape="\\")`. Coincidencia literal case-insensitive (escapa `\`, `%`, `_`); vacío = sin filtro.
   - `has_open_questions: Optional[bool] = None`: `true` aplica `EXISTS` sobre `OpenQuestion` (`story_id == Story.id`, `status IN ('OPEN', 'ANSWERED')`); `false` aplica `NOT EXISTS`. Se evalúa **antes** de `COUNT`/`LIMIT`/`OFFSET`, garantizando `total` exacto. Nota semántica: `StoryResponse.open_questions_count` cuenta estrictamente `status == 'OPEN'`, por lo que una historia con solo preguntas `ANSWERED` cumple `has_open_questions=true` aunque `open_questions_count === 0`.
   - `q`: continúa filtrando únicamente sobre `Story.key` y `Story.title` (sin cambios en `NPF-40.1`).
   - `StoryResponse.external_refs: List[str]`: sin cambios de forma (cargado en lote desde `story_external_refs` ordenado por `position, created_at, id`).

2. **`GET /api/v1/questions` y `GET /api/v1/questions/summary`** (`app/api.py:4074`, `4122`, `_apply_question_scope_filters`):
   - `phase: Optional[str] = None`: normalizado con `normalize_question_phase_filter` (`None`, vacío o `'ALL'` case-insensitive = sin filtro; valores válidos `DISCOVERY | PROPOSAL | SPECS | DESIGN | TASKS | APPLY` case-insensitive; inválido -> HTTP `422` con `ErrorResponse(code="VALIDATION_ERROR", message=..., detail=None)`).
   - `q: Optional[str] = None`: si no está en blanco, busca subcadena literal case-insensitive (escapando `\`, `%`, `_`) sobre los 8 campos exactos: `OpenQuestion.question`, `OpenQuestion.context`, `OpenQuestion.applied_note`, `cast(OpenQuestion.applied_files, Text)`, `Project.key`, `Story.key` (directa o vía `Change.story_id`), `Change.key` y `ProjectRepository.name`. Omite `options` JSON para evitar falsos positivos sobre claves internas.

### Principios Constitucionales Aplicables

- `[D1]` Vocabulario y contratos alineados con el backend real, sin suposiciones ni filtros silenciosos.
- `[A1]` Toda la lógica de filtrado y conteo reside en `npf-svc-core-manager`; `npf-web-core-manager` consume REST sin lógica compensatoria.
- `[A3]` Cambios mínimos y acotados sobre tipos, servicios y hooks existentes, sin alterar la firma pública de `storiesService.getStories`.
- `[A4]` Fidelidad y trazabilidad con Google Stitch en solo lectura (ver sección dedicada).
- `[S1]` / `[S2]` Se preservan intactos la sanitización de errores (incluido `422`), RBAC *fail-closed* y bloqueo `ARCHIVED`.
- `[Q1]`–`[Q3]` Spec-first, verificación con Vitest (`--testTimeout=15000` en Windows), `tsc`/`vite build` y `openspec validate --strict`.

## Goals / Non-Goals

**Goals:**
- Eliminar `filterStoriesByExternalRef` y la mitigación temporal `send_all_plus_client_external_ref_guard` en el módulo `board`.
- Propagar `phase` y `q` a `GET /api/v1/questions` y `GET /api/v1/questions/summary` desde `types`, `questionsService`, `useQuestionsInboxQuery` y `QuestionsInboxView`.
- Eliminar `filterQuestionsLocally`, `LocalQuestionFilters`, `hasLocalFilters`, `totalServerCount` y el aviso de filtrado local en el módulo `questions`.
- Actualizar la suite Vitest correspondiente y los documentos de diseño técnico (`docs/05-frontend-web.md`, `docs/06-roadmap.md`).

**Non-Goals:**
- Añadir paginación visual en `BoardView` o cambiar el retorno `Story[]` de `storiesService.getStories` (`DEFAULT_BOARD_STORIES_LIMIT = 500` se mantiene por simplicidad `[A3]`).
- Modificar `npf-svc-core-manager`, `npf-mcp-core-manager` o `npf-watcher`.
- Tocar los cambios locales en curso/archivados de `NPF-36.2` (`approval_mode`, `answer_source`, `artifact-approval-source-badge`, `question-answer-source-badge`).
- Crear un endpoint global de repositorios para `QuestionsInboxView` cuando no hay `?project=` seleccionado (la derivación actual desde `rawQuestions` sin N+1 se mantiene fuera de alcance; `selectedRepositoryName` sigue preservándose si ya está elegido).
- Editar pantallas remotas en Google Stitch.

## Decisions

### 1. Mantener `storiesService.getStories` con `limit=500` y retorno `Story[]`
`storiesService.ts` ya serializa `external_ref`, `has_open_questions`, `limit` y `offset` correctamente (cubierto por `storiesService.test.ts`). Como el tablero Kanban agrupa todas las historias en 7 columnas sin paginador, cambiar el tipo de retorno a `PaginatedResponse<Story>` agregaría ruido innecesario (`[A3]`). Basta retirar `filterStoriesByExternalRef` en `boardFormatters.ts` y `BoardView.tsx`, usar `rawStories` directamente para particionar `boardStories` vs `cancelledCount`, y actualizar `EXTERNAL_REF_TOOLTIP` en `BoardFilterToolbar.tsx`.

### 2. Extender `QuestionsSummaryParams` y `QuestionsListParams` con `phase` y `q`
En `src/types/index.ts`, añadir `phase?: 'ALL' | QuestionPhase;` y `q?: string;` a `QuestionsSummaryParams` y `QuestionsListParams`. En `src/services/questionsService.ts`, centralizar la serialización en `appendScopeParams(search, params)`:
- `phase`: `const phase = params.phase?.trim().toUpperCase(); if (phase && phase !== 'ALL') search.set('phase', phase);`
- `q`: `const q = params.q?.trim(); if (q) search.set('q', q);`
De este modo, `buildQuestionsQueryString` y `buildQuestionsSummaryQueryString` comparten exactamente la misma lógica de alcance y `status` continúa excluido de `/questions/summary`.

### 3. Normalizar `phase` y `q` en `useQuestionsInboxQuery.ts`
En `normalizeSummaryParams`, añadir la misma normalización (`phase` uppercase si distinto de vacío/`ALL`, `q` trim si no vacío). Dado que `normalizeListParams` hace spread de `normalizeSummaryParams`, ambas claves de caché TanStack Query (`['questions', 'list', normalizedParams]` y `['questions', 'summary', normalizedParams]`) reaccionan consistentemente al cambiar `phase` o `q` y siguen bajo el prefijo `['questions']` para invalidación SSE.

### 4. Retirar `filterQuestionsLocally` y props de aviso local en `QuestionInboxList`
En `QuestionsInboxView.tsx`:
- Incluir `phase: phaseFilter !== 'ALL' ? phaseFilter : undefined` y `q: debouncedSearch || undefined` dentro de `scopeParams` (se envían tanto a `listParams` como a `summaryQuery`).
- Pasar `rawQuestions` directamente a `<QuestionInboxList />`.
- Eliminar el uso de `filterQuestionsLocally`, `hasLocalFilters` y `totalServerCount`.
En `QuestionInboxList.tsx`:
- Eliminar las props opcionales `totalServerCount` y `hasLocalFilters`, y el bloque `showLocalFilterNotice` (`Mostrando X de Y en este estado (filtrado local por fase/búsqueda)`). Verificado mediante búsqueda en `src/` que `StoryDetailSheet.tsx` no pasa ninguna de esas props.
En `questionFormatters.ts`:
- Eliminar `LocalQuestionFilters` y `filterQuestionsLocally`. Preservar intactos `getQuestionAnswerSourceMeta` y demás cambios de `NPF-36.2`.

### 5. Manejo de errores `422` y caracteres especiales
`URLSearchParams` codifica de forma segura `\`, `%`, `_` y espacios en `external_ref` y `q`, y el backend aplica `escape_ilike_pattern` para búsqueda literal. Si `/questions` o `/questions/summary` reciben un `phase` inválido y responden `422 VALIDATION_ERROR`, `mapQuestionsLoadError` ya devuelve el mensaje sanitizado `'Los filtros seleccionados no son válidos. Ajusta los criterios e intenta nuevamente.'` (`[S1]`).

### 6. Coexistencia limpia con `NPF-36.2`
`npf-web-core-manager` tiene cambios locales sin commitear de `NPF-36.2` (`approval-mode-settings-and-source-badges`, ya archivado) en `src/types/index.ts`, `src/services/questionsService.ts`, `src/modules/questions/questionFormatters.ts`, `src/modules/questions/QuestionInteractiveCard.tsx`, `src/modules/questions/__tests__/QuestionsInboxView.test.tsx`, `questionFormatters.test.ts` y `questionsService.test.ts`. La implementación de `NPF-40.2` debe aplicar ediciones quirúrgicas preservando íntegramente `answer_source`, `approval_mode` y `question-answer-source-badge`.

## Stitch `[A4]` Assessment (Read-Only)

- **Proyecto canónico**: `projects/17060361252442863318` (`DESIGN_V2`, política de solo lectura — no se invoca `stitch:edit_screens` ni `stitch:update_screen`).
- **Pantallas verificadas en solo lectura (`stitch:get_screen`)**:
  1. `node_e87a37a23ec740b99cab3d42ee969ed0` — **Tablero Kanban de Historias Transversales - OD** (`1280x1024`, `DESKTOP`).
  2. `node_e1430b2a3b5e4496bbfa52dc9445002c` — **Bandeja de Preguntas Abiertas - OD** (`1280x1669`, `DESKTOP`).
- **Impacto visual / divergencias `[A4](d)`**:
  - **Cero cambios visuales nuevos ni modificaciones de `data-container`**: se conservan todos los contenedores canónicos en `kebab-case` (`board-view`, `board-filter-toolbar`, `board-kanban`, `story-card`, `questions-view`, `questions-filter-bar`, `questions-cards-list`, `question-card`, etc.).
  - Únicas diferencias respecto al comportamiento previo (`NPF-30.1`/`NPF-31.1`): (a) actualización de texto del atributo `title` (tooltip) del input `external_ref` en `BoardFilterToolbar.tsx` para reflejar filtrado SQL en backend en vez de respaldo local/JSONB; (b) eliminación del texto informativo transitorio `Mostrando X de Y en este estado (filtrado local por fase/búsqueda)` en `QuestionInboxList.tsx` porque los contadores de los 5 chips ya reflejan `phase` y `q` desde SQL.
  - Las divergencias `[A4](d)` preexistentes de ambas vistas frente al HTML remoto en `DESIGN_V2` permanecen declaradas en `npf-doc-technical-design/docs/05-frontend-web.md` §5.1 (filas 7 y 8).

## Risks / Trade-offs

- **Despliegue fuera de orden (`web` antes que `svc`)**: si `NPF-40.2` se despliega contra un backend previo a `NPF-40.1`, `external_ref` en Kanban volvería a ignorarse y `phase`/`q` en `/questions` se ignorarían. *Mitigación*: desplegar/verificar `NPF-40.1` (`VERIFYING` -> `ARCHIVED`) antes de publicar `npf-web-core-manager`.
- **Diferencia entre `has_open_questions` y `open_questions_count`**: en `NPF-40.1`, `has_open_questions=true` incluye `OPEN` y `ANSWERED`, mientras `open_questions_count` cuenta solo `OPEN`. *Mitigación*: comportamiento intencional heredado de backend; el frontend no debe recalcular ni filtrar localmente por `open_questions_count > 0` para no ocultar historias con preguntas `ANSWERED`.
- **Opciones de repositorio en modo global de `/questions`**: al no existir un listado global de repositorios, filtrar por `q` o `phase` reduce las filas desde las cuales se derivan opciones de repositorio (las ya seleccionadas se preservan). *Mitigación*: aceptable para el alcance actual y documentado como no-objetivo.
- **Contención paralela de Vitest en Windows**: *Mitigación*: ejecutar verificación con `.\node_modules\.bin\vitest.cmd run --testTimeout=15000`.

## Migration Plan

Sin migraciones de base de datos ni de almacenamiento en navegador. Solo requiere que `NPF-40.1` (`migrations/026_story_external_refs.sql`) esté aplicado en `npf-svc-core-manager` antes de desplegar `npf-web-core-manager`. Rollback: revertir el commit en `npf-web-core-manager` si se detectara una regresión contra una versión anterior del backend.
