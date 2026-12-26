# Design: Pipeline Telemetry Cockpit UI (`NPF-53.2`)

## Context

- **Historia / Épica**: `NPF-53` / `NPF-E9` (dependencia `NPF-53.1` ya `ARCHIVED`, `npf-svc-core-manager` `0.16.0`).
- **Contrato upstream verificado en vivo** (`npf-svc-core-manager/app/api.py:1870`, `app/schemas.py`, `app/domain.py:2501`, `app/services.py:5493`):
  - `GET /api/v1/projects/{project_ref}/pipeline-metrics?window_days={7|30|90|all}` (default `"30"`, case-insensitive; inválido → `422 VALIDATION_ERROR`).
  - RBAC: `require_project_role("VIEWER")` (`401` anónimo con auth activa, `403` sin membresía, `404 PROJECT_NOT_FOUND`).
  - Nota operativa: si un entorno remoto aún ejecuta `< 0.16.0`, FastAPI responde `404` con `code: 'HTTP_ERROR'` (`{"detail": "Not Found"}`).
- **Inspección de código vivo en `npf-web-core-manager` (`0.19.0`)**:
  - `src/modules/projects/ProjectOperationsDashboard.tsx`: redirige `?story=` antes de renderizar `ProjectOperationsDashboardContent` (verificado por test `expect(fetchSpy).not.toHaveBeenCalled()`). Zonas 1–4 ya usan `Card`, `Badge`, `Button`, `lucide-react`, tokens Tailwind `slate-*`/`indigo-*`/`emerald-*`/`amber-*`/`red-*`/`purple-*`/`sky-*` y gráfico `<svg>` nativo en `cockpit-throughput-panel`.
  - `src/modules/realtime/RealtimeEventsContext.tsx`: exporta `useRealtimeRefetchInterval(fallbackMs)` y centraliza invalidación SSE en `invalidateForDomainEvent` / `invalidateForStreamReset`.
  - `src/version.ts`: `export const APP_VERSION = '0.19.0';` (consumido por `src/components/layout/Header.tsx:156`).
  - No existen librerías de charts en `package.json` (`[A3]`: no se añadirá ninguna).

## Goals / Non-Goals

**Goals:**
- Integrar una Zona 5 modular (`PipelineTelemetrySection`) dentro del Cockpit existente (`/projects/:projectKey`) sin alterar el layout ni las pruebas de las Zonas 1–4.
- Reproducir exactamente `PipelineMetricsResponse` en TypeScript sin inventar datos faltantes (`null` → `—`, `model: null` → `"Sin modelo atribuido"`, `data_quality` explícito).
- Degradar con elegancia ante `404` (backend pre-`0.16.0`), `403`, `422`, `5xx` y errores de red.
- Mantener coherencia SSE y SemVer `0.19.0 → 0.20.0` alineado en `package.json`, `package-lock.json` y `src/version.ts`.

**Non-Goals:**
- No crear una ruta SPA nueva ni añadir pestañas top-level en `Header.tsx`.
- No instalar `recharts`/`chart.js`/`echarts` ni modificar `npf-svc-core-manager` o `npf-watcher`.
- No editar HTML remoto en Stitch `DESIGN_V2` (`edit_screens` / `generate_screen_from_text` / `generate_variants`).

## Decisions

### 1. Ubicación en el Cockpit (Zona 5 tras `cockpit-columns`)
Se renderiza `<PipelineTelemetrySection projectKey={dashboard.project_key} />` al final de `ProjectOperationsDashboardContent`, **después** de `cockpit-columns`.
- **Por qué**: garantiza que el redirect `?story=` salga antes sin emitir peticiones HTTP (`expect(fetchSpy).not.toHaveBeenCalled()`), evita disparar `/pipeline-metrics` cuando `/dashboard` ya falló por `404`/`403`, y preserva intacto el flujo visual de acción primero (Zonas 1–4) del Cockpit.

### 2. Contratos TypeScript exactos (`src/types/index.ts`)
Espejo 1:1 de `npf-svc-core-manager/app/schemas.py`:

