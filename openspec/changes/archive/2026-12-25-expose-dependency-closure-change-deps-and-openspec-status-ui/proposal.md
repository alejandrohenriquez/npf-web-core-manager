# Proposal: Exponer `dependency_closure_mode`, `change_dependencies` y `openspec_version_status` en UI (`NPF-43.2`)

## Why

La historia `NPF-43` resuelve los hallazgos de auditoría de diseño (`npf-design-reviewer`, 2026-12-24). En la pregunta `ed674515-73cd-4a1b-828b-231cf1786096`, el usuario eligió `plan_ui_story` para exponer en `npf-web-core-manager` tres capacidades ya activas en `npf-svc-core-manager` y `npf-mcp-core-manager`: (1) `dependency_closure_mode` (`NPF-38`), (2) `change_dependencies` (`NPF-38`) y (3) `openspec_version_status` (`NPF-39`, que hoy oculta `PARTIAL` y `UNKNOWN` bajo `"Al día"` o `"Sin versión detectada"`). Además, la pregunta `9b3d3441-2f6c-41f0-af3d-ba88c0b3551f` (Cockpit desktop Stitch) debe reconciliarse en `docs/05-frontend-web.md` porque `node_4626840747927329040` ya no existe en Stitch y `node_6799900640028979077` es la única pantalla desktop viva.

## What Changes

1. **Tipos y formateadores puros (`src/types/index.ts`, `src/modules/projects/openspecVersionFormatters.ts`, `src/modules/changes/changeFormatters.ts`)**:
   - Añadir `DependencyClosureMode = 'DONE_ONLY' | 'INCLUDE_IN_REVIEW'` a `ProjectSettingsResponse`, `ProjectSettingsUpdate` y `NextWorkResponse`.
   - Añadir `ChangeDependencyItem` y campos derivados de `ChangeResponse` (`depends_on_changes`, `depends_on_change_refs`, `change_dependencies_total`, `change_dependencies_closed_count`, `pending_change_dependencies_count`, `pending_change_dependencies`, `closed_change_dependencies`).
   - Añadir `OpenSpecVersionStatus = 'UP_TO_DATE' | 'OUTDATED' | 'PARTIAL' | 'UNKNOWN'` (`Project`, `ProjectsSummaryResponse`) y `RepositoryOpenSpecVersionStatus = 'UP_TO_DATE' | 'OUTDATED' | 'UNKNOWN'` (`ProjectRepository`, `RepositoryDetailResponse`) con sus contadores agregados.
   - *(Corrección contractual live)*: el enum real en `npf-svc-core-manager/app/schemas.py` usa **`UP_TO_DATE`** (no `MATCH`).
2. **Política `dependency_closure_mode` en Configuración (`ProjectSettingsView.tsx`)**:
   - Selector `#dependency-closure-mode` dentro de `settings-openspec-card` (`#sec-openspec`), siguiendo el patrón de `#approval-mode`.
   - Envío condicional no nulable en `PATCH /api/v1/projects/{project_ref}/settings`, fallback seguro a `'DONE_ONLY'`, RBAC *fail-closed* (`OWNER` / `is_system_admin`) y bloqueo explícito en proyectos `ARCHIVED` (`[S2]`).
3. **Dependencias entre Changes en Inspección Técnica (`ChangeInspectPanel.tsx`)**:
   - Nueva sección `data-container="change-dependencies-panel"` en `/projects/:projectKey/changes/:ref` (solo lectura).
   - Muestra resumen (`cerradas / total` y badge de pendientes), enlaces clicables URL-encoded a `/projects/:projectKey/changes/:ref`, repositorio, fase, badges `Cerrada` / `Pendiente`, fallback para arreglos legacy de refs y estado vacío limpio cuando no hay dependencias.
4. **Estado `openspec_version_status` en Dashboard y Repositorios (`ProjectDashboardView.tsx`, `ProjectDashboardCard.tsx`, `RepositoriesMapView.tsx`, `RepositoryDetailView.tsx`)**:
   - Badge compartido `data-container="openspec-version-status-badge"` diferenciando visualmente `UP_TO_DATE` (esmeralda), `OUTDATED` (ámbar), `PARTIAL` (cielo/azul) y `UNKNOWN` (gris neutro) — sin colapsar `PARTIAL` ni `UNKNOWN` en `"Al día"`.
   - En `dashboard-kpi-openspec`: estado agregado, chips de `outdated_projects_count`, `partial_projects_count` y `unknown_projects_count` (> 0) y resumen por repositorio en sublínea/tooltip.
   - En `project-card`: los 4 estados diferenciados con desglose de repositorios en tooltip/etiqueta compacta.
   - En `repo-matrix` (nueva columna `OpenSpec`) y `repository-detail-header`: `openspec_version` + badge `UP_TO_DATE` / `OUTDATED` / `UNKNOWN` sin peticiones HTTP adicionales.
