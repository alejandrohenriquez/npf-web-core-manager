# Tasks — `npf-web-core-manager-npf-32-1` (`NPF-32.1`)

## 1. Contratos TypeScript, Servicios, Hooks y Helpers RBAC
- [x] 1.1 Extender tipos en `src/types/index.ts` para `PaginatedResponse<Change>`, revisión auditable y `Task.status`
  > Añadir `ActorSummary`, `TaskStatus` (`'READY' | 'APPLYING' | 'DONE'`), `ArtifactsReviewStatus`, `ArtifactsReviewSummary`, `ListChangesParams`, `GroupChangesIntoStoryPayload` y `ArtifactRequestChangesPayload`.
  > Extender `TaskItem`, `ChangeArtifact` (`approved_by`, `approved_at`, `requested_changes_reason`, `requested_changes_by`, `requested_changes_at`, `reviewed_by`, `is_approval_stale`) y `Change` (`story_key`, `story_title`, `epic_key`, `epic_title`, `cited_principles`, `specs_count`, `artifacts_review_summary`, `last_pulse_at`, `last_agent_name`, `openspec_version`) con opcionalidad retrocompatible.
- [x] 1.2 Actualizar `src/services/changesService.ts` y hooks de consulta en `src/hooks/`
  > Migrar `getChanges` a `PaginatedResponse<Change>` con `ListChangesParams`, aplicar `encodeURIComponent` en `projectRef`, `changeRef`, `storyRef` y `artifactId`, y añadir `groupChangesIntoStory` (`POST /projects/{ref}/changes/group-into-story`) y `requestArtifactChanges` (`POST /changes/{ref}/artifacts/{artifact_id}/request-changes`).
  > Actualizar `useUngroupedChangesQuery.ts` y crear `useChangesCatalogQuery.ts` (incluyendo `useChangesCatalogKpisQuery` con `limit=1`) y `useChangeDetailQuery.ts` reutilizando `useRealtimeRefetchInterval(4000)`.
- [x] 1.3 Crear `src/modules/changes/changeFormatters.ts`
  > Implementar `canGroupChangesForProject` (`DEVELOPER+`), `canReviewArtifactsForProject` (`ARCHITECT+`), `resolveTaskStatus`, `getArtifactActionId`, `getChangeInspectPath`, `classifyArtifactsByPanel`, `getArtifactReviewMeta`, `getReviewSummaryMeta`, `formatRelativePulse` y mapeadores de error sanitizados (`[S1]`, `[S2]`).

## 2. Catálogo Paginado de Changes (`/projects/:projectKey/changes`)
- [x] 2.1 Refactorizar `src/modules/changes/UngroupedChangesTable.tsx` (`changes-catalog-table`, `changes-filter-toolbar`, `changes-pagination`)
  > Conectar filtros server-side (`repository_name`, `phase`, `origin`, `ungrouped`, búsqueda `q` con *debounce* `250 ms` y `Limpiar filtros`), reseteando `offset=0` al filtrar.
  > Mostrar columnas Clave, Repositorio/Slug, Origen, Fase, Revisión OpenSpec (`artifacts_review_summary`), Tareas (`tasks_completed/tasks_total`), Último pulso/sync y acciones (`Inspeccionar` hacia `/projects/:projectKey/changes/:ref` y vista rápida en drawer), además de paginación real `Anterior` / `Siguiente` (`X–Y de total`).
  > Respetar deshabilitación de checkboxes y botón `Agrupar en Historia` en modo solo lectura (`VIEWER`, perfil fallido o `ARCHIVED`).
- [x] 2.2 Actualizar `src/modules/changes/GroupIntoStoryDialog.tsx` (`group-into-story-dialog`)
  > Al crear nueva historia, invocar `changesService.groupChangesIntoStory` (una sola transacción) soportando campos opcionales `description`, `priority`, `epic_ref` y `external_refs`.
  > Al vincular a historia existente, invocar `attachChangesToStory`; manejar y sanitizar errores `403`, `404`, `409 CHANGE_ALREADY_GROUPED`, `409 PROJECT_ARCHIVED_READ_ONLY`, `422` y red en `group-into-story-error` sin cerrar el diálogo.
