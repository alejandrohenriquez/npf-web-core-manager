## 1. Tipos, Servicios y Hooks (`questions` y verificación `stories`)

- [x] 1.1 Actualizar `src/types/index.ts` añadiendo `phase?: 'ALL' | QuestionPhase;` y `q?: string;` a `QuestionsSummaryParams` y `QuestionsListParams` (preservando los tipos de `NPF-36.2`).
- [x] 1.2 Actualizar `appendScopeParams` en `src/services/questionsService.ts` para serializar `phase` (trim + uppercase, omitir vacío/`ALL`) y `q` (trim, omitir vacío) tanto en `GET /api/v1/questions` como en `GET /api/v1/questions/summary`, manteniendo `status` excluido de `/questions/summary` y preservando `answer_source: 'HUMAN_WEB'`.
- [x] 1.3 Actualizar `normalizeSummaryParams` en `src/hooks/useQuestionsInboxQuery.ts` para normalizar `phase` y `q` (omitiendo vacío/`ALL`) en ambas claves TanStack Query (`['questions', 'list', ...]` y `['questions', 'summary', ...]`).
- [x] 1.4 Verificar que `src/services/storiesService.ts` y `src/hooks/useStoriesBoardQuery.ts` mantienen intacta la serialización de `external_ref`, `has_open_questions`, `limit=500` (`DEFAULT_BOARD_STORIES_LIMIT`) y `encodeURIComponent(projectRef)` sin cambios innecesarios.

## 2. Retiro de Respaldos Temporales en Cliente (`board` y `questions`)

- [x] 2.1 Eliminar `filterStoriesByExternalRef` (y su comentario `send_all_plus_client_external_ref_guard`) de `src/modules/board/boardFormatters.ts`.
- [x] 2.2 Actualizar `src/modules/board/BoardView.tsx`: eliminar import y uso de `filterStoriesByExternalRef` y el comentario de deuda backend; usar `rawStories` directamente para separar `boardStories` y `cancelledCount`.
- [x] 2.3 Actualizar `EXTERNAL_REF_TOOLTIP` en `src/modules/board/BoardFilterToolbar.tsx` para describir el filtrado literal case-insensitive en SQL sobre `external_refs` del backend (sin mencionar respaldo local ni JSONB).
- [x] 2.4 Eliminar `LocalQuestionFilters` y `filterQuestionsLocally` de `src/modules/questions/questionFormatters.ts` (preservando `getQuestionAnswerSourceMeta` y helpers de `NPF-36.2`).
- [x] 2.5 Actualizar `src/modules/questions/QuestionsInboxView.tsx`: incluir `phase` (cuando sea distinto de `'ALL'`) y `q` (`debouncedSearch`) en `scopeParams` para `useQuestionsInboxQuery` y `useQuestionsSummaryQuery`, eliminar el import/uso de `filterQuestionsLocally`, pasar `rawQuestions` a `<QuestionInboxList />` y retirar los props `totalServerCount` y `hasLocalFilters`.
- [x] 2.6 Actualizar `src/modules/questions/QuestionInboxList.tsx`: eliminar los props opcionales `totalServerCount` y `hasLocalFilters` y retirar el bloque `showLocalFilterNotice` (`filtrado local por fase/búsqueda`).

## 3. Pruebas Automatizadas (Vitest)

- [x] 3.1 Actualizar `src/modules/board/__tests__/BoardKanbanView.test.tsx`: retirar las aserciones de `filterStoriesByExternalRef` manteniendo la cobertura de `parseExternalRefsInput` y del tablero de 7 columnas.
- [x] 3.2 Actualizar `src/modules/board/__tests__/BoardView.test.tsx`: verificar que `BoardView` envía `external_ref` y `has_open_questions` al backend y renderiza exactamente las historias devueltas por el servidor sin filtrado local compensatorio sobre `external_ref`.
- [x] 3.3 Actualizar `src/modules/questions/__tests__/questionFormatters.test.ts`: retirar el test de `filterQuestionsLocally` manteniendo la cobertura de `getQuestionAnswerSourceMeta` (`NPF-36.2`) y `mapQuestionsLoadError` (incluido `422`).
- [x] 3.4 Actualizar `src/services/__tests__/questionsService.test.ts`: cubrir serialización de `phase` y `q` en `/questions` y `/questions/summary` (incluyendo trim/uppercase y omisión de `ALL`/blancos, manteniendo `status` fuera de `/summary` y `answer_source` de `NPF-36.2`).
- [x] 3.5 Actualizar `src/modules/questions/__tests__/QuestionsInboxView.test.tsx`: verificar que cambiar `phase` y escribir `q` (con debounce) reconsulta `getQuestions` y `getQuestionsSummary` con ambos parámetros, que no se muestra el aviso `filtrado local por fase/búsqueda`, que `phase=ALL`/blancos se omiten, que un `422 VALIDATION_ERROR` renderiza `questions-error-state` sanitizado y que la aserción de `answer_source: 'HUMAN_WEB'` (`NPF-36.2`) sigue en verde.

## 4. Actualización Documental (`npf-doc-technical-design`)

- [x] 4.1 Actualizar `C:\Users\ahenr\Project\np-factory\npf-doc-technical-design\docs\05-frontend-web.md`: documentar la delegación SQL de `phase`/`q` en §3.2 y de `external_ref`/`has_open_questions` en §3.3 (retirando las notas de deuda y respaldos locales), alinear la nota ilustrativa de rango `stitch_synced` en §5.1 (incluir `NPF-36.2` y revisión de solo lectura `NPF-40.2`) y actualizar las notas de las filas 7 (`node_e1430b2a3b5e4496bbfa52dc9445002c`) y 8 (`node_e87a37a23ec740b99cab3d42ee969ed0`).
- [x] 4.2 Actualizar `C:\Users\ahenr\Project\np-factory\npf-doc-technical-design\docs\06-roadmap.md`: corregir en Fase 4 el conteo histórico `55` -> `62` tests, actualizar Fase 2 `migrations/001..021` -> `migrations/001..026`, marcar `NPF-41` como `[x]` (ya `DONE` / `NPF-41.1` `ARCHIVED`), y dejar `NPF-40` listo para marcarse `[x]` únicamente en el cierre final cuando `NPF-40.1` y `NPF-40.2` estén ambos verificados/archivados (o marcar `[x]` solo si `NPF-40.1` ya figura `ARCHIVED`).

## 5. Verificación Final y Calidad (`[Q3]`)

- [x] 5.1 Ejecutar `.\node_modules\.bin\vitest.cmd run --testTimeout=15000` en `npf-web-core-manager` y confirmar el 100% de la suite en verde sin regresiones (incluyendo `NPF-36.2`).
- [x] 5.2 Ejecutar `npm run build` (`tsc && vite build`) y `openspec validate "adopt-backend-stories-and-questions-filters" --strict` en `npf-web-core-manager`, dejando 0 errores de tipos, compilación y validación.
