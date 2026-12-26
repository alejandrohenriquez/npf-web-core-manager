# Design: Playwright Stitch Visual Audit Harness (`NPF-55.2`)

> **Historia padre**: `NPF-55` | **Change**: `NPF-55.2` | **Dependencia cerrada**: `NPF-55.1` (`ARCHIVED`)
> **Stitch canónico (`[A4]`)**: `17060361252442863318` (`np-factory`, `DESIGN_V2 / REMIX`) — inspección solo lectura (`get_project`, `list_screens`).
> **Baseline del repo**: `npf-web-core-manager` `0.20.0` en working tree (incluye cambios aún sin commitear de `NPF-53.2` — último tag Git `v0.19.0`); este Change no revierte ni altera código funcional de `src/modules/**` ni `src/components/**`.

## 1. Contexto y Entorno Verificado

- **Node / npm / OpenSpec**: `v22.14.0` / `11.2.0` / `2.4.2`.
- **Navegadores detectados en Windows (solo lectura)**:
  - Chrome de sistema: `C:\Program Files\Google\Chrome\Application\chrome.exe`
  - Edge de sistema: `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`
  - Caché Playwright (`%LOCALAPPDATA%\ms-playwright`): `chromium-1228`, `chromium_headless_shell-1228`, `ffmpeg-1011`, `winldd-1007`.
- **Restricciones de la SPA verificadas en código vivo**:
  - `src/services/authStorage.ts`: clave `npf.auth.session` en `sessionStorage` o `localStorage`; exige `access_token`, `refresh_token`, `token_type`, `expires_at`, `refresh_expires_at` (> `Date.now()`), `remember_me: boolean`, y `user.{id, username}`.
  - `src/services/apiClient.ts`: resuelve `BASE_URL` desde `window.__NPF_CONFIG__`, `VITE_NPF_CORE_MANAGER_API_URL`, o fallback `http://${hostname}:8010/api/v1`.
  - `src/modules/realtime/RealtimeEventsContext.tsx`: solicita ticket con `POST /api/v1/events/stream-ticket` y abre `EventSource` hacia `/api/v1/events/openspec-sync?ticket=...`. Un `403` detiene reintentos pero provoca `console.error` en Chromium; en cambio, stubear `window.EventSource` vía `page.addInitScript` emite `onopen` limpiamente (`CONNECTED`), mantiene `useRealtimeRefetchInterval` en `false` (sin polling durante captura) y evita sockets colgados.
  - `vite.config.ts`: actualmente carece de `test.exclude`; añadir `exclude: ['node_modules/**', 'dist/**', 'e2e/**']`.
  - `tsconfig.json`: `"include": ["src"]`, `"noEmit": true`, `"moduleResolution": "bundler"`, `"allowImportingTsExtensions": true` — permite importar helpers puros `.ts` de `e2e/visual-audit/` desde `src/test/visualAuditHarness.test.ts` y mantener estricta validación de tipos sin `rootDir` conflictivo ni dependencias extra (`tsx`/`ts-node`).

## 2. Arquitectura del Arnés (`[A3]`, `[S1]`)

```text
npf-web-core-manager/
├── .gitignore                              # añade .visual-audit/
├── playwright.visual-audit.config.ts       # 1 proyecto chromium headless, viewport 1280x800, reducedMotion: 'reduce'
├── vite.config.ts                          # test.exclude: ['node_modules/**', 'dist/**', 'e2e/**']
├── e2e/visual-audit/
│   ├── manifest.ts                         # Helper puro TS: 10 rutas, stitchScreenId, screenshotFile, requiredContainers
│   ├── report.ts                           # Helper puro TS: tipos y builder/summary de VisualAuditReport (.visual-audit/report.json)
│   ├── fixtures.ts                         # Fixtures deterministas 100% locales (cero secretos [S1])
│   ├── mockApi.ts                          # page.route('**/api/v1/**') + stub EventSource + registro de rutas no mockeadas
│   ├── visual-audit.spec.ts                # Iteración por manifiesto, validación visible data-container, PNG, consola/pageerror
│   └── run.mjs                             # Pre-flight dist/ + resolución navegador (bundled -> sistema -> exit 2) + servidor 127.0.0.1
└── src/test/
    └── visualAuditHarness.test.ts          # Tests Vitest de manifest.ts y report.ts
```

### 2.1. Estrategia de Servidor Local y Worktree Compatibility

