# Proposal

> **Historia padre**: `NPF-31` (`NPF-E2` — Enriquecimiento de Contratos Core, Cockpit, Kanban y Constitución)
> **Change**: `NPF-31.1` (`npf-web-core-manager`)
> **Dependencias cerradas**: `NPF-8` (`DONE` — `NPF-8.1` enriquecimiento de Preguntas Abiertas con claves legibles, `GET /api/v1/questions/summary`, `answered_by`, `applied_note` y `applied_files` en `npf-svc-core-manager`), `NPF-18` (`DONE` — `NPF-18.1` inicio de sesión local y guarda de sesión en `npf-web-core-manager`)
> **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`)
> **Pantalla Stitch de referencia**: `node_e1430b2a3b5e4496bbfa52dc9445002c` (*Bandeja de Preguntas Abiertas - OD*)
> **Referencias de diseño**: `npf-doc-technical-design/docs/05-frontend-web.md` (§3.2, §3.9, §4, §5.1 fila 7, §5.2), `npf-doc-technical-design/docs/09-glosario.md` y contratos vivos en `npf-svc-core-manager/app/{api,domain,models,schemas,telegram}.py`
> **Principios constitucionales aplicables**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A2]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q3]`, `[Q4]`

## Why

Aunque `npf-svc-core-manager` ya expone el contrato enriquecido de Preguntas Abiertas desde `NPF-8.1` (`project_key`, `story_key`, `change_key`, `repository_name`, `answered_by`, `applied_at`, `applied_note`, `applied_files`, filtros `status`/`project_key`/`repository_name`/`story_ref`/`change_ref`/`is_blocking` y `GET /api/v1/questions/summary`), la vista `/questions` y sus componentes en `npf-web-core-manager` siguen operando con una implementación mínima heredada:

1. `QuestionsView` (hoy embebida en `src/App.tsx`) invoca `useQuestionsInboxQuery()` sin parámetros, no lee ni sincroniza `?project=` (usado ya por `ProjectDashboardCard`, `ProjectOperationsDashboard`, `notificationUtils` y `telegram.py`) ni `?status=` (usado por `telegram.py`), no muestra estados `error` ni `empty` diferenciados, y no consume `GET /api/v1/questions/summary`.
2. `QuestionInboxList.tsx` solo ofrece 3 chips sin contadores (`Pendientes`, `Respondidas` agrupando `ANSWERED` + `APPLIED`, `Todas`) y el switch `Solo Bloqueantes`. No separa `Por aplicar (ANSWERED)`, `Aplicadas (APPLIED)` ni `Descartadas (DISMISSED)`, ni incorpora filtros por Proyecto, Repositorio, Fase o búsqueda textual.
3. `QuestionInteractiveCard.tsx` no muestra las claves legibles (`project_key`, `story_key`, `change_key`, `repository_name`), no enlaza a las rutas reales de la SPA, no muestra `asked_by` ni `answered_by`, resuelve `selected_options` con `.join(', ')` sin mapear etiquetas, no renderiza la trazabilidad `applied_note` / `applied_at` / `applied_files` en preguntas `APPLIED`, y no sanitiza ni maneja errores al responder o descartar.
4. `QuestionAnswerForm.tsx` permite enviar respuestas vacías, usa `<div>` clicables en lugar de controles `radio`/`checkbox` accesibles, descarta preguntas en un solo clic sin confirmación, carece de RBAC *fail-closed* (`ARCHITECT+` / `is_system_admin` según `npf-svc-core-manager/app/api.py:4031-4041, 4212-4223`) y no bloquea acciones en proyectos `ARCHIVED` (`409 PROJECT_ARCHIVED_READ_ONLY`, `[S2]`).
5. **Hallazgo contractual verificado en `npf-svc-core-manager` (`[D1]`)**:
   - `GET /api/v1/questions` (`app/api.py:3805-3847`) y `GET /api/v1/questions/summary` (`app/api.py:3850-3890`) aceptan `status` (solo list), `project_key`, `repository_name`, `story_ref`, `change_ref` e `is_blocking`, y **no** están paginados (`List[QuestionResponse]`).
   - Ninguno de los dos endpoints acepta todavía los parámetros `phase` ni `q`. Dado que la respuesta de `GET /api/v1/questions` es **completa (sin truncamiento por paginación)**, `NPF-31.1` envía al servidor los filtros soportados (`status`, `project_key`, `repository_name`, `is_blocking`) y aplica `phase` (`DISCOVERY`, `PROPOSAL`, `SPECS`, `DESIGN`, `TASKS`, `APPLY`) y búsqueda textual `q` en cliente sin pérdida de registros ni cambios backend. Se documenta la deuda en `npf-svc-core-manager` para un Change futuro.
   - `GET /api/v1/projects` limita `limit <= 200` (`app/api.py:898`), por lo que la carga del selector de proyectos y mapa de proyectos archivados debe usar `limit: 200`.