```ts
export type PipelineTelemetryWindow = '7' | '30' | '90' | 'all';
export type PipelineTelemetryWindowKey = '7d' | '30d' | '90d' | 'all';
export type PipelineTelemetryPhase = 'PLANNING' | 'APPLYING' | 'VERIFYING';
export type PipelineBottleneckSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface PhaseDurationMetric {
  phase: PipelineTelemetryPhase;
  sample_count: number;
  avg_seconds: number | null;
  median_seconds: number | null;
  avg_hours: number | null;
  median_hours: number | null;
  active_count: number;
}

export interface PipelineRetryMetrics {
  review_retries_total: number;
  qa_retries_total: number;
  review_rejected_changes_count: number;
  qa_rejected_changes_count: number;
  review_denominator_changes_count: number;
  qa_denominator_changes_count: number;
  review_rejection_rate_pct: number | null;
  qa_rejection_rate_pct: number | null;
}

export interface PipelineThroughputPeriodItem {
  bucket_start: string;
  label: string;
  archived_changes_count: number;
}

export interface PipelineRepositoryMetricsItem {
  repository_id: string;
  repository_name: string;
  repo_type: string;
  archived_changes_count: number;
  active_changes_count: number;
  blocked_changes_count: number;
  review_retries_total: number;
  qa_retries_total: number;
  avg_applying_hours: number | null;
}

export interface PipelineBottleneckSummary {
  phase: PipelineTelemetryPhase | null;
  repository_id: string | null;
  repository_name: string | null;
  reason: string;
  severity: PipelineBottleneckSeverity;
}

export interface AgentDistributionItem {
  agent_name: string | null;
  model: string | null;
  author_type: string;
  executions_count: number;
  share_pct: number;
}

export interface ModelDistributionItem {
  model: string | null;
  is_attributed: boolean;
  executions_count: number;
  share_pct: number;
}

export interface ActiveAgentCountItem {
  agent_name: string;
  changes_count: number;
}

export interface PipelineTelemetryDataQuality {
  total_phase_transitions_in_window: number;
  total_story_logs_in_window: number;
  story_logs_with_model_count: number;
  story_logs_with_agent_count: number;
  has_sufficient_phase_data: boolean;
  has_model_metadata: boolean;
}

export interface PipelineThroughputMetrics {
  archived_changes_total: number;
  archived_changes_prev_window: number | null;
  trend_pct: number | null;
  trend_direction: 'UP' | 'DOWN' | 'FLAT' | null;
  by_period: PipelineThroughputPeriodItem[];
  by_repository: PipelineRepositoryMetricsItem[];
  bottleneck: PipelineBottleneckSummary | null;
}

export interface PipelineMetricsResponse {
  project_id: string;
  project_key: string;
  window_key: PipelineTelemetryWindowKey;
  window_days: number | null;
  window_start: string | null;
  generated_at: string;
  phase_durations: PhaseDurationMetric[];
  retries: PipelineRetryMetrics;
  throughput: PipelineThroughputMetrics;
  agent_distribution: AgentDistributionItem[];
  model_distribution: ModelDistributionItem[];
  active_agents_snapshot: ActiveAgentCountItem[];
  data_quality: PipelineTelemetryDataQuality;
}
```

### 3. Servicio, Hook React Query y SSE
- `projectsService.getProjectPipelineMetrics(projectRef: string, windowDays: PipelineTelemetryWindow = '30')`:
  `request<PipelineMetricsResponse>(\`projects/\${encodeURIComponent(projectRef)}/pipeline-metrics?window_days=\${encodeURIComponent(windowDays)}\`)`.
- `usePipelineMetricsQuery(projectKey: string, windowDays: PipelineTelemetryWindow)`:
  - `queryKey: ['pipeline_metrics', projectKey, windowDays]`
  - `refetchInterval: useRealtimeRefetchInterval(30_000)` (desactiva polling cuando SSE está `CONNECTED`; polling suave `30 s` en degradación).
  - `staleTime: 10_000`
  - `retry`: retorna `false` para `ApiError` con `status` en `{401, 403, 404, 422}` (no satura un servidor pre-`0.16.0`), y máximo `1` reintento en errores transitorios.
- `RealtimeEventsContext.tsx`:
  - `invalidateForDomainEvent`: añadir `scopedKey('pipeline_metrics', projectKey)` en `openspec.sync.completed`, `story.updated` y `change.updated`.
  - `invalidateForStreamReset`: añadir `['pipeline_metrics']`.

