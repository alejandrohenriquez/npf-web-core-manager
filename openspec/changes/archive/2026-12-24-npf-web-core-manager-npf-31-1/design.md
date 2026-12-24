# Design — `npf-web-core-manager-npf-31-1` (`NPF-31.1`)

> **Historia padre**: `NPF-31` | **Change**: `NPF-31.1` (`npf-web-core-manager`)
> **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`)
> **Pantalla Stitch de referencia**: `node_e1430b2a3b5e4496bbfa52dc9445002c` (*Bandeja de Preguntas Abiertas - OD*)
> **Principios constitucionales**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A2]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q3]`, `[Q4]`

## Context

La vista `/questions` actual en `npf-web-core-manager` consta de:
- `QuestionsView` embebida en `src/App.tsx:26-48` (llama `useQuestionsInboxQuery()` sin argumentos y no tiene estado de error ni `useSearchParams`).
- `src/services/questionsService.ts` (`getQuestions`, `answerQuestion`, `dismissQuestion`; falta `getQuestionsSummary`).
- `src/hooks/useQuestionsInboxQuery.ts` (`queryKey: ['questions', filters]`, `useRealtimeRefetchInterval(4000)`).
- `src/modules/questions/{QuestionInboxList,QuestionInteractiveCard,QuestionAnswerForm}.tsx`.
- Consumidor adicional: `src/modules/stories/StoryDetailSheet.tsx:602` (`<QuestionInboxList questions={storyQuestions} />`).
- Enlaces entrantes existentes que ya pasan `?project=` (y `?status=`):
  - `src/modules/projects/ProjectDashboardCard.tsx:99` → `/questions?project=${encodedKey}`
  - `src/modules/projects/ProjectOperationsDashboard.tsx:573,749` → `/questions?project=${dashboard.project_key}`
  - `src/modules/notifications/notificationUtils.ts:189` → `/questions?project=${encodedKey}`
  - `npf-svc-core-manager/app/telegram.py:276` → `/questions?project=${project_key}&status=OPEN`

### Contratos reales verificados en `npf-svc-core-manager` (`[D1]`, `[A1]`, `[A3]`)