## What Changes

- **Contratos TypeScript, servicio y hooks (`[A1]`, `[A3]`, `[D2]`)**:
  - Ampliar `OpenQuestion` en `src/types/index.ts` con los campos reales de `QuestionResponse`: `project_key`, `story_key`, `change_key`, `repository_name`, `answered_by_user_id`, `answered_by` (`ActorSummary | null`), `applied_at`, `applied_note` y `applied_files` (`string[]`). Incorporar `QuestionStatus`, `QuestionStatusFilter`, `QuestionPhase`, `QuestionSummaryResponse`, `QuestionsListParams` y `QuestionsSummaryParams`.
  - Actualizar `src/services/questionsService.ts` para tipar `getQuestions(params?)` (omitiendo vacíos y `ALL`), añadir `getQuestionsSummary(params?)` (`GET /api/v1/questions/summary`) con normalización defensiva de conteos numéricos, y aplicar `encodeURIComponent(questionId)` en `answerQuestion` y `dismissQuestion`.
  - Actualizar `src/hooks/useQuestionsInboxQuery.ts` con `useQuestionsInboxQuery(params?)` (`queryKey: ['questions', 'list', normalizedParams]`) y `useQuestionsSummaryQuery(params?)` (`queryKey: ['questions', 'summary', normalizedParams]`), usando el prefijo `['questions']` ya invalidado por `RealtimeEventsContext.tsx` ante `question.created` y `stream.reset`, y manteniendo `useRealtimeRefetchInterval(4000)`.
- **Helpers de dominio UI, RBAC y sanitización (`src/modules/questions/questionFormatters.ts`)**:
  - Constantes y metadatos de estado (`OPEN`, `ANSWERED`, `APPLIED`, `DISMISSED`) y fases (`DISCOVERY`, `PROPOSAL`, `SPECS`, `DESIGN`, `TASKS`, `APPLY` — incluye `TASKS` por `src/types/index.ts:522` para no ocultar filas reales).
  - Filtrado cliente puro `filterQuestionsLocally(questions, { phase, q })` (solo sobre los dos filtros no declarados en backend).
  - Resolución segura de etiquetas de `selected_options` contra `question.options` (`resolveSelectedOptionLabels`).
  - Guarda RBAC *fail-closed* `canAnswerQuestionForProject(profile, isProfileError, projectKey)` exigiendo `OWNER | ARCHITECT | is_system_admin` (y exigiendo estrictamente `is_system_admin` cuando `projectKey` es nulo, alineado con `app/api.py:4035-4041, 4217-4223`, `[S2]`).
  - Mapeadores de error sanitizados `mapQuestionsLoadError` y `mapQuestionActionError` (`403`, `404`, `409 PROJECT_ARCHIVED_READ_ONLY`, `422`, red, sin IPs fijas ni trazas, `[S1]`).
