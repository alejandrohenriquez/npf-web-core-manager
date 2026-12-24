# Tasks: `approval-mode-settings-and-source-badges` (`NPF-36.2`)

## 1. Contratos TypeScript y Servicios HTTP (`[A1]`, `[A3]`, `[D2]`)

- [x] 1.1 Añadir `ApprovalMode`, `ArtifactApprovalSource` y `QuestionAnswerSource` en `src/types/index.ts`; extender `ProjectSettingsResponse`, `ProjectSettingsUpdate` (no nulable), `ChangeArtifact`, `ArtifactApprovePayload`, `ArtifactRequestChangesPayload`, `OpenQuestion` y `QuestionAnswerPayload`.
- [x] 1.2 Actualizar `src/services/changesService.ts` para que `approveArtifact` envíe `{ approval_source: payload?.approval_source ?? 'HUMAN_WEB' }` y `requestArtifactChanges` envíe `{ reason: payload.reason, approval_source: payload.approval_source ?? 'HUMAN_WEB' }` (cubriendo `ChangeInspectPanel`, `OpenSpecArtifactReadOnlyViewer`, `StoryDetailSheet` y `ProjectOperationsDashboard`).
- [x] 1.3 Actualizar `src/services/questionsService.ts` para que `answerQuestion` envíe `{ ...payload, answer_source: payload.answer_source ?? 'HUMAN_WEB' }`.

## 2. Selector `approval_mode` en Configuración del Proyecto (`node_3813525605763018188`)

- [x] 2.1 Extender `SettingsFormState`, `toSettingsFormState` (con fallback `?? 'REVIEWER_AGENT'`), `buildSettingsPatchPayload` (omitir sin cambios, nunca enviar `null`, validar enum) y `mapSaveSettingsError` en `src/modules/settings/ProjectSettingsView.tsx`.
- [x] 2.2 Renderizar `<select id="approval-mode" name="approval_mode">` y texto de ayuda contextual en español dentro de `settings-openspec-card` (`#sec-openspec`), respetando `controlsDisabled` (`OWNER` / `is_system_admin`, *fail-closed* `[S2]`).

## 3. Badges `approval_source` en Inspección de Change y Visor Compartido (`node_1952141778839719652`, `node_11192088549311678533`)

- [x] 3.1 Añadir `SourceBadgeMeta` y `getArtifactApprovalSourceMeta` en `src/modules/changes/changeFormatters.ts`, contextualizando etiqueta y color por `review_status` (`APPROVED` vs `NEEDS_CHANGES`, incluyendo `STALE`), ocultando cuando `approval_source` sea `null`, desconocido o `UNREVIEWED`, y exponer `sourceMeta` en `ArtifactReviewMeta`.
- [x] 3.2 Renderizar `data-container="artifact-approval-source-badge"` en `src/modules/changes/ChangeInspectPanel.tsx` y `src/modules/openspec/OpenSpecArtifactReadOnlyViewer.tsx`, actualizando la condición de la barra de auditoría a `(reviewMeta.actorText || reviewMeta.sourceMeta || reviewMeta.reason)` para cubrir `actor === null`.

## 4. Badges `answer_source` en Bandeja de Preguntas (`node_e1430b2a3b5e4496bbfa52dc9445002c`)

- [x] 4.1 Añadir `QuestionSourceBadgeMeta` y `getQuestionAnswerSourceMeta` en `src/modules/questions/questionFormatters.ts` para `HUMAN_WEB`, `AUTO_RECOMMENDED` y `SERVICE_TOKEN`, retornando `null` cuando `status === 'OPEN'` o `answer_source` es `null`/desconocido.
- [x] 4.2 Renderizar `data-container="question-answer-source-badge"` en `src/modules/questions/QuestionInteractiveCard.tsx` dentro de `(isAnswered || isApplied)` (independiente de `answered_by`) y en `isDismissed` cuando `answerSourceMeta` no sea `null`.

## 5. Pruebas Automatizadas Vitest (`[Q3]`)

- [x] 5.1 Actualizar fixtures y aserciones existentes: `src/services/__tests__/changesService.test.ts`, `src/services/__tests__/questionsService.test.ts`, `src/services/__tests__/projectsServiceSettings.test.ts`, `src/modules/questions/__tests__/QuestionsInboxView.test.tsx` y `src/modules/notifications/__tests__/NotificationsView.test.tsx` (y añadir verificaciones de `approval_source: 'HUMAN_WEB'` / `answer_source: 'HUMAN_WEB'`).
- [x] 5.2 Añadir pruebas en `src/modules/settings/__tests__/ProjectSettingsView.test.tsx` cubriendo carga de `approval_mode`, omisión sin cambios, envío `PATCH` para `HUMAN`/`REVIEWER_AGENT`/`AUTO_POLICY`, fallback si falta en respuesta y deshabilitación RBAC para no-`OWNER`/error de perfil.
- [x] 5.3 Añadir pruebas en `src/modules/changes/__tests__/changeFormatters.test.ts`, `src/modules/changes/__tests__/ChangeInspectView.test.tsx` y `src/modules/stories/__tests__/StoryDetailSheet.test.tsx` cubriendo los 4 orígenes en `APPROVED` y `NEEDS_CHANGES`, `actor === null`, `APPROVED` stale con badge+banner, `UNREVIEWED` y `null` pre-`022`.
- [x] 5.4 Añadir pruebas en `src/modules/questions/__tests__/questionFormatters.test.ts` y `src/modules/questions/__tests__/QuestionInteractiveCard.test.tsx` cubriendo `HUMAN_WEB`, `AUTO_RECOMMENDED`, `SERVICE_TOKEN`, `answered_by === null`, `OPEN` y `null` pre-`022`.

## 6. Documentación Stitch `[A4](d)` y Verificación Final (`[A4]`, `[Q3]`, `[Q4]`)

- [x] 6.1 Actualizar `../npf-doc-technical-design/docs/05-frontend-web.md`: documentar divergencias `[A4](d)` (sin edición remota HTML en `DESIGN_V2`) en filas 7 (`node_e1430b2a3b5e4496bbfa52dc9445002c`), 9–11 (`node_1952141778839719652`, `node_11192088549311678533`) y 16 (`node_3813525605763018188`, `#approval-mode` en `settings-openspec-card`), y registrar `artifact-approval-source-badge` y `question-answer-source-badge` en §5.2.
- [x] 6.2 Ejecutar `.\node_modules\.bin\vitest.cmd run --testTimeout=15000`, `npm run build` (`tsc && vite build`) y `openspec validate "approval-mode-settings-and-source-badges" --strict`, verificando 0 errores.