| Endpoint | Query params / Body | Respuesta | RBAC / Reglas |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/questions` (`app/api.py:3805-3847`) | `status` (`ALL\|OPEN\|ANSWERED\|APPLIED\|DISMISSED`, `422` si inválido), `project_key`, `repository_name`, `story_ref`, `change_ref`, `is_blocking` (`bool`). **Sin paginación, sin `phase`, sin `q`.** | `List[QuestionResponse]` ordenado por `created_at DESC` | `VIEWER` sobre el proyecto si se pasa `project_key`/`story_ref`/`change_ref`; sin filtro solo devuelve proyectos con membresía (o todos si `is_system_admin`). Si `repository_name` se especifica, hace `JOIN Change -> ProjectRepository` (excluye preguntas sin `change_id`). |
| `GET /api/v1/questions/summary` (`app/api.py:3850-3890`) | `project_key`, `repository_name`, `story_ref`, `change_ref`, `is_blocking`. **Sin `status`, sin `phase`, sin `q`.** | `QuestionSummaryResponse { ALL, OPEN, ANSWERED, APPLIED, DISMISSED }` | Mismo `_apply_question_scope_filters`. Devuelve todos en `0` si el usuario no-admin no tiene membresías. |
| `PATCH /api/v1/questions/{question_id}/answer` (`app/api.py:4008-4089`) | `{ selected_options?: Any[], answer_text?: string }` | `QuestionResponse` (`status: "ANSWERED"`, `answered_by: ActorSummary`) | `ARCHITECT+` en el proyecto (o `is_system_admin` si `target_project_id is None`), `409 PROJECT_ARCHIVED_READ_ONLY` si el proyecto está `ARCHIVED`, `404 QUESTION_NOT_FOUND`. |
| `PATCH /api/v1/questions/{question_id}/dismiss` (`app/api.py:4190-4235`) | Sin body | `QuestionResponse` (`status: "DISMISSED"`) | `ARCHITECT+` en el proyecto (o `is_system_admin` si `target_project_id is None`), `409 PROJECT_ARCHIVED_READ_ONLY` si `ARCHIVED`, `404 QUESTION_NOT_FOUND`. |
| `GET /api/v1/projects` (`app/api.py:897`) | `limit` (`1..200`, **default 50, máx 200**) | `PaginatedResponse[Project]` | Solo proyectos visibles al usuario. |
| `GET /api/v1/projects/{project_ref}/repositories` (`app/api.py:1315`) | `q`, `github_status` | `ProjectRepository[]` | `VIEWER+`. |

**Nota de `QuestionResponse` (`app/schemas.py:854-880`)**:
Incluye `id`, `project_id`, `project_key`, `story_id`, `story_key`, `change_id`, `change_key`, `repository_name`, `phase`, `question_type`, `question_text`, `question`, `context`, `is_blocking`, `options`, `selected_options`, `answer_text`, `status`, `asked_by`, `answered_by_user_id`, `answered_by: ActorSummary | null`, `created_at`, `answered_at`, `applied_at`, `applied_note`, `applied_files: string[]`.

**Deuda backend documentada (`npf-svc-core-manager`)**:
- `GET /api/v1/questions` y `GET /api/v1/questions/summary` aún no aceptan `phase` ni `q`. Dado que `/questions` no está paginado (`List[QuestionResponse]`), el filtrado cliente de `phase` y `q` es **sin pérdida** (a diferencia de `NPF-30.1`). Queda registrado como mejora futura en `npf-svc-core-manager` añadir `phase` y `q` SQL en ambos endpoints.

## Goals / Non-Goals

**Goals:**
- Alinear `/questions` visual y funcionalmente con Stitch `node_e1430b2a3b5e4496bbfa52dc9445002c`, preservando todos los `data-container` canónicos y documentando explícitamente cada divergencia `[A4](d)`.
- Explotar al 100% los campos enriquecidos de `NPF-8.1` (`project_key`, `story_key`, `change_key`, `repository_name`, `answered_by`, `applied_at`, `applied_note`, `applied_files`, `/questions/summary`).
- Garantizar RBAC *fail-closed* `ARCHITECT+`, bloqueo `ARCHIVED`, confirmación de descarte, validación de respuestas no vacías y errores sanitizados (`[S1]`, `[S2]`).
- Mantener compatibilidad completa con `StoryDetailSheet.tsx` y `RealtimeEventsContext.tsx`.

**Non-Goals:**
- Modificar `npf-svc-core-manager`, `Header.tsx`, `RealtimeEventsContext.tsx` o Stitch `DESIGN_V2`.
- Añadir acción web `PATCH /questions/{id}/apply` (exclusiva del agente sobre disco, `[D3]`).
- Paginación artificial en cliente (el contrato backend no pagina `/questions`).

## Architecture & Flow

```mermaid
flowchart LR
    URL["/questions?project=&status="] --> VIEW["QuestionsInboxView"]
    VIEW -->|"GET /projects?limit=200"| PROJS["Selector + Map(ARCHIVED)"]
    VIEW -->|"si project != ''\nGET /projects/:key/repositories"| REPOS["Selector Repositorio"]
    VIEW -->|"GET /questions\n(status, project_key, repository_name, is_blocking)"| QLIST["useQuestionsInboxQuery"]
    VIEW -->|"GET /questions/summary\n(project_key, repository_name, is_blocking)"| QSUM["useQuestionsSummaryQuery"]
    VIEW -->|"GET /users/me"| RBAC["canAnswerQuestionForProject\n(ARCHITECT+ fail-closed)"]
    QLIST --> LOCAL["filterQuestionsLocally\n(phase, q debounced 250ms)"]
    LOCAL --> LIST["QuestionInboxList"]
    QSUM --> LIST
    LIST --> CARD["QuestionInteractiveCard\n(claves, SafeMarkdown, applied-trace)"]
    CARD --> FORM["QuestionAnswerForm\n(PATCH answer / dismiss)"]
    STORY["StoryDetailSheet"] -.->|"modo embebido"| LIST