- `run.mjs` verifica `dist/index.html`; si no existe, ejecuta `npm run build` (permite invocar `npm run test:visual-audit` en frío sin pasos ocultos; si `dist/` ya existe, lo sirve directamente para ejecuciones rápidas).
- Sirve `dist/` con el módulo estándar `node:http` sobre `127.0.0.1` en puerto `process.env.VISUAL_AUDIT_PORT` (o puerto efímero `0` por defecto), con fallback SPA (`index.html` para rutas sin extensión) y cierre garantizado en `finally`. Así dos worktrees paralelos nunca colisionan en `4173`.
- Pasa `VISUAL_AUDIT_BASE_URL` y `VISUAL_AUDIT_OUTPUT_DIR` (`<repo>/.visual-audit`) al proceso hijo `playwright test -c playwright.visual-audit.config.ts`. En `worktree_mode: true`, tanto `dist/` como `.visual-audit/` viven estrictamente dentro de `<worktree_path>`.

### 2.2. Resolución de Navegador y Códigos de Salida Diferenciados

| Escenario | Acción en `run.mjs` | Salida | Exit Code |
| :--- | :--- | :--- | :---: |
| Chromium bundled de Playwright existe | Ejecuta `playwright test` sin `channel` override | Reporte estándar | `0` / `1` |
| Bundled ausente + Chrome o Edge local presente (y `VISUAL_AUDIT_DISABLE_SYSTEM_BROWSER !== '1'`) | Selecciona `PLAYWRIGHT_CHANNEL=chrome` o `msedge` automáticamente | Aviso informativo + ejecución completa | `0` / `1` |
| Bundled ausente y sin canal utilizable (o `PLAYWRIGHT_BROWSERS_PATH` vacío + `VISUAL_AUDIT_DISABLE_SYSTEM_BROWSER=1`) | No lanza Playwright ni enmascara errores DOM | `[PLAYWRIGHT_BROWSER_MISSING] ... npx playwright install chromium` | `2` |
| Contenedor faltante/oculto, `console.error`, `pageerror` o `/api/v1/**` no mockeado | Falla la spec y escribe `.visual-audit/report.json` con detalle | `[VISUAL_AUDIT_FAILED] ...` | `1` |

*Nota de implementación*: verificar existencia de `executablePath` con `fs.existsSync(chromium.executablePath())` usando `import { chromium } from '@playwright/test'` (sin añadir dependencias adicionales), y si falta, probar `['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe']` -> `chrome` y `['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe']` -> `msedge` (más rutas Linux/macOS estándar si aplica).

### 2.3. Aislamiento de Red, Sesión y SSE

- `page.addInitScript` realiza tres tareas antes de montar React:
  1. Fija `window.__NPF_CONFIG__ = { API_URL: 'http://127.0.0.1:8010/api/v1' }` (mismo host interceptado siempre por `page.route('**/api/v1/**')`).
  2. Escribe en `localStorage` la clave `npf.auth.session` con un usuario admin determinista ficticio (`id: '00000000-0000-4000-8000-000000000001'`, `username: 'visual-auditor'`, `is_system_admin: true`, `must_change_password: false`, tokens sintéticos no reales `'mock-visual-audit-access'` / `'mock-visual-audit-refresh'`, `refresh_expires_at` en el futuro `2099-01-01T00:00:00.000Z`).
  3. Reemplaza `window.EventSource` por una clase ligera que resuelve `readyState = 1` (`OPEN`) y dispara `onopen` en microtask, manteniendo `close()` no-op seguro. Además, `mockApi.ts` intercepta `POST /api/v1/events/stream-ticket` (`200 { ticket: 'mock-ticket', expires_in_seconds: 60 }`) y `GET /api/v1/events/openspec-sync` como red de seguridad.
