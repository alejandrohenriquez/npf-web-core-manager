# Tasks: `multi-web-repository-stitch-id-and-links-ui` (`NPF-46.1`)

## 1. Contratos, Validación Local y Cliente HTTP

- [x] 1.1 Actualizar `src/types/index.ts` añadiendo `ProjectStitchRepositorySummary`, `Project.stitch_repositories`, `ProjectRepository.stitch_project_id`, `ProjectRepository.stitch_project_url`, `BootstrapRepositoryInput.stitch_project_id` y `RepositoryUpdatePayload` (alineado a `npf-svc-core-manager/app/schemas.py`, `NPF-44.1`).
- [x] 1.2 Añadir en `src/modules/projects/projectValidation.ts` las constantes `STITCH_PROJECT_ID_MAX_LENGTH`, `STITCH_CANONICAL_HOST` y `STITCH_PROJECT_BASE_URL`, más `normalizeStitchProjectId`, `buildStitchProjectUrl` e `isWebOrStitchRepository` con paridad exacta respecto a `app/domain.py` (incluyendo rechazo de puertos explícitos como `:443`, `http://`, host ajeno, credenciales, espacios, query, fragmento, `>120` chars de ID y `>500` de entrada bruta), manteniendo intacta `validateStitchProjectUrl` (`[S1]`, `[S3]`).
- [x] 1.3 Añadir `projectsService.updateRepository` (`PATCH /api/v1/projects/{projectRef}/repositories/{repoRef}` respetando `model_fields_set`) en `src/services/projectsService.ts`, `useUpdateRepositoryMutation` (invalidando `repositories`, `repository_detail`, `project` y `projects`) en `src/hooks/useRepositoriesQuery.ts`, y los helpers `canEditRepositoryStitchForProject` y `mapRepositoryStitchError` en `src/modules/projects/repositoryFormatters.ts` (`[S1]`, `[S2]`).

## 2. Wizard de Nuevo Proyecto (`ProjectWizardView.tsx`)

- [x] 2.1 Extender `DraftRepository` y el Paso 2 (`wizard-step-repositories`) en `src/modules/projects/ProjectWizardView.tsx` con el campo opcional `stitch_project_id` (`#new-repo-stitch-id`) para repositorios `WEB`, vista previa del enlace derivado `https://stitch.withgoogle.com/projects/{id}`, validación inline, limpieza del borrador al cambiar a un tipo distinto de `WEB`, y visualización en `#repo-list` (alineado a `node_8547544683912100036` y `node_10119040237177992449`, `[A4]`).
- [x] 2.2 Actualizar el Paso 4 (`wizard-step-review`) y `handleSubmitBootstrap` en `src/modules/projects/ProjectWizardView.tsx` para previsualizar enlaces Stitch seguros por repositorio `WEB` y enviar `stitch_project_id` normalizado (omitiendo la clave cuando esté vacío) en `POST /api/v1/projects/bootstrap`.

## 3. Mapa y Detalle de Repositorios (`RepositoriesMapView.tsx`, `RepositoryDetailView.tsx`)

- [x] 3.1 Añadir en `repo-matrix` de `src/modules/projects/RepositoriesMapView.tsx` la columna `Proyecto Stitch` mostrando `stitch_project_id` y enlace seguro `Abrir en Stitch` (`target="_blank" rel="noopener noreferrer"`) validado con `isSafeExternalHttpUrl(url)` y `normalizeStitchProjectId(url).error === null` (no depender de `resolveSafeExternalUrl`), omitiendo `<a href>` ante URLs inseguras o con credenciales embebidas (`[S1]`) y mostrando `—` cuando no está configurado (alineado a `node_13893959505202819783`).
- [x] 3.2 Añadir en `repository-detail-header` de `src/modules/projects/RepositoryDetailView.tsx` el enlace seguro `Abrir en Stitch` (`rel="noopener noreferrer"`) validado con `isSafeExternalHttpUrl(url)` y `normalizeStitchProjectId(url).error === null` (no depender de `resolveSafeExternalUrl`), e implementar la tarjeta `data-container="repository-detail-stitch-card"` para ver/copiar el ID (con enlace seguro bajo la misma validación) y editar o limpiar `stitch_project_id` vía `PATCH /projects/:key/repositories/:repoRef` con guarda *fail-closed* `OWNER` / `is_system_admin` y bloqueo en `ARCHIVED` (`409 PROJECT_ARCHIVED_READ_ONLY`, `[S1]`, `[S2]`, alineado a `node_10604907603849960075` y `node_8547544683912100036`).

## 4. Configuración del Proyecto (`ProjectSettingsView.tsx`)

