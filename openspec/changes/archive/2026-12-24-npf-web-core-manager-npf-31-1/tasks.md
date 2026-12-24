# Tasks — `npf-web-core-manager-npf-31-1` (`NPF-31.1`)

## 1. Contratos TypeScript, Servicio y Hooks
- [x] 1.1 Ampliar tipos de Preguntas Abiertas en `src/types/index.ts`
  > Añadir `QuestionStatus`, `QuestionStatusFilter`, `QuestionPhase` (`DISCOVERY | PROPOSAL | SPECS | DESIGN | TASKS | APPLY`), `QuestionSummaryResponse`, `QuestionsListParams`, `QuestionsSummaryParams` y extender `OpenQuestion` con `project_key`, `story_key`, `change_key`, `repository_name`, `answered_by_user_id`, `answered_by` (`ActorSummary | null`), `applied_at`, `applied_note` y `applied_files` (`string[]`).
- [x] 1.2 Actualizar `src/services/questionsService.ts` con `getQuestionsSummary` y serialización segura
  > Tipar `getQuestions(params?)` omitiendo valores vacíos/`ALL` y serializando `is_blocking`, añadir `getQuestionsSummary(params?)` sobre `GET /api/v1/questions/summary` con normalización numérica defensiva para `ALL`/`OPEN`/`ANSWERED`/`APPLIED`/`DISMISSED`, y usar `encodeURIComponent(questionId)` en `answerQuestion` y `dismissQuestion`.
- [x] 1.3 Actualizar `src/hooks/useQuestionsInboxQuery.ts` con `useQuestionsSummaryQuery`
  > Mantener prefijo `['questions']` (`['questions', 'list', params]` y `['questions', 'summary', params]`) para aprovechar las invalidaciones SSE existentes en `RealtimeEventsContext.tsx` (`question.created` y `stream.reset`) junto a `useRealtimeRefetchInterval(4000)`.

## 2. Helpers de Dominio UI, RBAC y Sanitización
- [x] 2.1 Crear `src/modules/questions/questionFormatters.ts`
  > Incluir metadatos de estados (`OPEN`, `ANSWERED`, `APPLIED`, `DISMISSED`), opciones de fase (`DISCOVERY`, `PROPOSAL`, `SPECS`, `DESIGN`, `TASKS`, `APPLY`), `filterQuestionsLocally(questions, { phase, q })`, `resolveSelectedOptionLabels(question)`, `canAnswerQuestionForProject(profile, isProfileError, projectKey)` *fail-closed* (`OWNER | ARCHITECT | is_system_admin`, y solo `is_system_admin` si `projectKey` es nulo, `[S2]`), `mapQuestionsLoadError` y `mapQuestionActionError` sanitizados (`[S1]`).

## 3. Componentes de Bandeja, Tarjeta y Formulario (Stitch `node_e1430b2a3b5e4496bbfa52dc9445002c`)
- [x] 3.1 Actualizar `src/modules/questions/QuestionAnswerForm.tsx`
  > Usar `<input type="radio">` / `<input type="checkbox">` accesibles para `SINGLE_SELECT` / `MULTI_SELECT`, `textarea` para `FREE_TEXT` o matices adicionales, badge exacto `Recomendado por Antigravity`, validación que impide envíos vacíos, confirmación inline en dos pasos (`data-container="question-dismiss-confirm"`), bloqueo por `!canAnswer` o `isArchived`, y preservación del borrador ante errores sanitizados.
- [x] 3.2 Actualizar `src/modules/questions/QuestionInteractiveCard.tsx`
  > Renderizar cabecera con claves legibles enlazadas a rutas SPA reales URL-encoded (`project_key`, `story_key`, `change_key`, `repository_name`), `phase`, badge `Bloqueante`, estado, `asked_by`/`created_at`, contexto Markdown seguro vía `SafeMarkdownContent`, respuesta registrada con etiquetas resueltas y `answered_by` (`ActorSummary`), bloque `data-container="question-applied-trace"` (`applied_note`, `applied_at`, chips monospace `applied_files`) en `APPLIED`, estado `DISMISSED` en solo lectura y banner `data-container="question-card-error"` (`role="alert"`).