- `mockApi.ts` responde `JSON` determinista para cada endpoint consumido por las 10 vistas (y el `Header`), usando `new URL(route.request().url())`:
  - `GET /api/v1/users/me`
  - `GET /api/v1/projects/summary`
  - `GET /api/v1/projects` (lista paginada con `NPF` y un segundo proyecto de muestra)
  - `GET /api/v1/projects/NPF`
  - `GET /api/v1/projects/NPF/dashboard` (incluye `active_changes.length >= 2`, bloqueos, cola `PENDING`, cierres recientes, `repository_coverage[]`)
  - `GET /api/v1/projects/NPF/pipeline-metrics` (incluye `phase_durations`, `retries`, `throughput.bottleneck`, `by_period`, `by_repository`, `agent_distribution`, `model_distribution`, `active_agents_snapshot`, `data_quality`)
  - `GET /api/v1/projects/NPF/epics`
  - `GET /api/v1/projects/NPF/stories` (historias cubriendo las 7 columnas `PENDING`..`DONE`)
  - `GET /api/v1/stories/NPF-55` y `GET /api/v1/stories/NPF-55/logs`
  - `GET /api/v1/changes/NPF-55.2` (con `proposal.md`, `design.md`, `specs/visual-audit-harness/spec.md`, `tasks.md` y `approval_source` para mostrar `artifact-approval-source-badge`)
  - `GET /api/v1/questions` y `GET /api/v1/questions/summary` (con al menos una pregunta `OPEN` bloqueante para verificar `question-card` y `question-answer-form`)
  - `GET /api/v1/projects/NPF/repositories`, `GET /api/v1/projects/NPF/repositories/summary`, `GET /api/v1/projects/NPF/repositories/npf-web-core-manager`
  - `GET /api/v1/projects/NPF/constitution` (metadatos, principios `principles[]`, prohibiciones `prohibitions[]`, `counts_by_category`, `sections[]`)
  - `GET /api/v1/projects/NPF/settings` (sin secretos reales, solo `has_*` booleanos `[S1]`)
  - `GET /api/v1/projects/NPF/notifications` (consumido por el badge de `Header.tsx` en toda ruta `/projects/:projectKey/*`)
  - `POST /api/v1/events/stream-ticket`
- Cualquier otra petición `**/api/v1/**` registra `unmockedRequests.push(\`${method} ${pathname}${search}\`)` y devuelve `501` JSON `ErrorResponse` (`code: 'UNMOCKED_API_ROUTE'`), causando fallo explícito del audit.
- Además se bloquean (abortan o satisfacen vacías) peticiones externas no locales (`!url.startsWith(baseUrl)` y `!url.includes('/api/v1/')`) para garantizar 100% determinismo offline (p. ej. fuentes externas de Google Fonts si existiesen en `index.html`).

## 3. Manifiesto Canónico de las 10 Vistas (`docs/05-frontend-web.md` §5.1 y §5.2)

Todos los `data-container` listados fueron verificados directamente en `npf-web-core-manager/src/` y son visibles en el estado inicial *happy-path* poblado (sin abrir diálogos ni forzar estados de error/loading):

| # | `id` | `route` | `stitchScreenId` | `requiredContainers` |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `01-dashboard` | `/` | `node_3142751962608551881` | `app-shell`, `app-header`, `app-main`, `dashboard-view`, `dashboard-header`, `dashboard-kpis`, `dashboard-kpi-questions`, `dashboard-kpi-projects`, `dashboard-kpi-openspec`, `dashboard-kpi-sync`, `dashboard-projects-section`, `dashboard-projects-grid`, `project-card` |
| 2 | `02-cockpit` | `/projects/NPF` | `node_6799900640028979077` *(ref histórica `node_4626840747927329040`)* | `app-project-switcher`, `app-project-nav`, `cockpit-view`, `cockpit-header`, `cockpit-sse-status`, `cockpit-kpis`, `cockpit-kpi-human-attention`, `cockpit-kpi-engine-health`, `cockpit-kpi-queue`, `cockpit-kpi-velocity`, `cockpit-metrics-row`, `cockpit-progress-panel`, `cockpit-repo-coverage`, `cockpit-throughput-panel`, `cockpit-focus-section`, `cockpit-active-focus-banner`, `cockpit-active-agents-list`, `cockpit-blockers-tray`, `cockpit-columns`, `cockpit-pending-queue-panel`, `cockpit-recent-closures-panel`, `pipeline-telemetry-section`, `pipeline-telemetry-window-selector`, `pipeline-telemetry-kpis`, `pipeline-telemetry-bottleneck`, `pipeline-telemetry-throughput`, `pipeline-telemetry-repositories`, `pipeline-telemetry-agents` |
| 3 | `03-kanban` | `/projects/NPF/kanban` | `node_e87a37a23ec740b99cab3d42ee969ed0` | `board-view`, `board-header`, `board-filter-toolbar`, `board-kanban`, `board-column-pending`, `board-column-planning`, `board-column-blocked`, `board-column-ready`, `board-column-applying`, `board-column-verifying`, `board-column-done`, `story-card` |
| 4 | `04-questions` | `/questions` | `node_e1430b2a3b5e4496bbfa52dc9445002c` | `questions-view`, `questions-header`, `questions-inbox`, `questions-filter-bar`, `questions-cards-list`, `question-card`, `question-answer-form` |
| 5 | `05-story-detail` | `/projects/NPF/stories/NPF-55` | `node_11982215584617131856` | `story-detail-view`, `story-detail-header`, `story-detail-kpis`, `story-detail-sheet`, `story-linked-changes`, `openspec-artifact-graph`, `story-task-list` |
| 6 | `06-change-inspect` | `/projects/NPF/changes/NPF-55.2` | `node_1952141778839719652` *(variante `node_11192088549311678533`)* | `change-inspect-sheet`, `change-inspect-header`, `openspec-artifact-graph`, `openspec-proposal-panel`, `openspec-design-panel`, `openspec-spec-panel`, `story-task-list`, `artifact-approval-source-badge` |
| 7 | `07-repositories-map` | `/projects/NPF/repositories` | `node_13893959505202819783` | `repositories-view`, `repositories-header`, `repositories-kpis`, `repositories-filter-toolbar`, `repositories-view-toggle`, `repo-matrix` |
| 8 | `08-repository-detail` | `/projects/NPF/repositories/npf-web-core-manager` | `node_10604907603849960075` | `repository-detail`, `repository-detail-header`, `repository-detail-kpis`, `repository-detail-changes`, `repository-detail-stitch-card`, `repository-detail-github-card`, `repository-detail-artifacts-card` |
| 9 | `09-constitution` | `/projects/NPF/constitution` | `node_14441852055242600100` | `constitution-view`, `constitution-header`, `constitution-metadata-strip`, `constitution-sidebar`, `constitution-status-card`, `constitution-sections-nav`, `constitution-filter-toolbar`, `constitution-rules-list`, `constitution-principle-card`, `constitution-prohibitions-section`, `constitution-prohibition-card` |
| 10 | `10-settings` | `/projects/NPF/settings` | `node_3813525605763018188` | `settings-view`, `settings-header`, `settings-nav`, `settings-general-card`, `settings-stitch-repositories-card`, `settings-github-card`, `settings-openspec-card`, `settings-webhooks-card`, `settings-telegram-card`, `settings-danger-card` |