```

## Decisions

### 1. Extracción de `QuestionsInboxView` y separación de responsabilidades
- **Decisión**: Mover `QuestionsView` fuera de `src/App.tsx` hacia `src/modules/questions/QuestionsInboxView.tsx` y centralizar lógica pura en `src/modules/questions/questionFormatters.ts`.
- **Motivo**: Mantiene `App.tsx` ligero y sigue el patrón de `BoardView`, `RepositoriesMapView`, `ConstitutionView`, `NotificationsView` y `ProjectWizardView`.

### 2. Query Keys compatibles con `RealtimeEventsContext` sin modificarlo
- **Decisión**:
  - `useQuestionsInboxQuery(params)` usa `queryKey: ['questions', 'list', normalizedParams]`.
  - `useQuestionsSummaryQuery(params)` usa `queryKey: ['questions', 'summary', normalizedParams]`.
- **Motivo**: `RealtimeEventsContext.tsx` ya ejecuta `queryClient.invalidateQueries({ queryKey: ['questions'] })` ante `question.created` y `stream.reset`. Al compartir el prefijo `'questions'`, ambos queries se refrescan automáticamente sin tocar SSE ni la spec `realtime-sse-client`.
- **Nota sobre `AppAuthIntegration.test.tsx`**: La prueba `src/__tests__/AppAuthIntegration.test.tsx:146,332` intercepta `url.includes('/questions')` devolviendo `[]`. Para evitar que un array inesperado cause `NaN` o error al renderizar `/questions`, `questionsService.getQuestionsSummary` normalizará campos faltantes/no numéricos a `0` (patrón análogo a `projectsService.getProjectsPage:118-131`), y además se verificará/actualizará el mock de `/questions/summary` en `AppAuthIntegration.test.tsx`.

### 3. Estrategia de filtros (servidor vs cliente) y contadores
- **Filtros enviados al backend**:
  - `GET /api/v1/questions`: `status` (omitido si `'ALL'`), `project_key`, `repository_name`, `is_blocking` (solo `'true'` cuando el switch está activo; se omite si `false`).
  - `GET /api/v1/questions/summary`: `project_key`, `repository_name`, `is_blocking` (nunca `status`).
- **Filtros aplicados en cliente (`filterQuestionsLocally`)**:
  - `phase`: `'ALL' | 'DISCOVERY' | 'PROPOSAL' | 'SPECS' | 'DESIGN' | 'TASKS' | 'APPLY'` (incluye `TASKS` para alinear con `src/types/index.ts:522` y evitar ocultar preguntas existentes).
  - `q` (con *debounce* `250 ms`): coincidencia *case-insensitive* sobre `question_text`/`question`, `context`, `project_key`, `story_key`, `change_key`, `repository_name`, `applied_note` y `applied_files`.
- **Transparencia de contadores**: Los chips de estado muestran siempre los contadores reales del servidor (`summary.ALL`, `summary.OPEN`, `summary.ANSWERED`, `summary.APPLIED`, `summary.DISMISSED`). Cuando `phase !== 'ALL'` o `q.trim() !== ''`, se renderiza una nota discreta encima de `questions-cards-list` indicando `"Mostrando X de Y en este estado (filtrado local por fase/búsqueda)"`.
- **URL params**:
  - Se leen `project` y `status` al montar y reaccionar a cambios de URL. `status` por defecto es `'OPEN'` cuando falta o no es válido (preservando el default actual y `telegram.py:276`).
  - Al cambiar de proyecto se limpia `repository_name` y se actualiza `?project=` (`replace: true`).
  - Al pulsar `Limpiar filtros` se limpia `project`, `repository_name`, `phase='ALL'`, `onlyBlocking=false`, `q=''`, y se establece `status='ALL'` para garantizar visibilidad inmediata de cualquier pregunta existente.

### 4. Selector de repositorios sin endpoint global y sin N+1
- Si hay `project_key` seleccionado: consultar `projectsService.getRepositories(project_key)` (`['repositories', project_key, 'options']`) para listar todos los repositorios del proyecto.
- Si NO hay `project_key`: derivar las opciones únicas ordenadas desde `questions.map(q => q.repository_name)` (más el valor seleccionado actual si no está presente). Evita hacer N peticiones a todos los proyectos.

### 5. RBAC *fail-closed* `ARCHITECT+` y bloqueo `ARCHIVED` por tarjeta (`[S2]`)
- `canAnswerQuestionForProject(profile, isProfileError, projectKey)`:
  - Retorna `false` si `!profile || isProfileError`.
  - Si `profile.is_system_admin`, retorna `true`.
  - Si `!projectKey` (pregunta global sin proyecto asociado), retorna `false` (alineado con `npf-svc-core-manager/app/api.py:4035-4041, 4217-4223`, donde solo `is_system_admin` puede responder o descartar).
  - Busca `membership` en `profile.project_memberships` por `project_key` (*case-insensitive*) y permite solo `OWNER` o `ARCHITECT`.
- Estado `ARCHIVED`:
  - Se construye `projectStatusByKey: Map<string, Project>` desde `GET /api/v1/projects?limit=200`.
  - En modo embebido (`StoryDetailSheet`), se aceptan `projectKey?: string` e `isArchived?: boolean` opcionales (manteniendo compatibilidad retroactiva si no se pasan).
  - Si el proyecto seleccionado en `/questions` está `ARCHIVED` o el usuario no tiene `ARCHITECT+` en ese proyecto (o `profileQuery.isError`), se renderiza `questions-readonly-banner`.
  - En cada `question-card` `OPEN`, `canMutate = !isProfileLoading && canAnswer && !isProjectArchived`. Si `!canMutate`, los controles de `QuestionAnswerForm` se deshabilitan con mensaje contextual claro.

### 6. Enlaces legibles y resolución segura de opciones y trazabilidad
- Enlaces dentro de `question-card` (solo cuando `question.project_key` está definido; todos con `encodeURIComponent`):
  - Proyecto: `/projects/${encodeURIComponent(projectKey)}`
  - Historia: `/projects/${encodeURIComponent(projectKey)}?story=${encodeURIComponent(storyKey)}`
  - Change: `/projects/${encodeURIComponent(projectKey)}/changes/${encodeURIComponent(changeKey)}`
  - Repositorio: `/projects/${encodeURIComponent(projectKey)}/repositories/${encodeURIComponent(repositoryName)}`
- Opciones `selected_options`: se mapean contra `question.options` (`id` → `label || text || id`). Si el ítem ya es un objeto, se lee `label || text || id`; nunca se muestra `[object Object]`.
- `question-applied-trace`: exclusivo para `status === 'APPLIED'`; muestra `applied_note`, `applied_at` formateado y chips monospace de `applied_files` (sin inventar hipervínculos a disco, `[D3]`).
- `SafeMarkdownContent`: se reutiliza para `question.context`, evitando duplicar lógica Markdown y asegurando bloques ```` ```mermaid ```` como fuente monospace (`[A3]`).
- `QuestionAnswerForm`:
  - `SINGLE_SELECT`: `<input type="radio">` accesible; `MULTI_SELECT`: `<input type="checkbox">` accesible; `FREE_TEXT`: `<Textarea>`.
  - Badge exacto en opción recomendada: **`Recomendado por Antigravity`**.
  - Validación de envío: en `FREE_TEXT` exige `answer_text.trim().length > 0`; en `SINGLE_SELECT`/`MULTI_SELECT` exige al menos 1 opción o `answer_text.trim().length > 0`.
  - Confirmación de descarte: primer clic en `Descartar` abre `question-dismiss-confirm` (`Confirmar descarte` / `Cancelar`).
  - Errores `answer`/`dismiss`: se muestran sanitizados en `question-card-error` sin borrar el borrador.
  - Invalidación tras éxito: `['questions']`, `['stories']`, `['changes']`, `['projects']`, `['projects_summary']`, `['project_dashboard']`.