- **Vista dedicada `QuestionsInboxView` alineada a Stitch `node_e1430b2a3b5e4496bbfa52dc9445002c` (`[A4]`)**:
  - Extraer `QuestionsView` desde `src/App.tsx` hacia `src/modules/questions/QuestionsInboxView.tsx` e integrarla en la ruta `/questions`.
  - Sincronizar `?project=` y `?status=` con `useSearchParams` (`replace: true`), preservando los enlaces entrantes desde `ProjectDashboardCard`, `ProjectOperationsDashboard`, `notificationUtils` y Telegram (`telegram.py:276`).
  - Cargar proyectos con `projectsService.getProjectsPage({ limit: 200 })` para poblar el selector **Proyecto** y conocer el estado `ARCHIVED` de cada proyecto; cuando hay proyecto seleccionado, cargar sus repositorios con `projectsService.getRepositories(selectedProject)`; sin proyecto seleccionado, derivar opciones de repositorio desde los resultados reales sin peticiones N+1 ni datos simulados.
  - Implementar `questions-header` contextual (volver al Cockpit cuando hay `?project=`), `questions-readonly-banner`, `questions-loading-state`, `questions-empty-state` (global vs filtrado con `Limpiar filtros`) y `questions-error-state` con `Reintentar` (sin switcher simulado `Datos | Vacío | Error red`).
- **Barra de filtros, tarjetas y formulario (`QuestionInboxList`, `QuestionInteractiveCard`, `QuestionAnswerForm`)**:
  - `questions-filter-bar`: 5 chips de estado con contadores reales de `summary` (`Todas`, `Pendientes (OPEN)`, `Por aplicar (ANSWERED)`, `Aplicadas (APPLIED)`, `Descartadas (DISMISSED)`), selectores de **Proyecto**, **Repositorio** y **Fase**, switch **Solo Bloqueantes**, búsqueda `q` con *debounce* `250 ms` y acción `Limpiar filtros`. Mantener compatibilidad retroactiva de `QuestionInboxList` para su uso embebido en `StoryDetailSheet.tsx` (pasando `projectKey` y `isArchived`).
  - `question-card`: cabecera con claves legibles enlazadas a rutas reales URL-encoded (`project_key` → `/projects/:key`, `story_key` → `/projects/:key?story=:story`, `change_key` → `/projects/:key/changes/:change`, `repository_name` → `/projects/:key/repositories/:repo`), fase, badge `Bloqueante` y badge de estado; contexto Markdown seguro vía `SafeMarkdownContent`; `asked_by` / `created_at`; bloque de respuesta con etiquetas resueltas, `answered_by` (`ActorSummary`) y `answered_at`; bloque `question-applied-trace` (`applied_note`, `applied_at`, chips monospace `applied_files`) en `APPLIED`; estado `DISMISSED` atenuado en solo lectura; errores sanitizados en `question-card-error`.
  - `question-answer-form`: inputs `radio`/`checkbox` accesibles para `SINGLE_SELECT`/`MULTI_SELECT`, `textarea` para `FREE_TEXT` o matices adicionales, badge exacto **`Recomendado por Antigravity`** en opciones recomendadas, validación para impedir envíos vacíos, confirmación inline en 2 pasos (`question-dismiss-confirm`) antes de descartar, deshabilitación por `!canAnswer` o `isArchived`, e invalidación de `['questions']`, `['stories']`, `['changes']`, `['projects']`, `['projects_summary']` y `['project_dashboard']`.
- **Documentación canónica y trazabilidad Stitch (`[A4](d)`)**:
  - Sin ediciones remotas HTML en Stitch (`DESIGN_V2` rechaza `edit_screens` y el CLI no está autenticado). Todas las divergencias guiadas por contrato y contenedores `data-container` adicionales se declaran explícitamente en `design.md` y se agrega tarea para actualizar `npf-doc-technical-design/docs/05-frontend-web.md` (§3.2, §4, §5.1 fila 7 y §5.2).