*Extensibilidad futura*: rutas secundarias (`/projects/NPF/changes`, `/projects/NPF/notifications`, `/projects/new`, `/profile`, `/admin/users`, `/login`) pueden incorporarse añadiendo una entrada en `manifest.ts` y su fixture correspondiente sin cambiar el runner.

## 4. Capturas y Esquema de `.visual-audit/report.json`

- Viewport desktop fijo `1280x800`, `deviceScaleFactor: 1`, `reducedMotion: 'reduce'`, `animations: 'disabled'` en `page.screenshot({ path, fullPage: true, animations: 'disabled' })`.
- Estructura de `VisualAuditReport` generada por `report.ts`:
  - `generatedAt`: timestamp ISO UTC
  - `stitchProjectId`: `"17060361252442863318"`
  - `browserChannel`: `"bundled-chromium" | "chrome" | "msedge"`
  - `totals`: `{ routes, passed, failed, missingContainers, hiddenContainers, consoleErrors, pageErrors, unmockedRequests }`
  - `routes[]`: `{ id, name, route, stitchScreenId, screenshotFile, status, checkedContainers, missingContainers, hiddenContainers, consoleErrors, pageErrors, unmockedRequests }`
- **Higiene**: `.visual-audit/` figura en `.gitignore`; tanto `npf-change-implementer` como `npf-change-archiver` eliminan `.visual-audit/` antes de cerrar para dejar `git status --porcelain` libre de artefactos temporales.

## 5. Estrategia de Verificación

- Unit tests Vitest (`src/test/visualAuditHarness.test.ts`): unicidad de `id`/`screenshotFile`/`route`, presencia de `stitchScreenId` no vacío, no duplicados en `requiredContainers`, y construcción/agregación de `buildVisualAuditReport`.
- Ejecución real `npm run test:visual-audit` verificando `10/10` rutas `passed`, `10` PNGs en `.visual-audit/`, `report.json` íntegro y cero errores consola/`pageerror`/unmocked, seguida de verificación de `git status` (`.visual-audit/` ignorado) y limpieza de `.visual-audit/`.
- Prueba negativa rápida de pre-flight (`VISUAL_AUDIT_DISABLE_SYSTEM_BROWSER=1 PLAYWRIGHT_BROWSERS_PATH=<dir-vacio> npm run test:visual-audit`) confirmando `[PLAYWRIGHT_BROWSER_MISSING]` con exit code `2`.
- Suite Vitest secuencial (`npx vitest run --testTimeout=15000 --poolOptions.forks.minForks=1 --poolOptions.forks.maxForks=4`) y `npm run build` (`tsc && vite build`).