- [x] 4.1 Incorporar la navegación `#sec-stitch` y la tarjeta `data-container="settings-stitch-repositories-card"` en `src/modules/settings/ProjectSettingsView.tsx` consumiendo `useRepositoriesMapQuery(projectKey)`, listando repositorios web/UI (`isWebOrStitchRepository`), mostrando contador de vinculados, edición inline con vista previa/validación, `Abrir` (validado con `isSafeExternalHttpUrl(url)` y `normalizeStitchProjectId(url).error === null`, no solo `resolveSafeExternalUrl`, y `aria-label` sin colisionar con el enlace legado), `Copiar`, `Guardar`/`Vincular`, `Desvincular` (`null`), RBAC `OWNER` / `is_system_admin` *fail-closed* y bloqueo `ARCHIVED` (`[S1]`, `[S2]`), estados `loading`/`empty`/`error` con `Reintentar`, y preservando intacto el campo legado `projects.stitch_project_url` en `settings-general-card` (`[S3]`, alineado a `node_3813525605763018188` y `node_8547544683912100036`).

## 5. Dashboard Multi-Proyecto (`ProjectDashboardCard.tsx`)

- [x] 5.1 Actualizar `src/modules/projects/ProjectDashboardCard.tsx` para renderizar chips seguros `Stitch:` exclusivamente desde `project.stitch_repositories` (validados con `isSafeExternalHttpUrl(url)` y `normalizeStitchProjectId(url).error === null`, sin depender de `resolveSafeExternalUrl`, `target="_blank" rel="noopener noreferrer"`, etiqueta legible con `repository_name` en `title`/`aria-label`), sin enlaces mock ni uso del campo legado `projects.stitch_project_url` cuando `stitch_repositories` esté ausente o vacío (`[S1]`, alineado a `node_3142751962608551881` y `node_8547544683912100036`).

## 6. Pruebas Automatizadas y Build (`[Q3]`)

- [x] 6.1 Añadir/actualizar pruebas unitarias y de integración para `normalizeStitchProjectId`/`buildStitchProjectUrl` (incluyendo `:443`, `http://`, host ajeno, credenciales, espacios, query, fragmento, `>120`/`>500`), `projectsService.updateRepository` (`src/services/__tests__/projectsServiceRepositories.test.ts`), `ProjectWizardView.test.tsx`, `RepositoriesMapView.test.tsx`, `RepositoryDetailView.test.tsx`, `ProjectSettingsView.test.tsx` (incluyendo mock de `GET /projects/NPF/repositories`) y `ProjectDashboardView.test.tsx`, agregando pruebas explícitas de rechazo de URL con credenciales embebidas (`https://user:pass@stitch.withgoogle.com/projects/123` y `https://@stitch.withgoogle.com/projects/123`) en Mapa, Detalle y Dashboard.
- [x] 6.2 Ejecutar `.\node_modules\.bin\vitest.cmd run --testTimeout=15000` y `npm run build` (`tsc && vite build`) en `npf-web-core-manager`, verificando 0 errores y 0 regresiones.

## 7. SemVer y Documentación de Diseño Técnico (`[Q5]`, `[A4]`)

- [x] 7.1 Incrementar `version` en `npf-web-core-manager/package.json` de `0.16.0` a `0.17.0` (`MINOR`, nueva capacidad compatible hacia atrás según Constitución `v1.3.0` `[Q5]`).
- [x] 7.2 Actualizar `npf-doc-technical-design/docs/05-frontend-web.md` (§3.1, §3.8, §5.1 filas 4, 5, 13, 14, 16, registrando explícitamente `node_8547544683912100036` como fila propia en la tabla de inventario §5.1 y actualizando el conteo del encabezado de `19 canónicas + 1 variante pendiente de decisión` a `20 canónicas + 1 variante pendiente de decisión`, y §5.2 añadiendo `settings-stitch-repositories-card` y `repository-detail-stitch-card`) declarando todas las divergencias `[A4](d)`.

## 8. Remediación QA (`[RETRY:QA 1/2]`)

- [x] QA.1 Alinear `package-lock.json` (líneas 3 y 9) y `src/version.ts` (`export const APP_VERSION = '0.17.0';`, renderizado por `src/components/layout/Header.tsx:156`) con `package.json` (`0.17.0`), manteniendo consistencia con `.github/workflows/semver.yml`, `script/semver.ps1` y Constitución `v1.3.0` (`[Q5]`, `[Q4]`, Prohibición #8).
- [x] QA.2 Completar el test `'blocks settings-stitch-repositories-card for ARCHIVED and non-OWNER and handles empty/error repository states'` en `src/modules/settings/__tests__/ProjectSettingsView.test.tsx` con aserciones explícitas para un rol no-`OWNER` (p. ej. `DEVELOPER` o `VIEWER`) y para fallo en `GET /api/v1/users/me` verificando inputs/botones `Guardar`/`Vincular`/`Desvincular` deshabilitados y cero peticiones `PATCH` (escenario delta `Bloqueo fail-closed para roles no-OWNER y proyectos ARCHIVED`), y re-ejecutar `.\node_modules\.bin\vitest.cmd run --testTimeout=15000` y `npm run build`.
