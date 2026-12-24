# Design: `approval-mode-settings-and-source-badges` (`NPF-36.2`)

> **Historia padre**: `NPF-36` (`NPF-E7`)
> **Backend verificado**: `npf-svc-core-manager/app/{schemas.py,domain.py,api.py}` (`NPF-36.1`, `ARCHIVED`)
> **Constitución**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q2]`, `[Q3]`, `[Q4]`

## 1. Exact Backend Contract (`NPF-36.1`)

Verificado directamente en disco sobre `npf-svc-core-manager`:

| Entidad / Endpoint | Campo | Tipo / Enum | Default / Nulabilidad | Reglas clave |
| :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/projects/{project_ref}/settings` | `approval_mode` | `"HUMAN" \| "REVIEWER_AGENT" \| "AUTO_POLICY"` | `"REVIEWER_AGENT"` (no nulo) | RBAC `VIEWER+`. |
| `PATCH /api/v1/projects/{project_ref}/settings` | `approval_mode` | `"HUMAN" \| "REVIEWER_AGENT" \| "AUTO_POLICY"` (opcional en patch) | **No nulable** (`null` / inválido -> `422 VALIDATION_ERROR`) | RBAC `OWNER` / `is_system_admin`, bloqueado en `ARCHIVED` (`409 PROJECT_ARCHIVED_READ_ONLY`). |
| `POST /api/v1/changes/{change_ref}/artifacts/{artifact_id:path}/approve` | `approval_source` (body opcional) | `"HUMAN_WEB" \| "REVIEWER_AGENT" \| "AUTO_POLICY" \| "SERVICE_TOKEN"` | Web envía `"HUMAN_WEB"` | Principal `user` solo admite omitido/`null`/`"HUMAN_WEB"` (otros -> `422 VALIDATION_ERROR`). |
| `POST /api/v1/changes/{change_ref}/artifacts/{artifact_id:path}/request-changes` | `reason`, `approval_source` (opcional) | Igual enum `ArtifactApprovalSource` | Web envía `"HUMAN_WEB"` | Reutiliza `change_artifacts.approval_source` para la decisión activa `NEEDS_CHANGES` (mutuamente excluyente con `APPROVED`). |
| `ArtifactResponse` | `approval_source` | `ArtifactApprovalSource \| null` | `null` cuando `UNREVIEWED` o pre-`022` | Preservado durante `sync-openspec`; se muestra contextualizado por `review_status`. |
| `PATCH /api/v1/questions/{question_id}/answer` | `selected_options`, `answer_text`, `answer_source` (opcional) | `"HUMAN_WEB" \| "AUTO_RECOMMENDED" \| "SERVICE_TOKEN"` | Web envía `"HUMAN_WEB"` | Principal `user` solo admite omitido/`null`/`"HUMAN_WEB"` (otros -> `422 VALIDATION_ERROR`). |
| `QuestionResponse` | `answer_source` | `QuestionAnswerSource \| null` | `null` cuando `OPEN` o pre-`022` | Se preserva en `APPLIED` y `DISMISSED`. |

## 2. Architecture & Data Flow

```mermaid
sequenceDiagram
    participant U as Usuario Web (OWNER / ARCHITECT)
    participant UI as npf-web-core-manager
    participant SVC as npf-svc-core-manager (/api/v1)

    U->>UI: Cambia #approval-mode en settings-openspec-card
    UI->>SVC: PATCH /projects/{ref}/settings { approval_mode }
    SVC-->>UI: 200 ProjectSettingsResponse (approval_mode)

    U->>UI: Validar y aprobar / Solicitar cambios
    UI->>SVC: POST /changes/{ref}/artifacts/{id}/approve { approval_source: "HUMAN_WEB" }
    SVC-->>UI: 200 ArtifactResponse (review_status, approval_source)
    UI-->>U: Renderiza artifact-approval-source-badge

    U->>UI: Responder pregunta OPEN
    UI->>SVC: PATCH /questions/{id}/answer { selected_options, answer_text, answer_source: "HUMAN_WEB" }
    SVC-->>UI: 200 QuestionResponse (status: ANSWERED, answer_source)
    UI-->>U: Renderiza question-answer-source-badge
```

### 2.1 Centralización en tipos y servicios (`[A3]`)

