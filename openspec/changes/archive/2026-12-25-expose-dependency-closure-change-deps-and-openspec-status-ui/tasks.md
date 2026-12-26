## 1. Tipos y Formateadores Puros (`NPF-38` / `NPF-39`)

- [x] 1.1 Actualizar `src/types/index.ts` con `DependencyClosureMode` (`'DONE_ONLY' | 'INCLUDE_IN_REVIEW'`), `OpenSpecVersionStatus` (`'UP_TO_DATE' | 'OUTDATED' | 'PARTIAL' | 'UNKNOWN'`), `RepositoryOpenSpecVersionStatus` (`'UP_TO_DATE' | 'OUTDATED' | 'UNKNOWN'`), `ChangeDependencyItem` y los campos opcionales correspondientes en `Project`, `ProjectsSummaryResponse`, `ProjectRepository`, `Change`, `ProjectSettingsResponse`, `ProjectSettingsUpdate` y `NextWorkResponse`.
- [x] 1.2 Crear `src/modules/projects/openspecVersionFormatters.ts` con `formatOpenSpecVersion`, `resolveProjectOpenSpecStatus`, `resolveSummaryOpenSpecStatus`, `resolveRepositoryOpenSpecStatus`, `getOpenSpecStatusMeta` y `formatOpenSpecCountsTooltip`.
- [x] 1.3 Añadir `getChangeDependencyPath` y `normalizeChangeDependencies` en `src/modules/changes/changeFormatters.ts` (priorizando `depends_on_changes[]`, fallback a `pending_change_dependencies` / `closed_change_dependencies` y URL-encoding de `ref`).

## 2. Configuración: `dependency_closure_mode` (`ProjectSettingsView.tsx`)

- [x] 2.1 Extender `SettingsFormState`, `toSettingsFormState`, `normalizeDependencyClosureMode` y `buildSettingsPatchPayload` en `src/modules/settings/ProjectSettingsView.tsx` (omisión si no cambia, validación de enum, nunca enviar `null`, fallback seguro `'DONE_ONLY'`).
- [x] 2.2 Renderizar el selector `#dependency-closure-mode` (`name="dependency_closure_mode"`) dentro de `settings-openspec-card` (`#sec-openspec`) siguiendo el patrón de `#approval-mode`, con texto de ayuda en español precisando que aplica solo a dependencias entre Historias (`DONE`/`CANCELLED` vs `DONE`/`CANCELLED`/`IN_REVIEW`, sin afectar `change_dependencies`), deshabilitado cuando `controlsDisabled || isArchived` y mensaje de error `422` actualizado.

## 3. Inspección de Change: `change_dependencies` (`ChangeInspectPanel.tsx`)

- [x] 3.1 Implementar la sección de solo lectura `data-container="change-dependencies-panel"` en `src/modules/changes/ChangeInspectPanel.tsx` (siempre visible tras el resumen de contexto) mostrando resumen `cerradas / total`, badge de pendientes, enlaces clicables a `/projects/:projectKey/changes/:ref`, repositorio, fase, badges `Cerrada` / `Pendiente`, fallback de arreglos legacy y mensaje vacío cuando no existen dependencias.

## 4. Dashboard y Repositorios: `openspec_version_status`

- [x] 4.1 Actualizar `src/modules/projects/ProjectDashboardView.tsx` (`dashboard-kpi-openspec`) para renderizar `data-container="openspec-version-status-badge"` con `resolveSummaryOpenSpecStatus`, chips no cero para `outdated_projects_count`, `partial_projects_count` y `unknown_projects_count`, y tooltip/resumen por repositorio sin colapsar `PARTIAL`/`UNKNOWN` en `"Al día"` y sin inventar query params en `GET /api/v1/projects`.
- [x] 4.2 Actualizar `src/modules/projects/ProjectDashboardCard.tsx` (`project-card`) para reemplazar la rama binaria por `resolveProjectOpenSpecStatus` + `openspec-version-status-badge` diferenciando `UP_TO_DATE`, `OUTDATED`, `PARTIAL` (incluyendo conteo de repos `sin verif.`) y `UNKNOWN`, con tooltip de desglose.
- [x] 4.3 Actualizar `src/modules/projects/RepositoriesMapView.tsx` (`repo-matrix`) añadiendo la columna `OpenSpec` con `formatOpenSpecVersion` y `openspec-version-status-badge` (`UP_TO_DATE` | `OUTDATED` | `UNKNOWN`), sin fetches adicionales.
- [x] 4.4 Actualizar `src/modules/projects/RepositoryDetailView.tsx` (`repository-detail-header`) para mostrar `openspec_version` y `openspec-version-status-badge` (`UP_TO_DATE` | `OUTDATED` | `UNKNOWN`).

