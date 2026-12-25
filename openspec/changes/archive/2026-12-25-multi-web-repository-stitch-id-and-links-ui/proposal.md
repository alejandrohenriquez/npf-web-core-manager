# Proposal: `multi-web-repository-stitch-id-and-links-ui`

> **Historia padre**: `NPF-46` — UI para `stitch_project_id` por aplicación web y enlaces Stitch en Wizard, Repositorios y Settings
> **Épica**: `NPF-E8` (Proyectos Stitch por Aplicación Web — Multi-Web por Proyecto)
> **Change**: `NPF-46.1` (`npf-web-core-manager`, `WEB`)
> **Dependencia backend cerrada**: `NPF-44.1` (`ARCHIVED`, migración `027_repository_stitch_project_id.sql`)
> **Constitución vigente**: `CONSTITUTION.md` `v1.3.0` (`[A1]`, `[A3]`, `[A4]`, `[D1]`, `[D3]`, `[S1]`, `[S2]`, `[S3]`, `[S5]`, `[Q1]`, `[Q3]`, `[Q4]`, `[Q5]`)
> **Versión SemVer objetivo (`[Q5]`)**: `npf-web-core-manager/package.json` `0.16.0` → `0.17.0` (`MINOR`, nueva capacidad compatible hacia atrás)

## Why

El backend `npf-svc-core-manager` (`NPF-44.1`, ya `ARCHIVED`) incorporó `stitch_project_id` canónico por repositorio (3FN `[S5]`), derivación segura de `stitch_project_url` y el resumen batch `ProjectResponse.stitch_repositories` para soportar proyectos con múltiples aplicaciones web (p. ej. consola de administración y portal de usuario). Sin embargo, `npf-web-core-manager` únicamente expone el campo legado `projects.stitch_project_url` y carece de controles para registrar, editar o visualizar proyectos Stitch por repositorio. Esta brecha impide gestionar múltiples apps web desde el Wizard, Repositorios, Configuración y Dashboard, obligando a editar datos fuera de la UI o a mantener enlaces desincronizados.

## What Changes

1. **Contratos TypeScript, validación local y cliente HTTP (`[A1]`, `[A3]`, `[S1]`)**:
   - Actualizar `src/types/index.ts` con `ProjectStitchRepositorySummary`, `Project.stitch_repositories`, `ProjectRepository.stitch_project_id` / `stitch_project_url`, `BootstrapRepositoryInput.stitch_project_id` y `RepositoryUpdatePayload`.
   - Añadir en `src/modules/projects/projectValidation.ts` las constantes y utilidades `normalizeStitchProjectId` y `buildStitchProjectUrl` con paridad exacta respecto a `npf-svc-core-manager/app/domain.py` (ID directo, `projects/<id>` o URL canónica `https://stitch.withgoogle.com/projects/<id>`, sin credenciales, puertos explícitos, espacios, query, fragmento ni `> 120` chars en el ID / `> 500` en entrada bruta).
   - Añadir `projectsService.updateRepository` (`PATCH /api/v1/projects/{projectRef}/repositories/{repoRef}` respetando `model_fields_set` por omisión vs `null`) y `useUpdateRepositoryMutation` en `src/hooks/useRepositoriesQuery.ts`.
2. **Wizard de Nuevo Proyecto (`src/modules/projects/ProjectWizardView.tsx`)**:
   - En Paso 2 (`wizard-step-repositories`), añadir campo opcional `stitch_project_id` para repositorios `WEB` con vista previa de enlace derivado, validación inline y visualización en la lista de repositorios agregados.
   - En Paso 4 (`wizard-step-review`), mostrar la vista previa del enlace Stitch por repositorio `WEB` y enviar `stitch_project_id` en `POST /api/v1/projects/bootstrap` (omitiendo la clave cuando esté vacío).
3. **Mapa y Detalle de Repositorios (`src/modules/projects/RepositoriesMapView.tsx`, `RepositoryDetailView.tsx`)**:
   - En `repo-matrix`, añadir columna `Proyecto Stitch` con el `stitch_project_id` y enlace externo seguro `Abrir en Stitch` (`target="_blank" rel="noopener noreferrer"`).
   - En `repository-detail-header`, añadir enlace seguro `Abrir en Stitch` cuando exista un vínculo válido.
   - Incorporar la tarjeta dedicada `data-container="repository-detail-stitch-card"` para ver/copiar el ID y editar o limpiar `stitch_project_id` vía `PATCH /api/v1/projects/{projectRef}/repositories/{repoRef}` con guarda *fail-closed* `OWNER` / `is_system_admin` y bloqueo en `ARCHIVED` (`409 PROJECT_ARCHIVED_READ_ONLY`, `[S2]`).