- [x] 2.3 Extraer `src/modules/changes/ChangesCatalogView.tsx` (`changes-view`) y conectarlo en `src/App.tsx`
  > Migrar `ChangesAndReposView` desde `src/App.tsx` conservando las pestañas `Catálogo de Changes`, `Mapa de Repositorios`, `Grafo de Datos` y `Constitución`.
  > Añadir `changes-kpis` con totales reales (sin valores simulados ni botón falso de `sync-openspec`; usar `Refrescar` + enlace a `/projects/:projectKey/repositories`), `changes-readonly-banner`, `changes-loading-state`, `changes-empty-state` y `changes-error-state` con `Reintentar` sin IPs fijas.

## 3. Inspección Técnica de Change (`/projects/:projectKey/changes/:ref` y `change-inspect-sheet`)
- [x] 3.1 Crear `src/modules/changes/RequestArtifactChangesDialog.tsx` (`request-changes-dialog`)
  > Modal con textarea obligatorio validado con `.trim()`, estado `submitting`, reseteo al cerrar/enviar y error sanitizado en `request-changes-error`.
- [x] 3.2 Actualizar `src/modules/stories/StoryTaskReadOnlyList.tsx` (`story-task-list`)
  > Renderizar badges y filtros de `task.status` (`ALL`, `READY`, `APPLYING`, `DONE`) con fallback desde `is_completed`, agrupados por sección con búsqueda y vista previa inline.
