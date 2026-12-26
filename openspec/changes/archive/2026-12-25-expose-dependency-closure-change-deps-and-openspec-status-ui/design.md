# Design: Exponer `dependency_closure_mode`, `change_dependencies` y `openspec_version_status` en UI (`NPF-43.2`)

## 1. Context & Verified Live Backend Contracts

Inspeccionado `npf-svc-core-manager/app/schemas.py` y `app/domain.py` (`NPF-38` / `NPF-39`) para evitar discrepancias nominales (`[D1]`):

### 1.1 `dependency_closure_mode` (`ProjectSettings`)
- Enum exacto: `DependencyClosureMode = Literal["DONE_ONLY", "INCLUDE_IN_REVIEW"]`.
- **Alcance contractual (`app/domain.py:8-13,110-135`, `api.py:2221-2223,2318-2319`)**: aplica **exclusivamente a dependencias entre Historias (`story_dependencies`)**:
  - `DONE_ONLY`: cerradas en `DONE` o `CANCELLED` (default).
  - `INCLUDE_IN_REVIEW`: cerradas en `DONE`, `CANCELLED` o `IN_REVIEW`.
  - **No afecta a `change_dependencies`**, que siempre cierran únicamente en `ARCHIVED` o `CANCELLED` (`CLOSED_CHANGE_DEPENDENCY_PHASES`).
- `ProjectSettingsResponse.dependency_closure_mode`: default `"DONE_ONLY"`.
- `ProjectSettingsUpdate.dependency_closure_mode`: opcional y **no nulable** (listed in `_PROJECT_SETTINGS_NON_NULLABLE_FIELDS`; nunca enviar `null`).
- `NextWorkResponse.dependency_closure_mode`: default `"DONE_ONLY"` (tipado opcional en frontend para paridad).

### 1.2 `change_dependencies` (`ChangeResponse` / `ChangeDetailResponse`)
- `ChangeDependencyItem`:
  ```ts
  export interface ChangeDependencyItem {
    id: string;
    key?: string | null;
    change_slug: string;
    repository_name?: string | null;
    ref: string;
    phase: string;
    is_closed: boolean;
    is_pending: boolean;
  }
  ```
- Campos en `Change`:
  - `depends_on_changes?: ChangeDependencyItem[]`
  - `depends_on_change_refs?: string[]`
  - `change_dependencies_total?: number`
  - `change_dependencies_closed_count?: number`
  - `pending_change_dependencies_count?: number`
  - `pending_change_dependencies?: string[]`
  - `closed_change_dependencies?: string[]`
- `PUT /api/v1/changes/{change_ref}/dependencies` existe en backend, pero queda **fuera de alcance** en `NPF-43.2` (solo lectura en `ChangeInspectPanel`).

### 1.3 `openspec_version_status` (`Project`, `ProjectsSummary`, `Repository`)
> **Corrección contractual verificada**: el enum real en `npf-svc-core-manager/app/schemas.py` y `app/domain.py` es **`UP_TO_DATE`**, NO `MATCH`.

- `OpenSpecVersionStatus = 'UP_TO_DATE' | 'OUTDATED' | 'PARTIAL' | 'UNKNOWN'` (agregado en `ProjectResponse` y `ProjectsSummaryResponse`).
- `RepositoryOpenSpecVersionStatus = 'UP_TO_DATE' | 'OUTDATED' | 'UNKNOWN'` (individual en `RepositoryResponse` y `RepositoryDetailResponse`; nunca devuelve `PARTIAL`).
- `Project`: `openspec_version_status`, `openspec_up_to_date_repositories_count`, `openspec_outdated_repositories_count`, `openspec_unknown_repositories_count`.
- `ProjectsSummaryResponse`: `openspec_version_status`, `openspec_up_to_date_repositories_count`, `openspec_outdated_repositories_count`, `openspec_unknown_repositories_count`, `up_to_date_projects_count`, `partial_projects_count`, `unknown_projects_count`, `target_openspec_version`.
- `ProjectRepository` / `RepositoryDetailResponse`: `openspec_version`, `openspec_version_status`.
- `GET /api/v1/projects` solo admite `openspec_outdated: Optional[bool]`; **no** se enviará ningún filtro `openspec_version_status` inexistente al backend.

## 2. Architecture & Component Design