4. **Configuración del Proyecto (`src/modules/settings/ProjectSettingsView.tsx`)**:
   - Incorporar la sección/tarjeta `data-container="settings-stitch-repositories-card"` listando repositorios web/UI (`repo_type === 'WEB'` o cualquier repositorio que ya tenga `stitch_project_id`) con edición inline, vista previa del enlace, `Copiar`, `Guardar`/`Vincular`, `Desvincular` (`null`) y enlace seguro `Abrir`, respetando RBAC `OWNER` / `is_system_admin` *fail-closed* y bloqueo `ARCHIVED` (`[S2]`).
   - Preservar intacto el campo legado `projects.stitch_project_url` en `settings-general-card` (`[S3]`) con nota de compatibilidad.
5. **Dashboard Multi-Proyecto (`src/modules/projects/ProjectDashboardCard.tsx`)**:
   - Renderizar chips/enlaces externos seguros a Stitch estrictamente desde `project.stitch_repositories` del backend (validados con `isSafeExternalHttpUrl` y `normalizeStitchProjectId(url).error === null` como defensa en profundidad canónica HTTPS Stitch), omitiendo cualquier enlace mock o derivado del campo legado cuando el array venga vacío o ausente.
6. **Pruebas, versión SemVer y documentación viva (`[A4]`, `[Q3]`, `[Q5]`)**:
   - Ampliar/añadir pruebas Vitest cubriendo normalizador, Wizard, Mapa, Detalle, Settings y Dashboard; validar `vitest run --testTimeout=15000` y `tsc && vite build`.
   - Bump `MINOR` en `npf-web-core-manager/package.json` (`0.16.0` → `0.17.0`).
   - Actualizar `npf-doc-technical-design/docs/05-frontend-web.md` (§3.1, §3.8, §5.1 y §5.2) declarando divergencias `[A4](d)` y los nuevos `data-container`.

## Stitch Traceability (`[A4]`)

Proyecto Stitch canónico: **`projects/17060361252442863318`** (`np-factory`, `DESIGN_V2 / REMIX`). Pantallas inspeccionadas en **solo lectura** (sin edición remota de HTML en Stitch):

- `node_8547544683912100036` — *Vínculo Stitch por Aplicación Web — Propuesta* (`settings-stitch-repositories-card`, `repository-detail-stitch-card`, `wizard-step-repositories`, `repo-matrix`, `project-card`)
- `node_10119040237177992449` — *Nuevo Proyecto - Wizard - OpenData*
- `node_13893959505202819783` — *Mapa de Repositorios - OD*
- `node_10604907603849960075` — *Detalle de Repositorio (`od-svc-core-manager`) - OD*
- `node_3813525605763018188` — *Configuración del Proyecto - OD*
- `node_3142751962608551881` — *Dashboard de Proyectos - OpenData*

## Out of Scope

- Cambios de backend, migraciones SQL o endpoints nuevos en `npf-svc-core-manager` (ya cerrados en `NPF-44.1`).
- Eliminación o migración del campo legado `projects.stitch_project_url` (`[S3]`).
- Edición remota de pantallas HTML en Google Stitch (`DESIGN_V2 / REMIX` sin `STITCH_API_KEY`).
- Cambios en `npf-mcp-core-manager` o `npf-watcher` (`npf-watcher` ya preserva `stitch_project_id` durante `sync-openspec`).

## Capabilities

### Modified Capabilities
- `project-wizard-ui`
- `multi-project-dashboard-ui`
- `repositories-map-and-detail-ui`
- `project-settings-and-telegram-ui`

## Impact

- **Archivos afectados en `npf-web-core-manager`**: `package.json`, `src/types/index.ts`, `src/services/projectsService.ts`, `src/hooks/useRepositoriesQuery.ts`, `src/modules/projects/projectValidation.ts`, `src/modules/projects/ProjectWizardView.tsx`, `src/modules/projects/RepositoriesMapView.tsx`, `src/modules/projects/RepositoryDetailView.tsx`, `src/modules/projects/ProjectDashboardCard.tsx`, `src/modules/settings/ProjectSettingsView.tsx` y sus suites Vitest.
- **Documentación externa**: `npf-doc-technical-design/docs/05-frontend-web.md`.
- **Compatibilidad**: 100% compatible hacia atrás; respuestas antiguas sin `stitch_project_id` ni `stitch_repositories` se tratan como vacías/`null` sin errores de ejecución.