- [x] 3.3 Actualizar `src/modules/openspec/OpenSpecArtifactReadOnlyViewer.tsx` y `src/modules/openspec/OpenSpecArtifactGraph.tsx`
  > Incorporar autoría (`approved_by`, `requested_changes_by`, timestamps y motivo `requested_changes_reason`), banner `artifact-stale-banner` cuando `is_approval_stale === true`, flujo `Validar y aprobar` / `Solicitar cambios`, renderizado seguro de bloques ```` ```mermaid ```` (`"Diagrama Mermaid (fuente)"`), props opcionales `onRequestChanges`, `canReviewArtifacts`, `isArchived` y soporte visual de estado `pending` en `openspec-artifact-graph`.
- [x] 3.4 Crear `src/modules/changes/ChangeInspectPanel.tsx` (`change-inspect-sheet`)
  > Renderizar contexto de historia/épica (con enlace `/projects/:projectKey?story=:storyKey`), repositorio, `phase`, `openspec_version`, chips `cited_principles`, `last_agent_name`, `last_pulse_at`, `openspec-artifact-graph` interactivo y los 4 paneles apilados fieles a Stitch `node_1952141778839719652` y `node_11192088549311678533`: `openspec-proposal-panel`, `openspec-design-panel` (con banner de diseño pendiente cuando falta o está `UNREVIEWED`), `openspec-spec-panel` (selector multi-spec + `specs_count`) y `story-task-list`.
  > Incluir `Vista | Markdown`, `SHA-256` corto, copiar, bloques Mermaid como código fuente, `Validar y aprobar` / `Solicitar cambios` con RBAC `ARCHITECT+` y bloqueo `ARCHIVED`, `change-inspect-readonly-banner`, `change-inspect-review-feedback` e invalidación de queries relacionadas.
- [x] 3.5 Crear `src/modules/changes/ChangeInspectView.tsx` y registrar `/projects/:projectKey/changes/:ref` en `src/App.tsx`
  > Envolver `ChangeInspectPanel` bajo la ruta protegida `/projects/:projectKey/changes/:ref`, consumiendo `useChangeDetailQuery`, `project` y `useUserProfileQuery()`, con cabecera de navegación (`Detalle Historia`, `Tablero Kanban`, `Catálogo de Changes`), `change-inspect-loading-state` y `change-inspect-error-state` con `Reintentar`.

## 4. Alineación de `StoryDetailSheet` y Deep Link `?story=:key`
- [x] 4.1 Actualizar `src/modules/stories/StoryDetailSheet.tsx` (`story-detail-sheet`)
  > Añadir `story-detail-kpis` (avance de tareas, changes vinculados, cobertura OpenSpec en specs/proposals y dependencias) y tarjetas `story-linked-changes` con resumen por artefacto (`Proposal`, `Design`, `Specs`, `Tareas`) y enlace `Inspeccionar` hacia `/projects/:projectKey/changes/:ref`.
  > Pasar `onRequestChanges`, `canReviewArtifacts` e `isArchived` a `OpenSpecArtifactReadOnlyViewer` e invalidar `['changes', projectKey]`, `['story']`, `['stories', projectKey]`, `['change_detail']` y `['project_dashboard', projectKey]` al aprobar o solicitar cambios.
- [x] 4.2 Conectar `src/modules/projects/ProjectOperationsDashboard.tsx` con `?story=:key` y flujos de revisión
  > Leer `story` vía `useSearchParams` para abrir `StoryDetailSheet` automáticamente (limpiando el parámetro al cerrar), añadir `containerName="change-inspect-sheet"` al drawer de Change y pasar `onRequestChanges`, `canReviewArtifacts` e `isArchived`.

## 5. Documentación Canónica `[A4](d)` y Pruebas Automatizadas
- [x] 5.1 Actualizar `npf-doc-technical-design/docs/05-frontend-web.md` (§3.4, §3.5, §3.8, §4, §5.1 filas 9–12 y §5.2)
  > Documentar la migración a `PaginatedResponse`, agrupación atómica `group-into-story`, ruta `/projects/:projectKey/changes/:ref`, flujos `Validar y aprobar` / `Solicitar cambios` con autoría e `is_approval_stale`, `cited_principles`, `last_pulse_at`, `last_agent_name`, `Task.status`, todos los `data-container` adicionales y las divergencias `[A4](d)` declaradas en `design.md` (sin edición remota HTML en Stitch `DESIGN_V2`).
- [x] 5.2 Añadir pruebas Vitest para servicios, helpers y vistas
  > Crear `src/services/__tests__/changesService.test.ts` (paginación, `encodeURIComponent`, `groupChangesIntoStory`, `approveArtifact`, `requestArtifactChanges`).
  > Crear `src/modules/changes/__tests__/changeFormatters.test.ts` (RBAC `DEVELOPER+`/`ARCHITECT+` *fail-closed*, `resolveTaskStatus`, clasificación por panel, sanitización de errores).
  > Crear `src/modules/changes/__tests__/ChangesCatalogView.test.tsx` (paginación real, filtros + debounce, KPIs reales, `group-into-story` atómico, `409 CHANGE_ALREADY_GROUPED`, `VIEWER`/`ARCHIVED`, estados `loading`/`empty`/`error`).
  > Crear `src/modules/changes/__tests__/ChangeInspectView.test.tsx` (variantes Stitch `OD-14.1` completa y `OD-14.2` con `design` pendiente, `cited_principles`, `last_pulse_at`, `last_agent_name`, `Task.status`, `mermaid` como fuente, `Validar y aprobar`, `Solicitar cambios` con validación de motivo vacío, `is_approval_stale`, autoría, RBAC `VIEWER`/`DEVELOPER` vs `ARCHITECT` y proyecto `ARCHIVED`).
  > Crear `src/modules/stories/__tests__/StoryDetailSheet.test.tsx` (KPIs, `story-linked-changes` con enlace a `/projects/:projectKey/changes/:ref`, revisión de artefactos y compatibilidad con `ProjectOperationsDashboard` `?story=`).
- [x] 5.3 Ejecutar `npm test` y `npm run build` en `npf-web-core-manager` y validar `openspec validate`
  > Confirmar cero errores de TypeScript, Vite build limpio y 100% de suites Vitest en verde sin regresiones.