```mermaid
flowchart LR
    TYPES["src/types/index.ts\n(contratos NPF-38/39)"]
    OSVF["src/modules/projects/\nopenspecVersionFormatters.ts"]
    CF["src/modules/changes/\nchangeFormatters.ts"]
    SETTINGS["ProjectSettingsView.tsx\n#dependency-closure-mode"]
    INSPECT["ChangeInspectPanel.tsx\nchange-dependencies-panel"]
    DASH["ProjectDashboardView.tsx +\nProjectDashboardCard.tsx"]
    REPOS["RepositoriesMapView.tsx +\nRepositoryDetailView.tsx"]

    TYPES --> OSVF
    TYPES --> CF
    TYPES --> SETTINGS
    CF --> INSPECT
    OSVF --> DASH
    OSVF --> REPOS
```

### 2.1 Helper Puro `src/modules/projects/openspecVersionFormatters.ts`
Centraliza la normalización y los metadatos visuales sin dependencias externas (`[A3]`):
- `formatOpenSpecVersion(version?: string | null): string | null` (añade prefijo `v` si falta).
- `resolveProjectOpenSpecStatus(project)`: usa `project.openspec_version_status` si es válido; fallback legado determinista (`is_openspec_outdated ? 'OUTDATED' : openspec_version ? 'UP_TO_DATE' : 'UNKNOWN'`).
- `resolveSummaryOpenSpecStatus(summary)`: usa `summary.openspec_version_status` si es válido; fallback alineado estrictamente con `derive_projects_summary_openspec_status` (`npf-svc-core-manager/app/domain.py:610-632`):
  1. Si `!summary.target_openspec_version?.trim()` o `summary.total_projects_count <= 0` → `'UNKNOWN'`.
  2. Si `summary.outdated_projects_count > 0` → `'OUTDATED'`.
  3. Si `(summary.partial_projects_count ?? 0) > 0` o `((summary.up_to_date_projects_count ?? 0) > 0 && (summary.unknown_projects_count ?? 0) > 0)` → `'PARTIAL'`.
  4. Si `(summary.up_to_date_projects_count ?? 0) > 0` → `'UP_TO_DATE'`.
  5. En cualquier otro caso → `'UNKNOWN'`.
- `resolveRepositoryOpenSpecStatus(repo)`: usa `repo.openspec_version_status` si pertenece a `UP_TO_DATE | OUTDATED | UNKNOWN`; si falta, devuelve `'UNKNOWN'` (nunca asume `'UP_TO_DATE'` sin `target_openspec_version`).
- `getOpenSpecStatusMeta(status)`:
  | Status | Etiqueta corta | Clase Tailwind | Icono `lucide-react` |
  | :--- | :--- | :--- | :--- |
  | `UP_TO_DATE` | `Al día` | `bg-emerald-50 text-emerald-700 border-emerald-200` | `CheckCircle2` |
  | `OUTDATED` | `Desactualizado` | `bg-amber-50 text-amber-800 border-amber-200` | `AlertTriangle` |
  | `PARTIAL` | `Parcial` | `bg-sky-50 text-sky-700 border-sky-200` | `AlertCircle` |
  | `UNKNOWN` | `Sin verificar` | `bg-slate-100 text-slate-600 border-slate-200` | `HelpCircle` |
- `formatOpenSpecCountsTooltip({ upToDate, outdated, unknown, targetVersion })`: resume contadores en español para tooltips (`title` / `aria-label`).

### 2.2 `ProjectSettingsView.tsx` (`#dependency-closure-mode`)
- Replica el patrón exacto de `#approval-mode` dentro de `settings-openspec-card` (`#sec-openspec`):
  - `DEPENDENCY_CLOSURE_MODE_OPTIONS` (aplicable **solo a dependencias entre Historias**; **no** afecta a `change_dependencies`, que siempre cierran únicamente en `ARCHIVED`/`CANCELLED`):
    - `DONE_ONLY`: *"Solo completadas o canceladas (DONE_ONLY)"* — Por defecto; una dependencia entre Historias solo se considera cerrada en `DONE` o `CANCELLED` (no afecta a `change_dependencies`, que cierran en `ARCHIVED`/`CANCELLED`).
    - `INCLUDE_IN_REVIEW`: *"Incluir en revisión (INCLUDE_IN_REVIEW)"* — Considera cerradas las dependencias entre Historias en `DONE`, `CANCELLED` o `IN_REVIEW` (no afecta a `change_dependencies`, que cierran en `ARCHIVED`/`CANCELLED`).
  - `normalizeDependencyClosureMode(value)`: fallback seguro a `'DONE_ONLY'` ante payloads antiguos.
  - Añade `dependency_closure_mode` en `SettingsFormState`, `toSettingsFormState` y `buildSettingsPatchPayload`: validación explícita contra `{'DONE_ONLY', 'INCLUDE_IN_REVIEW'}`, omisión cuando no cambia y nunca envía `null`.
  - En `ProjectSettingsView.tsx`, `#dependency-closure-mode` se deshabilita cuando `controlsDisabled || isArchived` (cubriendo `OWNER` / `is_system_admin` *fail-closed* y proyectos `ARCHIVED`, `[S2]`). En `ARCHIVED`, muestra además nota breve indicando modo solo lectura para la política.
  - Actualiza el mensaje de error `422` en `mapSaveSettingsError` para mencionar el modo de cierre de dependencias.