- [x] 3.3 Refactorizar `src/modules/questions/QuestionInboxList.tsx` manteniendo compatibilidad embebida
  > Soportar modo global (props controladas con contadores `summary`, selectores Proyecto/Repositorio/Fase, switch `Solo Bloqueantes`, búsqueda `q` con indicador `Mostrando X de Y`, `Limpiar filtros`, estados vacíos y `questions-filter-bar`) y modo embebido retrocompatible para `StoryDetailSheet.tsx`; invalidar `['questions']`, `['stories']`, `['changes']`, `['projects']`, `['projects_summary']` y `['project_dashboard']` al responder o descartar.
- [x] 3.4 Crear `src/modules/questions/QuestionsInboxView.tsx` y conectar `/questions` en `src/App.tsx`
  > Leer y sincronizar `?project=` y `?status=` con `useSearchParams` (`replace: true`, default `OPEN`, reset de `repository_name` al cambiar proyecto), cargar proyectos con `limit: 200` y repositorios del proyecto seleccionado, integrar `useUserProfileQuery()` y `project.status === 'ARCHIVED'`, implementar `questions-header`, `questions-readonly-banner`, `questions-loading-state`, `questions-empty-state` (global vs filtrado) y `questions-error-state` con `Reintentar` (sin switcher simulado ni IP fija), y delegar `/questions` desde `src/App.tsx`.
- [x] 3.5 Pasar contexto RBAC y `isArchived` desde `src/modules/stories/StoryDetailSheet.tsx`
  > Enviar `embedded`, `projectKey={effectiveProjectKey}` e `isArchived={effectiveIsArchived}` a `<QuestionInboxList />` para mantener consistencia de permisos en la pestaña de Preguntas del drawer.

## 4. Documentación Canónica Stitch (`[A4](d)`)
- [x] 4.1 Actualizar `npf-doc-technical-design/docs/05-frontend-web.md` (§3.2, §4, §5.1 fila 7 y §5.2)
  > Documentar la implementación de `NPF-31.1`, los módulos `QuestionsInboxView.tsx` y `questionFormatters.ts`, el hook `useQuestionsSummaryQuery`, la deuda backend de `phase`/`q` en `npf-svc-core-manager`, las 13 divergencias declaradas `[A4](d)` frente a `node_e1430b2a3b5e4496bbfa52dc9445002c` y todos los contenedores `data-container` adicionales en `kebab-case`.

## 5. Pruebas Automatizadas y Verificación (`[Q3]`, `[Q4]`)
- [x] 5.1 Añadir tests unitarios de `questionsService` y `questionFormatters`
  > Crear `src/services/__tests__/questionsService.test.ts` y `src/modules/questions/__tests__/questionFormatters.test.ts` cubriendo serialización/omisión de params, normalización de `/questions/summary`, `filterQuestionsLocally`, `resolveSelectedOptionLabels`, RBAC *fail-closed* `ARCHITECT+` (incluido `projectKey` nulo) y mapeo de errores sanitizados.
- [x] 5.2 Añadir tests de componentes para `QuestionInteractiveCard` y `QuestionsInboxView`
  > Crear `src/modules/questions/__tests__/QuestionInteractiveCard.test.tsx` y `src/modules/questions/__tests__/QuestionsInboxView.test.tsx` cubriendo: carga con `?project=NPF&status=OPEN`, contadores reales de 5 chips, cambio de proyecto limpiando repo, filtrado local `phase`/`q` con nota `Mostrando X de Y`, `Limpiar filtros`, claves legibles URL-encoded, badge `Recomendado por Antigravity`, trazabilidad `applied_files`/`applied_note`, confirmación `question-dismiss-confirm`, RBAC `VIEWER`/`DEVELOPER`/perfil en error, bloqueo `ARCHIVED`, preservación de borrador en `403`/`409` y estados `loading`/`empty`/`error` con `Reintentar`.
- [x] 5.3 Verificar integración existente (`AppAuthIntegration.test.tsx` y `StoryDetailSheet.test.tsx`), suite Vitest y build
  > Ajustar el mock de `/questions/summary` en `src/__tests__/AppAuthIntegration.test.tsx` si corresponde, ejecutar `npm test` (Vitest) y `npm run build` (`tsc && vite build`) en `npf-web-core-manager` con resultado verde.