- **`src/types/index.ts`**:
  - `export type ApprovalMode = 'HUMAN' | 'REVIEWER_AGENT' | 'AUTO_POLICY';`
  - `export type ArtifactApprovalSource = 'HUMAN_WEB' | 'REVIEWER_AGENT' | 'AUTO_POLICY' | 'SERVICE_TOKEN';`
  - `export type QuestionAnswerSource = 'HUMAN_WEB' | 'AUTO_RECOMMENDED' | 'SERVICE_TOKEN';`
  - `ProjectSettingsResponse.approval_mode: ApprovalMode` (con fallback defensivo `?? 'REVIEWER_AGENT'` al poblar formulario).
  - `ProjectSettingsUpdate.approval_mode?: ApprovalMode` (sin `| null`).
  - `ChangeArtifact.approval_source?: ArtifactApprovalSource | null`.
  - `ArtifactApprovePayload { approval_source?: ArtifactApprovalSource }` y `ArtifactRequestChangesPayload { reason: string; approval_source?: ArtifactApprovalSource }`.
  - `OpenQuestion.answer_source?: QuestionAnswerSource | null`.
  - `QuestionAnswerPayload { selected_options?: any[]; answer_text?: string; answer_source?: QuestionAnswerSource }`.
- **`src/services/changesService.ts`**:
  - `approveArtifact(changeRef, artifactId, payload?)` envía `POST` con `body: JSON.stringify({ approval_source: payload?.approval_source ?? 'HUMAN_WEB' })`.
  - `requestArtifactChanges(changeRef, artifactId, payload)` envía `POST` con `body: JSON.stringify({ reason: payload.reason, approval_source: payload.approval_source ?? 'HUMAN_WEB' })`.
  - Esto cubre de forma única a `ChangeInspectPanel`, `OpenSpecArtifactReadOnlyViewer`, `StoryDetailSheet` y `ProjectOperationsDashboard`.
- **`src/services/questionsService.ts`**:
  - `answerQuestion(questionId, payload)` envía `PATCH` con `body: JSON.stringify({ ...payload, answer_source: payload.answer_source ?? 'HUMAN_WEB' })`.
  - Cubre tanto `/questions` como la pestaña embebida en `StoryDetailSheet`.

## 3. UI Mapping & Edge Cases

### 3.1 `ProjectSettingsView.tsx` (`settings-openspec-card`)

- Añadir `<select id="approval-mode" name="approval_mode">` dentro del grid `sm:grid-cols-2` existente (alineado junto a `#min-openspec-coverage`, manteniendo el balance de 2 columnas).
- Opciones en español con enum técnico explícito (`[D1]`):
  - `HUMAN`: `Aprobación humana obligatoria (HUMAN)` — *Requiere revisión manual desde la consola web antes de avanzar.*
  - `REVIEWER_AGENT`: `Agente revisor npf-reviewer-agent (REVIEWER_AGENT)` — *Por defecto; permite revisión automática trazable por agente revisor.*
  - `AUTO_POLICY`: `Automática por política (AUTO_POLICY)` — *Permite aprobación automática basada en políticas verificadas.*
- `buildSettingsPatchPayload`: envía `approval_mode` solo si `form.approval_mode !== (initial.approval_mode ?? 'REVIEWER_AGENT')`; nunca envía `null`. Valida que el valor pertenezca al enum antes de enviar.
- RBAC *fail-closed* (`[S2]`): usa el mismo `controlsDisabled` (`!canEditSettings || isSaving`), deshabilitado para no-`OWNER`, carga/error de `/users/me`.
- Mensaje de error `422` en `mapSaveSettingsError` menciona explícitamente el modo de aprobación.

### 3.2 `changeFormatters.ts`, `ChangeInspectPanel.tsx`, `OpenSpecArtifactReadOnlyViewer.tsx`

- Helper compartido `getArtifactApprovalSourceMeta(source, reviewStatus, isStale)`:
  - Si `!source` o `reviewStatus === 'UNREVIEWED'` o valor desconocido -> `null` (sin badge).
  - Para `APPROVED` (incluido stale; `artifact-stale-banner` sigue mostrándose aparte):
    - `HUMAN_WEB`: `"Aprobado · Web (HUMAN_WEB)"` — `bg-emerald-50 text-emerald-700 border-emerald-200`
    - `REVIEWER_AGENT`: `"Aprobado · Agente revisor (REVIEWER_AGENT)"` — `bg-indigo-50 text-indigo-700 border-indigo-200`
    - `AUTO_POLICY`: `"Aprobado · Política auto (AUTO_POLICY)"` — `bg-sky-50 text-sky-700 border-sky-200`
    - `SERVICE_TOKEN`: `"Aprobado · Servicio (SERVICE_TOKEN)"` — `bg-slate-100 text-slate-700 border-slate-300`
  - Para `NEEDS_CHANGES`:
    - `HUMAN_WEB`: `"Ajustes · Web (HUMAN_WEB)"` — `bg-red-50 text-red-700 border-red-200`
    - `REVIEWER_AGENT`: `"Ajustes · Agente revisor (REVIEWER_AGENT)"` — `bg-amber-50 text-amber-900 border-amber-300`
    - `AUTO_POLICY`: `"Ajustes · Política auto (AUTO_POLICY)"` — `bg-sky-50 text-sky-800 border-sky-300`
    - `SERVICE_TOKEN`: `"Ajustes · Servicio (SERVICE_TOKEN)"` — `bg-slate-100 text-slate-700 border-slate-300`