### 7. Compatibilidad embebida en `StoryDetailSheet.tsx`
`QuestionInboxList` conservará la firma retrocompatible `{ questions: OpenQuestion[] }` y añadirá props opcionales (`embedded?: boolean`, `summary?: QuestionSummaryResponse`, `filters?: ...`, `projectStatusByKey?: ...`, `projectKey?: string`, `isArchived?: boolean`, etc.). En modo embebido (`StoryDetailSheet`), mantiene sus chips locales sobre `questions` sin requerir filtros de Proyecto/Repositorio ni sincronización con URL. `StoryDetailSheet.tsx:602` pasará `embedded`, `projectKey={effectiveProjectKey}` e `isArchived={effectiveIsArchived}`.

## Divergencias Declaradas frente a Google Stitch (`[A4](d)`)

Sin ediciones remotas HTML en `projects/17060361252442863318` (`DESIGN_V2` rechaza `stitch:edit_screens` y el CLI no está autenticado). Pantalla de referencia: `node_e1430b2a3b5e4496bbfa52dc9445002c` (*Bandeja de Preguntas Abiertas - OD*).

| # | Aspecto | Mockup Stitch | Implementación React (`NPF-31.1`) | Motivo |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `Header` global | Topbar estática con `CORE MANAGER v1.4.0`, switcher `OD`/`P12NT`, badge `3`, IP `192.168.31.30:8010`, avatar `AT` y drawer móvil fijo | `Header.tsx` vivo con sesión real, host dinámico y navegación global | Evitar datos/switchers simulados; coherencia con `NPF-28.1`..`NPF-33.2` |
| 2 | Cabecera `questions-header` | Fija `OD · OpenData · /workspace/opendata` | Dinámica: global (`Todos los proyectos`) o proyecto filtrado (`<KEY> · <Nombre>` + `workspace_path` + volver al Cockpit) | Vista global multi-proyecto real |
| 3 | Switcher de simulación | Pills `Datos \| Vacío \| Error red` (`.q-state-pill`) | Eliminado; estados reales derivados de TanStack Query | No simular estados en producción |
| 4 | Error de red | Texto fijo `192.168.31.30:8010` | `questions-error-state` sanitizado con `mapQuestionsLoadError`, `Reintentar` y enlace contextual a `/settings` cuando hay proyecto | `[S1]` y despliegue agnóstico de entorno |
| 5 | Chips de estado | 4 chips (`Todas`, `OPEN`, `ANSWERED`, `APPLIED`) | 5 chips con contadores reales de `/questions/summary`, incluyendo `Descartadas (DISMISSED)` y etiquetas en español (`Pendientes (OPEN)`, `Por aplicar (ANSWERED)`, `Aplicadas (APPLIED)`, `Descartadas (DISMISSED)`) | `QuestionSummaryResponse` incluye `DISMISSED` y criterios `NPF-31` |
| 6 | Controles `questions-filter-bar` | Solo chips de estado + búsqueda | Añade selectores `Proyecto` (`?project=`), `Repositorio`, `Fase` (`DISCOVERY`/`PROPOSAL`/`SPECS`/`DESIGN`/`TASKS`/`APPLY`), switch `Solo Bloqueantes`, búsqueda `q` con debounce y `Limpiar filtros` | Contrato `NPF-8.1` y criterios `NPF-31` |
| 7 | Enlaces en `question-card` | Rutas `.html` estáticas (`CockpitAltaSintesis.html`, etc.) | Rutas React reales URL-encoded (`/projects/:key`, `?story=`, `/changes/:ref`, `/repositories/:repo`) + fase + `Bloqueante` + `asked_by` | Navegación SPA real |
| 8 | Badge de recomendación | Texto corto `Recomendada` | Badge exacto `Recomendado por Antigravity` | Criterio explícito de `NPF-31` y `05-frontend-web.md` §3.2 |
| 9 | Tipos de pregunta y descarte | Solo radio + botón `Enviar respuesta` | Soporte `SINGLE_SELECT`, `MULTI_SELECT`, `FREE_TEXT`, validación no vacío, `Descartar` con `question-dismiss-confirm` en 2 pasos | Contrato `QuestionResponse` y prevención de descarte accidental |
| 10 | Trazabilidad `APPLIED` y autoría | Frase fija *"Aplicada en el spec y código de od-web-core-manager · Hace 2 días"* | `answered_by` (`ActorSummary`) + `question-applied-trace` real con `applied_note`, `applied_at` y chips monospace `applied_files` | Contrato `NPF-8.1` y `[D2]`/`[D3]` |
| 11 | RBAC y solo lectura | No simulado en mockup | Guarda *fail-closed* `ARCHITECT+` + bloqueo `ARCHIVED` (`questions-readonly-banner` y controles deshabilitados) | `[S2]` |
| 12 | Iconografía y tokens | `Material Symbols Outlined` y tokens MD3 (`primary-fixed`, `tertiary-fixed`, etc.) | `lucide-react` + tokens Tailwind `slate-*`/`indigo-*`/`amber-*`/`emerald-*`/`red-*` | Estándar de `npf-web-core-manager` |
| 13 | Contenedores `data-container` adicionales | Solo `questions-view`, `questions-filter-bar`, `questions-cards-list`, `question-card` (+ shell) | Añade `questions-header`, `questions-inbox`, `questions-readonly-banner`, `questions-loading-state`, `questions-empty-state`, `questions-error-state`, `question-answer-form`, `question-card-error`, `question-dismiss-confirm`, `question-applied-trace` | Trazabilidad de estados/acciones interactivas (`[A4]`) |