### 2.3 `ChangeInspectPanel.tsx` (`change-dependencies-panel`)
- Añade helper `getChangeDependencyPath(projectKey, ref)` y `normalizeChangeDependencies(change)` en `changeFormatters.ts`:
  - Prioriza `change.depends_on_changes[]` cuando tiene elementos.
  - Si está vacío/ausente pero existen refs en `pending_change_dependencies` o `closed_change_dependencies`, construye filas mínimas (`is_pending`/`is_closed`) sin inventar fases ni repositorios.
  - Enlace seguro URL-encoded: `/projects/${encodeURIComponent(projectKey)}/changes/${encodeURIComponent(ref)}`.
  - Contadores efectivos: usa `change_dependencies_total`, `change_dependencies_closed_count` y `pending_change_dependencies_count` cuando sean numéricos, con fallback derivado de la lista normalizada.
- Renderiza `data-container="change-dependencies-panel"` inmediatamente después de la tarjeta de contexto y antes de `OpenSpecArtifactGraph`:
  - Siempre visible para consistencia de layout y auditoría visual Playwright (`[A4]`).
  - Cabecera: icono `GitBranch` / `Link2`, título `"Dependencias de Change"`, resumen `"X/Y cerradas"` y badge ámbar `"N pendiente(s)"` si `pending > 0` (o verde `"Todas cerradas"` si `total > 0 && pending === 0`).
  - Lista de filas compactas: `<Link>` monospace (`key || ref`), `change_slug` (si difiere), `repository_name`, badge `phase` (`getPhaseBadgeMeta`), y badge explícito `Cerrada` (esmeralda) o `Pendiente` (ámbar).
  - Fallback vacío cuando `total === 0`: `"Sin dependencias de Change registradas."`.

### 2.4 `ProjectDashboardView.tsx`, `ProjectDashboardCard.tsx`, `RepositoriesMapView.tsx` & `RepositoryDetailView.tsx`
- **`dashboard-kpi-openspec` (`ProjectDashboardView.tsx`)**:
  - Muestra cobertura `synced_repositories_count / connected_repositories_count` y badge `data-container="openspec-version-status-badge"` con el estado agregado `resolveSummaryOpenSpecStatus(summary)`.
  - Chips compactos cuando `> 0`: `${outdated_projects_count} desact.` (ámbar), `${partial_projects_count} parcial` (cielo), `${unknown_projects_count} sin verif.` (gris); si todos están al día y `UP_TO_DATE`, conserva `"Al día"`.
  - Sublínea `Objetivo: vX.Y.Z` y tooltip `title` con desglose de repositorios (`up_to_date`, `outdated`, `unknown`).
  - Los filtros de pestaña se mantienen intactos (`Todos`, `OpenSpec desactualizado` usando `openspec_outdated=true`, `Archivados`).
- **`project-card` (`ProjectDashboardCard.tsx`)**:
  - Reemplaza la lógica binaria `is_openspec_outdated ? desactualizado : al día` por `resolveProjectOpenSpecStatus(project)` + `getOpenSpecStatusMeta(status)` en `data-container="openspec-version-status-badge"`.
  - Muestra `vX.Y.Z · <etiqueta>` (o solo `<etiqueta>` si falta versión, ej. `Sin verificar`).
  - Para `PARTIAL` o cuando `openspec_unknown_repositories_count > 0` o `openspec_outdated_repositories_count > 0`, incluye tooltip `title` con el desglose real y sufijo compacto (ej. `· N sin verif.` en `PARTIAL` cuando `unknown > 0`).