- En `ArtifactPanelCard` (`ChangeInspectPanel.tsx`) y `OpenSpecArtifactReadOnlyViewer.tsx`:
  - Cambiar la condición de visibilidad de la fila de auditoría de `(reviewMeta.actorText || reviewMeta.reason)` a `(reviewMeta.actorText || reviewMeta.sourceMeta || reviewMeta.reason)` para que los orígenes automáticos o de servicio (`actor === null`) siempre muestren `data-container="artifact-approval-source-badge"`.

### 3.3 `questionFormatters.ts` y `QuestionInteractiveCard.tsx`

- Helper `getQuestionAnswerSourceMeta(source, status)`:
  - Si `!source` o `status === 'OPEN'` o valor desconocido -> `null` (sin badge).
  - Para `ANSWERED` / `APPLIED`:
    - `HUMAN_WEB`: `"Origen: Web (HUMAN_WEB)"` — `bg-emerald-50 text-emerald-700 border-emerald-200`
    - `AUTO_RECOMMENDED`: `"Origen: Recomendación auto (AUTO_RECOMMENDED)"` — `bg-amber-50 text-amber-900 border-amber-300`
    - `SERVICE_TOKEN`: `"Origen: Servicio (SERVICE_TOKEN)"` — `bg-slate-100 text-slate-700 border-slate-300`
  - Para `DISMISSED` con `answer_source` no nulo: etiqueta neutra `"Origen: <desc> (<ENUM>)"` con `bg-slate-100 text-slate-600 border-slate-300`.
- En `QuestionInteractiveCard.tsx`:
  - Mostrar `data-container="question-answer-source-badge"` en el bloque `(isAnswered || isApplied)` (independiente de si `answeredByLabel` existe) y en `isDismissed` solo cuando `answerSourceMeta` no sea `null`.

## 4. Google Stitch Traceability & `[A4](d)` Divergences (Read-Only)

- **Proyecto canónico**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`). Sin `STITCH_API_KEY` en CLI; **no** se ejecutan `stitch:edit_screens` ni `stitch:update_screen`.
- **Pantallas inspeccionadas en solo lectura**:
  - `node_3813525605763018188` (*Configuración del Proyecto - OD*): el HTML remoto no contiene un campo de política `approval_mode` dentro de `settings-openspec-card`. **Divergencia `[A4](d)`**: React añade `#approval-mode` (`name="approval_mode"`) en el grid `sm:grid-cols-2` de `settings-openspec-card` sin alterar el HTML remoto ni añadir contenedores envolventes innecesarios.
  - `node_1952141778839719652` (*Inspección de Change (OD-14.1) - OD*) y `node_11192088549311678533` (*Inspección de Change (OD-14.2) - OD*): no exhiben badge de origen de aprobación/solicitud de cambios. **Divergencia `[A4](d)`**: React añade `data-container="artifact-approval-source-badge"` dentro de `openspec-proposal-panel`, `openspec-design-panel`, `openspec-spec-panel` y el visor compartido `openspec-artifact-viewer`.
  - `node_e1430b2a3b5e4496bbfa52dc9445002c` (*Bandeja de Preguntas Abiertas - OD*): no exhibe indicador de `answer_source` (`0` coincidencias en HTML inspeccionado). **Divergencia `[A4](d)`**: React añade `data-container="question-answer-source-badge"` dentro de `question-card` para respuestas auditables.
- **Nuevos `data-container` en `kebab-case` a registrar en `npf-doc-technical-design/docs/05-frontend-web.md`**:
  - `artifact-approval-source-badge`
  - `question-answer-source-badge`

## 5. Risks, Compatibility & Testing Strategy

- **Compatibilidad de tests y fixtures existentes**: al requerir `approval_mode: ApprovalMode` en `ProjectSettingsResponse` y enviar `approval_source` / `answer_source: "HUMAN_WEB"` por defecto en los servicios, deben actualizarse las fixtures de `ProjectSettingsView.test.tsx` y `NotificationsView.test.tsx`, y las aserciones exactas de cuerpo JSON en `changesService.test.ts`, `questionsService.test.ts` y `QuestionsInboxView.test.tsx`.
- **Seguridad (`[S1]`, `[S2]`)**: sin exposición de secretos; las mutaciones siguen protegidas por RBAC *fail-closed* y bloqueo `ARCHIVED`. El backend además impide spoofing desde sesiones de usuario.
- **Verificación en Windows (`[Q3]`)**: `.\node_modules\.bin\vitest.cmd run --testTimeout=15000`, `npm run build` (`tsc && vite build`) y `openspec validate "approval-mode-settings-and-source-badges" --strict`.
