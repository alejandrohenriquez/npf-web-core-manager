# Proposal: Pipeline Telemetry Cockpit UI (`NPF-53.2`)

> **Historia padre**: `NPF-53` — *Telemetría operativa del pipeline: duración por fase, reintentos y uso de modelos* (Épica `NPF-E9`)
> **Dependencia upstream**: `NPF-53.1` (`pipeline-telemetry-metrics-api`, `npf-svc-core-manager` `0.16.0`, estado `ARCHIVED`)
> **Repositorio**: `npf-web-core-manager` (`0.19.0` → **`0.20.0`**, `MINOR` `[Q5]`)
> **Principios constitucionales**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q2]`, `[Q3]`, `[Q4]`, `[Q5]`

## Why

`NPF-53.1` (`ARCHIVED`, `npf-svc-core-manager` `0.16.0`) ya expone `GET /api/v1/projects/{project_ref}/pipeline-metrics?window_days=7|30|90|all`, pero `npf-web-core-manager` (`0.19.0`) aún no muestra duración por fase, tasas de rechazo `[RETRY:REVIEW]`/`[RETRY:QA]`, throughput archivado con cuellos de botella por repositorio ni distribución de agentes/modelos. Esta interfaz dentro del Cockpit permite diagnosticar demoras y calidad del pipeline sin añadir librerías pesadas (`[A3]`), respetando el diseño existente y Stitch (`[A4]`), y degradando limpiamente cuando el backend desplegado aún no publica `0.16.0` o faltan metadatos (`[D1]`).

## What Changes

- **Contratos TypeScript y cliente REST** (`src/types/index.ts`, `src/services/projectsService.ts`): añadir `PipelineTelemetryWindow` (`'7' | '30' | '90' | 'all'`), `PipelineMetricsResponse` y todos sus sub-modelos fieles a `npf-svc-core-manager/app/schemas.py`, más `projectsService.getProjectPipelineMetrics(projectRef, windowDays)`.
- **Hook React Query + coherencia SSE** (`src/hooks/usePipelineMetricsQuery.ts`, `src/modules/realtime/RealtimeEventsContext.tsx`): consulta `['pipeline_metrics', projectKey, windowDays]` con `useRealtimeRefetchInterval(30_000)`, sin reintentos innecesarios ante `401/403/404/422` e invalidación SSE en `openspec.sync.completed`, `story.updated`, `change.updated` y `stream.reset`.
- **Formateadores puros** (`src/modules/projects/pipelineTelemetryFormatters.ts`): formateo honesto de duraciones (`null` → `—`), tasas de rechazo, tendencias, `model: null` / `agent_name: null`, badges de severidad de cuello de botella y errores sanitizados (`[S1]`).
- **Sección `PipelineTelemetrySection` en el Cockpit** (`src/modules/projects/PipelineTelemetrySection.tsx` integrada en `ProjectOperationsDashboard.tsx` como Zona 5 tras `cockpit-columns`):
  - Selector de ventana `7d | 30d | 90d | Todo` (`window_days=7|30|90|all`, default `30`).
  - KPIs de duración promedio/mediana (`PLANNING`, `APPLYING`, `VERIFYING` + `active_count`), rechazos `[RETRY:REVIEW]`/`[RETRY:QA]` (totales, distintos, denominador y tasa acotada o `—`) y throughput archivado con tendencia (omitida/`—` en `all`).
  - Banner determinista de cuello de botella (`bottleneck` cuando no es `null`, enlazando al repositorio afectado si existe).
  - Gráfico SVG nativo de `throughput.by_period` (sin nuevas dependencias `[A3]`) y tabla/cards responsivas de `throughput.by_repository`.
  - Distribución de agentes (`agent_distribution`), distribución de modelos (`model_distribution`, `is_attributed: false` → `"Sin modelo atribuido"`), snapshot de agentes activos (`active_agents_snapshot`) y avisos `data_quality`.
  - Degradación no bloqueante ante `404` (p. ej. backend aún en `< 0.16.0`), `403`, `422`, `5xx` o error de red sin afectar las Zonas 1–4 ni el redirect `?story=`.
- **Referencia Google Stitch (`[A4]`)**: proyecto canónico `17060361252442863318` (`np-factory`, `DESIGN_V2 / REMIX`). Pantallas inspeccionadas en solo lectura (`get_project`, `list_screens`, `get_screen`, `download_file`): `node_6799900640028979077` (*Cockpit / Dashboard Operativo - OD*, desktop `1280x1414`), `node_2259157216580984441` (*Cockpit Operativo (Motorola Moto G67) - OD*, móvil `412x3070`) y `node_3142751962608551881` (*Dashboard de Proyectos - OpenData*, desktop `1280x1171`). Sin ediciones remotas en Stitch; contenedores nuevos en `kebab-case` declarados como `[A4](d)`.
- **Versionado SemVer (`[Q5]`, `[Q4]`)**: bump `MINOR` **`0.19.0 → 0.20.0`** alineado en `package.json`, `package-lock.json` (raíz y `packages[""]`) y `src/version.ts` (`APP_VERSION`), más documentación viva en `npf-doc-technical-design`.

## Capabilities

### New Capabilities
- `pipeline-telemetry-cockpit-ui`: Sección de telemetría operativa del pipeline dentro del Cockpit (`/projects/:projectKey`) respaldada por `GET /api/v1/projects/{project_ref}/pipeline-metrics`, con selector de ventana, KPIs honestos, throughput SVG nativo, desglose por repositorio, cuello de botella, distribución de agentes/modelos, `data_quality`, degradación `404`/`error`, coherencia SSE y alineación SemVer `0.20.0`.

### Modified Capabilities
- *(Ninguna — las Zonas 1–4 de `project-cockpit-ui` y el redirect `?story=` se preservan intactos.)*

## Impact

- **Archivos nuevos**: `src/hooks/usePipelineMetricsQuery.ts`, `src/modules/projects/pipelineTelemetryFormatters.ts`, `src/modules/projects/PipelineTelemetrySection.tsx`, `src/modules/projects/__tests__/PipelineTelemetrySection.test.tsx`, `src/services/__tests__/projectsServiceTelemetry.test.ts`.
- **Archivos modificados**: `src/types/index.ts`, `src/services/projectsService.ts`, `src/modules/projects/ProjectOperationsDashboard.tsx`, `src/modules/realtime/RealtimeEventsContext.tsx`, `package.json`, `package-lock.json`, `src/version.ts` (y ajuste menor en mocks de `ProjectOperationsDashboard.test.tsx` si corresponde).
- **Documentación viva (`npf-doc-technical-design`)**: `docs/05-frontend-web.md` (§3.8, §4, §5.1, §5.2) y `docs/01-arquitectura.md:33` (`0.20.0`).
- **Fuera de alcance**: cambios en `npf-svc-core-manager`, `npf-mcp-core-manager`, `npf-watcher`, migraciones SQL, edición remota HTML en Stitch `DESIGN_V2`, nuevas librerías de gráficos o rutas/vistas nuevas independientes del Cockpit.