### 4. Formateadores Puros y Manejo de `null` (`pipelineTelemetryFormatters.ts`)
- `TELEMETRY_WINDOW_OPTIONS`: `7`→`7d`, `30`→`30d`, `90`→`90d`, `all`→`Todo`.
- `formatDurationHours(hours, seconds)`: si `hours === null || !Number.isFinite(hours)` retorna `'—'`; si `< 1` hora y `seconds !== null` muestra `${Math.round(seconds / 60)}m` o `< 1m`; si `>= 1` hora muestra `${hours.toFixed(1)} h` (respetando honestidad numérica `[D1]`).
- `formatRatePct(ratePct)`: `null` → `'—'`; numérico → `${ratePct.toFixed(1)}%`.
- `formatSharePct(sharePct)`: `${sharePct.toFixed(1)}%`.
- `formatTelemetryTrend(trendPct, direction)`: si `trendPct === null || direction === null` retorna `null` (la UI muestra `'—'` / omite badge direccional).
- `formatModelDisplayLabel(model, isAttributed)`: si `!isAttributed || !model?.trim()` retorna `'Sin modelo atribuido'`.
- `formatAgentDisplayLabel(agentName)`: si `!agentName?.trim()` retorna `'Sin agente'`.
- `formatAuthorTypeLabel(authorType)`: `ANTIGRAVITY` → `'Agente'`, `USER` → `'Usuario'`, `SYSTEM` → `'Sistema'` (fallback seguro al string literal).
- `getBottleneckBadgeMeta(severity)`: `CRITICAL` → `red-*`, `WARNING` → `amber-*`, `INFO` → `sky-*`/`indigo-*`.
- `mapPipelineTelemetryError(err, projectKey)`:
  - `404` con `code === 'PROJECT_NOT_FOUND'` → `"No se encontró el proyecto para calcular telemetría."`
  - `404` (ruta no desplegada, p. ej. backend `< 0.16.0`) → `"Telemetría del pipeline no disponible aún en este servidor (requiere npf-svc-core-manager >= 0.16.0)."`
  - `403` → `"No tienes permisos suficientes para consultar la telemetría del pipeline."`
  - `401` → `"Tu sesión ha expirado. Vuelve a iniciar sesión para continuar."`
  - `422` → `"La ventana de telemetría seleccionada no es válida."`
  - `5xx` / red → mensaje genérico sanitizado sin stack traces ni secretos (`[S1]`).

### 5. Flujo y Diseño UI (`PipelineTelemetrySection.tsx`)
```mermaid
flowchart TD
    Cockpit["ProjectOperationsDashboardContent\n(tras cockpit-columns)"] --> Section["pipeline-telemetry-section"]
    Section --> Header["Título + generated_at + data_quality badge\n+ pipeline-telemetry-window-selector (7d|30d|90d|Todo)"]
    Section -->|isLoading| Load["pipeline-telemetry-loading-state"]
    Section -->|isError| Err["pipeline-telemetry-error-state (inline + Reintentar)"]
    Section -->|data| Bottleneck["pipeline-telemetry-bottleneck\n(solo si throughput.bottleneck != null)"]
    Section -->|data| KPIs["pipeline-telemetry-kpis\nPLANNING | APPLYING | VERIFYING | Review/QA Retries | Archived"]
    Section -->|data| Grid["Grid 12 cols responsive\n(lg:col-span-7 / lg:col-span-5)"]
    Grid --> Chart["pipeline-telemetry-throughput (SVG nativo + tooltip)"]
    Grid --> Agents["pipeline-telemetry-agents\n(agent_distribution + model_distribution + active_agents_snapshot + data_quality)"]
    Section -->|data| Repos["pipeline-telemetry-repositories\n(tabla/cards por repositorio con links URL-encoded)"]
```