- **`repo-matrix` (`RepositoriesMapView.tsx`)**:
  - Añade columna `OpenSpec` (entre `Capa` y `Proyecto Stitch`, o junto a `Proyecto Stitch`) mostrando `formatOpenSpecVersion(repo.openspec_version)` (o `—`) y `data-container="openspec-version-status-badge"` con `resolveRepositoryOpenSpecStatus(repo)` (`UP_TO_DATE` | `OUTDATED` | `UNKNOWN`).
  - Cero fetches extra (`openspec_version` y `openspec_version_status` ya vienen en `GET /api/v1/projects/{ref}/repositories`).
- **`repository-detail-header` (`RepositoryDetailView.tsx`)**:
  - Añade badge `data-container="openspec-version-status-badge"` junto a la fila de badges del encabezado (mostrando `OpenSpec vX.Y.Z · <etiqueta>` o `OpenSpec · Sin verificar`).

## 3. Stitch Read-Only Alignment (`[A4]`) & Decision `9b3d3441` Reconciliation

Proyecto canónico: `17060361252442863318` (`np-factory`, `DESIGN_V2 / REMIX`). No se ejecuta ninguna edición remota HTML en Stitch; divergencias declaradas `[A4](d)`:

| Stitch ID | Pantalla | Cambio UI / Divergencia `[A4](d)` |
| :--- | :--- | :--- |
| `node_3813525605763018188` | Configuración del Proyecto - OD | `#dependency-closure-mode` dentro de `settings-openspec-card` (`#sec-openspec`), paridad visual con `#approval-mode`. |
| `node_1952141778839719652` | Inspección de Change (OD-14.1) - OD | Nuevo contenedor `change-dependencies-panel` en `ChangeInspectPanel` bajo resumen de contexto. |
| `node_11192088549311678533` | Inspección de Change (OD-14.2) - OD | Mismo `change-dependencies-panel` (incluye fallback limpio cuando no hay dependencias). |
| `node_3142751962608551881` | Dashboard de Proyectos - OpenData | `openspec-version-status-badge` con 4 estados reales (`UP_TO_DATE`, `OUTDATED`, `PARTIAL`, `UNKNOWN`) y contadores en `dashboard-kpi-openspec` y `project-card`. |
| `node_13893959505202819783` | Mapa de Repositorios - OD | Columna `OpenSpec` con `openspec-version-status-badge` en `repo-matrix`. |
| `node_10604907603849960075` | Detalle de Repositorio (od-svc-core-manager) - OD | `openspec-version-status-badge` en `repository-detail-header`. |
| `node_6799900640028979077` | Cockpit / Dashboard Operativo - OD | Reconciliación documental `9b3d3441-2f6c-41f0-af3d-ba88c0b3551f` en `docs/05-frontend-web.md` §5.1: consolidar filas 6 y 21 en esta única pantalla desktop viva, dejando traza histórica de que el usuario eligió `keep_alta_sintesis` (`node_4626840747927329040`) el `2026-12-24` pero `list_screens(17060361252442863318)` confirma que `node_4626840747927329040` ya fue retirado de Stitch. |
| `node_3248813142073565436` | Revisión Rápida de Changes Pendientes - OD | Registro en §5.1 como pantalla viva de referencia aún no implementada en la SPA (completando inventario honesto 21/21). |

## 4. Playwright Visual Audit Harness Impact (`NPF-55.2`)

- `e2e/visual-audit/manifest.ts`:
  - Añadir `'openspec-version-status-badge'` a `01-dashboard`, `07-repositories-map` y `08-repository-detail`.
  - Añadir `'change-dependencies-panel'` a `06-change-inspect`.