## 5. Pruebas Automatizadas y Arnés Visual E2E

- [x] 5.1 Añadir tests unitarios en `src/modules/projects/__tests__/openspecVersionFormatters.test.ts` (4 estados de proyecto/summary, incluidas las ramas `!target_openspec_version || total_projects_count <= 0 -> 'UNKNOWN'` y `up_to_date_projects_count > 0 && unknown_projects_count > 0 -> 'PARTIAL'`, 3 estados de repositorio, fallbacks legacy y tooltips).
- [x] 5.2 Extender `src/modules/settings/__tests__/ProjectSettingsView.test.tsx` cubriendo carga, omisión si no cambia, actualización `DONE_ONLY`/`INCLUDE_IN_REVIEW` sin `null`, fallback legacy, RBAC *fail-closed* no-`OWNER`/error de perfil y bloqueo `ARCHIVED`.
- [x] 5.3 Extender `src/modules/changes/__tests__/ChangeInspectView.test.tsx` cubriendo dependencias mixtas pendientes/cerradas con enlaces URL-encoded, fallback por arreglos legacy, estado vacío y ausencia de controles de edición.
- [x] 5.4 Extender `src/modules/projects/__tests__/ProjectDashboardView.test.tsx`, `RepositoriesMapView.test.tsx` y `RepositoryDetailView.test.tsx` cubriendo `UP_TO_DATE`, `OUTDATED`, `PARTIAL` y `UNKNOWN` (y fallback `UNKNOWN` ante omisión en repositorios).
- [x] 5.5 Actualizar `e2e/visual-audit/manifest.ts` (`change-dependencies-panel` en `06-change-inspect`, `openspec-version-status-badge` en `01-dashboard`, `07-repositories-map`, `08-repository-detail`), `e2e/visual-audit/fixtures.ts` (campos sintéticos `NPF-38`/`NPF-39` coherentes, con `DEMO` en `PARTIAL` para verificar contraste visual) y `src/test/visualAuditHarness.test.ts` si aplica.

## 6. SemVer (`[Q5]`, `[Q4]`) y Documentación Viva (`npf-doc-technical-design`)

- [x] 6.1 Aplicar bump `MINOR` `0.21.0` → `0.22.0` de forma consistente en `package.json`, `package-lock.json` (raíz y `packages[""]`) y `src/version.ts` (`APP_VERSION = '0.22.0'`), dejando nota `[skip ci]` para el commit local.
- [x] 6.2 Actualizar `npf-doc-technical-design/docs/01-arquitectura.md:33` (`npf-web-core-manager` `0.21.0` → `0.22.0`).
- [x] 6.3 Actualizar `npf-doc-technical-design/docs/05-frontend-web.md`: §3.1 (`openspec_version_status` en Dashboard), §3.8 (`#dependency-closure-mode` en Settings, `change-dependencies-panel` en Change Inspect, `openspec_version_status` en Repositorios y resolución del bullet `NPF-38`/`NPF-39`), §5.1 (filas 4, 10, 11, 13, 14 y 16 como divergencias `[A4](d)` sin edición remota HTML en Stitch), §5.2 (`change-dependencies-panel`, `openspec-version-status-badge`) y §5.3 (contenedores verificados).
- [x] 6.4 Reconciliar `npf-doc-technical-design/docs/05-frontend-web.md` §5.1 para la decisión `9b3d3441-2f6c-41f0-af3d-ba88c0b3551f`: consolidar filas 6 y 21 en una única entrada canónica desktop del Cockpit (`node_6799900640028979077`, con traza histórica explícita de `keep_alta_sintesis` / `node_4626840747927329040` del `2026-12-24` ya ausente en `list_screens`), actualizar referencia de la fila 19 móvil, registrar `node_3248813142073565436` (*Revisión Rápida de Changes Pendientes - OD*, referencia no implementada) y actualizar el conteo del encabezado honestamente (21 pantallas vivas).

## 7. Verificación Final

- [x] 7.1 Ejecutar suite Vitest secuencial (`npx vitest run --testTimeout=15000 --poolOptions.forks.minForks=1 --poolOptions.forks.maxForks=4`) y verificar 0 fallos.
- [x] 7.2 Ejecutar `npm run build` (`tsc && vite build`) y verificar compilación limpia.
- [x] 7.3 Ejecutar `npm run test:visual-audit` verificando `10/10` vistas en `passed` (incluidos `change-dependencies-panel` y `openspec-version-status-badge`) y eliminar `.visual-audit/` al finalizar para mantener limpio `git status --porcelain`.