- **Gráfico SVG nativo (`pipeline-telemetry-throughput`)**: reutiliza exactamente el patrón de `cockpit-throughput-panel` (`viewBox`, `<rect>` escalados con altura mínima visible para `> 0`, eje base, hover state con tooltip `label: N archivados`, etiquetas inicio/centro/fin con `overflow-hidden` en móvil).
- **Responsive**: KPIs en `grid-cols-2 md:grid-cols-3 xl:grid-cols-5`; gráfico y agentes en `grid-cols-1 lg:grid-cols-12`; tabla de repositorios dentro de `overflow-x-auto` para no desbordar `412px`.
- **Cierre `data_quality`**: muestra badges/notas discretas en español cuando `has_sufficient_phase_data === false` (*"Aún no hay transiciones de fase completadas en esta ventana."*) o `has_model_metadata === false` (*"Sin metadatos de modelo registrados en esta ventana (`story_logs.metadata.model`)."*), además de conteos `total_phase_transitions_in_window` y `story_logs_with_model_count / total_story_logs_in_window`.

### 6. Alineación Google Stitch (`[A4]`) y Divergencias Declaradas `[A4](d)`
- **Proyecto Stitch canónico**: `17060361252442863318` (`np-factory`, `DESIGN_V2 / REMIX`).
- **Pantallas inspeccionadas (solo lectura)**:
  - `node_6799900640028979077` — *Cockpit / Dashboard Operativo - OD* (`1280x1414`, `DESKTOP`). *Observación verificada*: `docs/05-frontend-web.md` §5.1 fila 6 referencia `node_4626840747927329040` (no presente actualmente en `list_screens`), mientras fila 21 registra `node_6799900640028979077`. Se reconcilia la nota en la tarea de `docs/05-frontend-web.md` sin editar Stitch remoto.
  - `node_2259157216580984441` — *Cockpit Operativo (Motorola Moto G67) - OD* (`412x3070`, `MOBILE`).
  - `node_3142751962608551881` — *Dashboard de Proyectos - OpenData* (`1280x1171`, `DESKTOP`).
- **Divergencias declaradas `[A4](d)` (sin edición remota HTML en `DESIGN_V2`)**:
  1. Zona 5 nueva (`pipeline-telemetry-section`) añadida al Cockpit existente reusando los tokens Tailwind (`slate-*`, `indigo-*`, `emerald-*`, `amber-*`, `red-*`, `purple-*`, `sky-*`), fuentes `Inter`/`JetBrains Mono` e iconos `lucide-react` en lugar de Material Symbols / MD3 del HTML Stitch.
  2. Contenedores nuevos en estricto `kebab-case`: `pipeline-telemetry-section`, `pipeline-telemetry-window-selector`, `pipeline-telemetry-loading-state`, `pipeline-telemetry-error-state`, `pipeline-telemetry-kpis`, `pipeline-telemetry-bottleneck`, `pipeline-telemetry-throughput`, `pipeline-telemetry-repositories`, `pipeline-telemetry-agents`.
  3. Sin librerías externas de gráficos (`[A3]`) ni datos mockeados (`[D1]`); todos los valores y `—` derivan de `PipelineMetricsResponse`.

### 7. SemVer `0.19.0 → 0.20.0` (`[Q5]`, `[Q4]`)
Actualizar en sincronía:
1. `npf-web-core-manager/package.json` (`"version": "0.20.0"`)
2. `npf-web-core-manager/package-lock.json` (raíz `"version": "0.20.0"` y `"packages".""."version": "0.20.0"`)
3. `npf-web-core-manager/src/version.ts` (`export const APP_VERSION = '0.20.0';`)
4. `npf-doc-technical-design/docs/01-arquitectura.md:33` (`npf-web-core-manager` `0.20.0`)

## Risks / Trade-offs

- **Despliegue escalonado (`svc < 0.16.0` vs `web 0.20.0`)**: mitigado mediante manejo explícito de `404` sin reintentos automáticos (`retry: false`) e indicador inline que no bloquea el resto del Cockpit.
- **Pruebas existentes de Cockpit (`ProjectOperationsDashboard.test.tsx`)**: su `globalThis.fetch` mock no contempla aún `/pipeline-metrics`; durante la implementación se verificará que los tests existentes sigan en verde (y se añadirá stub explícito de `/pipeline-metrics` en el mock únicamente si algún test falla por cuerpo/status no esperado o emite warnings).
- **Ventanas `90d`/`all` con muchos buckets**: el SVG usa `viewBox` adaptable y muestra solo 3 etiquetas de eje (inicio, mitad, fin) para evitar solapamientos en móvil `412px`.