- `e2e/visual-audit/fixtures.ts`:
  - `mockSettings`: añadir `dependency_closure_mode: 'DONE_ONLY'`.
  - `mockChangeDetail`: añadir `depends_on_changes` (ej. 1 dependencia cerrada `NPF-53.2` y/o 1 pendiente `NPF-54.1`), `depends_on_change_refs`, `change_dependencies_total`, `change_dependencies_closed_count`, `pending_change_dependencies_count`, `pending_change_dependencies`, `closed_change_dependencies`.
  - `mockProjects`: `NPF` con `openspec_version_status: 'UP_TO_DATE'` y contadores reales; `DEMO` con `openspec_version_status: 'PARTIAL'` (`up_to_date: 1, outdated: 0, unknown: 1`) para auditar visualmente el contraste cromático.
  - `mockProjectsSummary`: añadir `openspec_version_status: 'PARTIAL'`, `up_to_date_projects_count: 1`, `partial_projects_count: 1`, `unknown_projects_count: 0`, `openspec_up_to_date_repositories_count: 5`, `openspec_outdated_repositories_count: 0`, `openspec_unknown_repositories_count: 1`.
  - `mockRepositories`: los 4 repositorios de `NPF` (`npf-web-core-manager`, `npf-svc-core-manager`, `npf-mcp-core-manager`, `npf-doc-constitution`) declaran `openspec_version: '2.4.2'` y `openspec_version_status: 'UP_TO_DATE'`, manteniendo consistencia exacta con `mockProjects[0]` (`NPF`: `4/4 UP_TO_DATE`), `mockProjects[1]` (`DEMO`: `PARTIAL`, `up_to_date: 1, outdated: 0, unknown: 1`) y `mockProjectsSummary` (`PARTIAL`, `up_to_date_projects_count: 1, partial_projects_count: 1, unknown_projects_count: 0, openspec_up_to_date_repositories_count: 5, openspec_outdated_repositories_count: 0, openspec_unknown_repositories_count: 1`). `mockRepositoryDetail` hereda de `mockRepositories[0]` (`UP_TO_DATE`). La cobertura exhaustiva de `UP_TO_DATE`, `OUTDATED`, `PARTIAL` y `UNKNOWN` en las tres vistas se garantiza en Vitest.
- `src/test/visualAuditHarness.test.ts`: actualizar aserciones si comprueban contenedores específicos.
- Al finalizar QA de implementación: ejecutar `npm run test:visual-audit` y eliminar `.visual-audit/` antes de cerrar para preservar limpio `git status --porcelain`.

## 5. SemVer Strategy (`[Q5]`, `[Q4]`) & Living Docs

- Bump **`MINOR`: `0.21.0` → `0.22.0`** (nuevas capacidades compatibles hacia atrás):
  - `npf-web-core-manager/package.json` (`"version": "0.22.0"`)
  - `npf-web-core-manager/package-lock.json` (raíz `"version": "0.22.0"` y `packages[""].version: "0.22.0"`)
  - `npf-web-core-manager/src/version.ts` (`export const APP_VERSION = '0.22.0';`)
  - `npf-doc-technical-design/docs/01-arquitectura.md:33` (`npf-web-core-manager (0.22.0, tags v*)`)
  - Nota de commit local: incluir `[skip ci]`.
- Living docs en `npf-doc-technical-design/docs/05-frontend-web.md`:
  - §3.1: documentar `openspec_version_status` (`UP_TO_DATE`/`OUTDATED`/`PARTIAL`/`UNKNOWN`) y contadores en Dashboard.
  - §3.8: documentar `#dependency-closure-mode` en Settings, `change-dependencies-panel` en Change Inspect, `openspec_version_status` en Repositorios y actualizar el bullet resuelto de `NPF-38` / `NPF-39`.
  - §5.1: actualizar filas 4, 10, 11, 13, 14, 16, 19; consolidar filas 6 y 21 en `node_6799900640028979077` con traza histórica de `node_4626840747927329040` (`9b3d3441`); añadir fila para `node_3248813142073565436` (21 pantallas vivas).
  - §5.2: añadir `change-dependencies-panel` y `openspec-version-status-badge`.
  - §5.3: reflejar contenedores actualizados en el arnés visual.

## 6. Risks & Mitigations

- **Confusión `MATCH` vs `UP_TO_DATE`**: mitigado verificando `npf-svc-core-manager/app/schemas.py` y tipando estrictamente `UP_TO_DATE | OUTDATED | PARTIAL | UNKNOWN` (`UP_TO_DATE | OUTDATED | UNKNOWN` en repositorios).
- **Payloads legacy sin campos nuevos**: todos los campos nuevos son opcionales en `src/types/index.ts` con fallbacks seguros (`'DONE_ONLY'`, lista vacía, `'UNKNOWN'` o derivación desde `is_openspec_outdated`) para no romper entornos en despliegue gradual.
- **Contención de Vitest en Windows**: ejecutar verificación con `--testTimeout=15000 --poolOptions.forks.minForks=1 --poolOptions.forks.maxForks=4`.
- **RBAC `ARCHIVED` en Settings**: `controlsDisabled` en `ProjectSettingsView.tsx` no incluye `isArchived` actualmente; `#dependency-closure-mode` aplicará explícitamente `controlsDisabled || isArchived` sin alterar el alcance de otros controles ajenos.
