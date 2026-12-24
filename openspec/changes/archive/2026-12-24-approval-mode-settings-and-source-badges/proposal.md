# Proposal: `approval-mode-settings-and-source-badges` (`NPF-36.2`)

> **Historia padre**: `NPF-36` (Épica `NPF-E7`)
> **Repositorio**: `npf-web-core-manager` (`WEB`)
> **Dependencia cumplida**: `NPF-36.1` (`npf-svc-core-manager`, `ARCHIVED` — migración `022_approval_policy_and_sources.sql`)
> **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2`, solo lectura)

## Why

Tras archivar `NPF-36.1` en `npf-svc-core-manager`, el backend ya persiste `project_settings.approval_mode`, `change_artifacts.approval_source` y `open_questions.answer_source`, y valida que el cliente web no falsifique orígenes no humanos (`[D2]`). Sin embargo, `npf-web-core-manager` aún no expone el selector de `approval_mode` en Configuración del Proyecto (`settings-openspec-card`), no renderiza badges de origen en revisiones de artefactos ni en respuestas de preguntas (incluidos registros con `actor = null` emitidos por agentes o servicios), y sus mutaciones HTTP omiten `approval_source: "HUMAN_WEB"` y `answer_source: "HUMAN_WEB"`. Esta mejora cierra el extremo web de `NPF-36` con trazabilidad auditable y sin alterar el HTML remoto de Stitch (`[A4](d)`).

## What Changes

- **Tipos y servicios HTTP (`[A1]`, `[A3]`, `[D2]`)**:
  - Añadir los tipos `ApprovalMode`, `ArtifactApprovalSource` y `QuestionAnswerSource` en `src/types/index.ts`.
  - Extender `ProjectSettingsResponse`, `ProjectSettingsUpdate` (no nulable), `ChangeArtifact`, `ArtifactApprovePayload`, `ArtifactRequestChangesPayload`, `OpenQuestion` y el payload de `questionsService.answerQuestion`.
  - Hacer que `changesService.approveArtifact`, `changesService.requestArtifactChanges` y `questionsService.answerQuestion` envíen por defecto `approval_source: "HUMAN_WEB"` / `answer_source: "HUMAN_WEB"`, cubriendo todos los consumidores web (`ChangeInspectPanel`, `OpenSpecArtifactReadOnlyViewer`, `StoryDetailSheet`, `ProjectOperationsDashboard` y `QuestionInboxList`).
- **Configuración del Proyecto (`ProjectSettingsView`, Stitch `node_3813525605763018188`)**:
  - Añadir el selector `#approval-mode` (`name="approval_mode"`) dentro de `settings-openspec-card` con las opciones `HUMAN`, `REVIEWER_AGENT` *(default)* y `AUTO_POLICY`, texto de ayuda contextual, envío condicional en `PATCH /api/v1/projects/{ref}/settings` (nunca `null`) y respeto *fail-closed* a RBAC `OWNER` / `is_system_admin` (`[S2]`).
- **Badges de origen en Artefactos (`ChangeInspectPanel` y `OpenSpecArtifactReadOnlyViewer`, Stitch `node_1952141778839719652` / `node_11192088549311678533`)**:
  - Añadir `getArtifactApprovalSourceMeta` en `changeFormatters.ts` contextualizando etiqueta y color por `review_status` (`APPROVED` vs `NEEDS_CHANGES`) y ocultando el badge cuando `approval_source` es `null`, `undefined` o el artefacto está `UNREVIEWED` (pre-`022`).
  - Renderizar `data-container="artifact-approval-source-badge"` en `ChangeInspectPanel.tsx` y `OpenSpecArtifactReadOnlyViewer.tsx` incluso cuando `approved_by` / `requested_changes_by` sea `null`.
- **Badges de origen en Preguntas (`QuestionInteractiveCard`, Stitch `node_e1430b2a3b5e4496bbfa52dc9445002c`)**:
  - Añadir `getQuestionAnswerSourceMeta` en `questionFormatters.ts` y renderizar `data-container="question-answer-source-badge"` en preguntas `ANSWERED`/`APPLIED` (y `DISMISSED` si trajera valor no nulo), ocultándolo en `OPEN` o pre-`022` (`null`), incluso cuando `answered_by` sea `null`.
- **Documentación y pruebas (`[A4]`, `[Q3]`, `[Q4]`)**:
  - Actualizar `npf-doc-technical-design/docs/05-frontend-web.md` con las divergencias `[A4](d)` y los nuevos `data-container` (`artifact-approval-source-badge`, `question-answer-source-badge`).
  - Actualizar pruebas existentes que afirman el cuerpo JSON exacto / fixtures de `ProjectSettingsResponse` y añadir cobertura Vitest para `approval_mode`, badges contextuales, casos `null`/pre-`022`, `actor = null` y payloads `HUMAN_WEB`.

## Capabilities

- `project-settings-and-telegram-ui`: selector `approval_mode` en `settings-openspec-card` con persistencia parcial no nulable y RBAC `OWNER`.
- `change-inspection-and-story-detail-ui`: badge contextual `artifact-approval-source-badge` y envío `approval_source: "HUMAN_WEB"` en `approve` / `request-changes`.
- `questions-inbox-ui`: badge `question-answer-source-badge` y envío `answer_source: "HUMAN_WEB"` en `answer`.

## Impact & Scope Boundaries

- **En alcance**: `npf-web-core-manager` (`src/types/`, `src/services/`, `src/modules/{settings,changes,openspec,questions}/`, tests Vitest) y actualización documental de `npf-doc-technical-design/docs/05-frontend-web.md`.
- **Fuera de alcance**:
  - Cambios de backend o migraciones SQL en `npf-svc-core-manager` (`NPF-36.1` ya archivado).
  - Ediciones remotas de HTML en Stitch (`DESIGN_V2` / falta `STITCH_API_KEY`; no se invoca `stitch:edit_screens` ni `stitch:update_screen`).
  - Exponer `approval_mode` en `ProjectWizardView` (el backend aplica default `REVIEWER_AGENT` y puede ajustarse luego en `/projects/:projectKey/settings`).
- **Principios constitucionales citados**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q2]`, `[Q3]`, `[Q4]`.