## Risks / Trade-offs

- **Riesgo**: Un proyecto con >200 proyectos podría truncar el selector de proyectos.
  - *Mitigación*: `limit: 200` es el máximo permitido por `npf-svc-core-manager/app/api.py:898`; si el usuario accede con `?project=FOO` que no esté en el array, el selector conserva un `<option value="FOO">FOO</option>` dinámico para no romper la URL ni el filtro.
- **Riesgo**: `GET /api/v1/questions` con `repository_name` excluye preguntas sin `change_id` en el backend (JOIN interno).
  - *Mitigación*: comportamiento correcto del dominio (una pregunta sin change no pertenece a un repositorio); no se duplica lógica ni se altera `npf-svc-core-manager`.
- **Riesgo**: La vista global sin filtro de proyecto no tiene endpoint global de repositorios.
  - *Mitigación*: opciones de repositorio derivadas de los registros devueltos (más el valor seleccionado si ya estaba activo); al elegir un proyecto se consulta `GET /api/v1/projects/{key}/repositories`.
- **Riesgo**: Tests existentes que interceptan `/questions` devolviendo `[]` (como `AppAuthIntegration.test.tsx`).
  - *Mitigación*: normalización segura en `questionsService.getQuestionsSummary` y verificación/ajuste explícito del mock en `AppAuthIntegration.test.tsx`.
- **Riesgo**: Filtrado local de `phase` / `q` no coincide con los conteos globales del servidor en los chips.
  - *Mitigación*: se muestra explícitamente `Mostrando X de Y en este estado` cuando `phase` o `q` están activos, preservando los contadores reales del alcance desde `/questions/summary`.