- **Pruebas automatizadas (`[Q3]`, `[Q4]`)**:
  - Pruebas Vitest + React Testing Library para `questionsService`, `questionFormatters`, `QuestionAnswerForm`, `QuestionInteractiveCard` y `QuestionsInboxView`, además de verificar compatibilidad con `StoryDetailSheet.test.tsx` y `AppAuthIntegration.test.tsx`.

### Alcance Diferido / No-Objetivos

- **Cambios en `npf-svc-core-manager` o migraciones SQL**: fuera de alcance de `NPF-31.1`. Se documenta la deuda backend para añadir filtros `phase` y `q` server-side en `GET /api/v1/questions` y `GET /api/v1/questions/summary`, así como un eventual endpoint global de repositorios si se requiere.
- **Edición remota HTML en Google Stitch (`stitch:edit_screens` / `stitch:update_screen`)**: excluida por restricciones de `DESIGN_V2` y CLI sin autenticar; trazabilidad garantizada vía `[A4](d)` en `design.md` y `05-frontend-web.md`.
- **Acción web `Marcar como APPLIED` (`PATCH /api/v1/questions/{id}/apply`)**: corresponde exclusivamente al flujo de agente/resolución en disco (`npf-question-resolver`, `[D3]`). La UI solo visualiza la trazabilidad de aplicación.
- **Modificaciones a `Header.tsx` o `RealtimeEventsContext.tsx`**: `Header.tsx` conserva el shell vivo sin datos/switchers de mockup; `RealtimeEventsContext.tsx` ya invalida el prefijo `['questions']` en `question.created` y `stream.reset`.

## Capabilities

### New Capabilities
- `questions-inbox-ui`: Bandeja Global de Preguntas Abiertas en `/questions` (`questions-view`) fiel a Stitch `node_e1430b2a3b5e4496bbfa52dc9445002c`, con filtros multi-criterio (`status`, `project_key` sincronizado con `?project=`, `repository_name`, `phase`, `is_blocking`, búsqueda `q`), contadores reales desde `GET /api/v1/questions/summary`, claves legibles enlazables, autoría `ActorSummary`, trazabilidad `applied_note`/`applied_files`, opciones con badge `Recomendado por Antigravity`, RBAC *fail-closed* `ARCHITECT+`, bloqueo `ARCHIVED`, confirmación de descarte, estados `loading`/`empty`/`error` y trazabilidad `data-container` (`[A4]`).

### Modified Capabilities
- Ninguna (se reutilizan `realtime-sse-client` y `local-web-authentication` sin cambios de contrato).

## Impact

- **`npf-web-core-manager`**:
  - Nuevos: `src/modules/questions/questionFormatters.ts`, `src/modules/questions/QuestionsInboxView.tsx`, y suites Vitest en `src/services/__tests__/questionsService.test.ts` y `src/modules/questions/__tests__/{questionFormatters,QuestionInteractiveCard,QuestionsInboxView}.test.tsx`.
  - Modificados: `src/types/index.ts`, `src/services/questionsService.ts`, `src/hooks/useQuestionsInboxQuery.ts`, `src/modules/questions/QuestionInboxList.tsx`, `src/modules/questions/QuestionInteractiveCard.tsx`, `src/modules/questions/QuestionAnswerForm.tsx`, `src/modules/stories/StoryDetailSheet.tsx` (props opcionales `projectKey` e `isArchived`), `src/App.tsx` (delegar `/questions` a `QuestionsInboxView`) y `src/__tests__/AppAuthIntegration.test.tsx` (solo si requiere mock explícito de `/questions/summary`).
- **`npf-doc-technical-design`**: actualización de `docs/05-frontend-web.md` (§3.2, §4, §5.1 fila 7 y §5.2).
- **`npf-svc-core-manager` y Google Stitch**: sin modificaciones dentro de `NPF-31.1`.