5. **Arnés de Auditoría Visual E2E (`e2e/visual-audit/manifest.ts`, `fixtures.ts`)**:
   - Actualizar fixtures sintéticas con los nuevos campos reales (incluyendo casos `PARTIAL`/`UNKNOWN` sin romper `NPF`) y registrar `change-dependencies-panel` y `openspec-version-status-badge` en el manifiesto.
6. **Documentación Viva y Reconciliación Stitch (`npf-doc-technical-design`)**:
   - Actualizar `docs/05-frontend-web.md` (§3.1, §3.8, §5.1, §5.2, §5.3), incluyendo la reconciliación honesta de `9b3d3441-2f6c-41f0-af3d-ba88c0b3551f` (consolidar filas 6 y 21 en `node_6799900640028979077` con traza histórica de `node_4626840747927329040` e inventariar `node_3248813142073565436` para reflejar las 21 pantallas vivas).
   - Actualizar `docs/01-arquitectura.md:33` (`npf-web-core-manager` `0.21.0` → `0.22.0`).
7. **SemVer (`[Q5]`, `[Q4]`)**:
   - Incremento `MINOR` `0.21.0` → `0.22.0` alineado en `package.json`, `package-lock.json` (raíz y `packages[""]`) y `src/version.ts` (`APP_VERSION`), usando `[skip ci]` en el commit local.

## Capabilities

- **New UI / Modified Existing**:
  - `project-settings-and-telegram-ui`: selector `#dependency-closure-mode` en `settings-openspec-card` con RBAC *fail-closed* y bloqueo `ARCHIVED`.
  - `change-inspection-and-story-detail-ui`: panel `change-dependencies-panel` en `ChangeInspectPanel` con enlaces clicables, badges pendiente/cerrada y fallback vacío.
  - `multi-project-dashboard-ui`: visualización diferenciada de `openspec_version_status` (`UP_TO_DATE`, `OUTDATED`, `PARTIAL`, `UNKNOWN`) y conteos en `dashboard-kpi-openspec` y `project-card`.
  - `repositories-map-and-detail-ui`: columna `OpenSpec` en `repo-matrix` e indicador de versión/estado (`UP_TO_DATE`, `OUTDATED`, `UNKNOWN`) en `repository-detail-header`.
  - `visual-audit-harness`: cobertura de nuevos `data-container`, fixtures sintéticas actualizadas y bump SemVer `0.22.0`.

## Affected Stitch Screens (`[A4]`, proyecto `17060361252442863318`, solo lectura)

- `node_3813525605763018188` — *Configuración del Proyecto - OD* (`#dependency-closure-mode` en `settings-openspec-card`)
- `node_1952141778839719652` — *Inspección de Change (OD-14.1) - OD* (`change-dependencies-panel`)
- `node_11192088549311678533` — *Inspección de Change (OD-14.2) - OD* (`change-dependencies-panel`)
- `node_3142751962608551881` — *Dashboard de Proyectos - OpenData* (`openspec-version-status-badge` en `dashboard-kpi-openspec` y `project-card`)
- `node_13893959505202819783` — *Mapa de Repositorios - OD* (`openspec-version-status-badge` en `repo-matrix`)
- `node_10604907603849960075` — *Detalle de Repositorio (od-svc-core-manager) - OD* (`openspec-version-status-badge` en `repository-detail-header`)
- `node_6799900640028979077` — *Cockpit / Dashboard Operativo - OD* (reconciliación documental `9b3d3441` en `docs/05-frontend-web.md` §5.1)
- `node_3248813142073565436` — *Revisión Rápida de Changes Pendientes - OD* (registro documental de referencia no implementada en §5.1)

No se realizan ediciones remotas HTML en Stitch `DESIGN_V2`; las adiciones guiadas por contrato se declaran como divergencias `[A4](d)` en `design.md` y `docs/05-frontend-web.md`.

## Impact & Non-Goals

- **Impacto**: únicamente `npf-web-core-manager` y `npf-doc-technical-design`. Cero cambios en `npf-svc-core-manager`, `npf-mcp-core-manager`, `npf-watcher` o base de datos (`[A1]`, `[D3]`).
- **Fuera de alcance**:
  - Edición de dependencias entre changes (`PUT /api/v1/changes/{change_ref}/dependencies`): `change-dependencies-panel` es estrictamente de solo lectura en `NPF-43.2`.
  - Nuevos query params en `GET /api/v1/projects`: el backend solo soporta `openspec_outdated: bool` (no se inventa `openspec_version_status` en filtros de URL).
  - Implementación de la pantalla de referencia `node_3248813142073565436` o reordenamiento de `ProjectOperationsDashboard.tsx`.
  - Cambios en `NPF-43.1` (`npf-watcher` `/version`).

## Constitutional References

`[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q3]`, `[Q4]`, `[Q5]`.
