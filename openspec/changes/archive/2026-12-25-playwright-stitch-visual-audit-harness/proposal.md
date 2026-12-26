# Proposal: Playwright Stitch Visual Audit Harness (`NPF-55.2`)

> **Historia padre**: `NPF-55` — *Auditoría visual E2E automatizada (Playwright vs. Stitch [A4]) en QA y Web Console* (Épica `NPF-E10`)
> **Dependencia upstream**: `NPF-55.1` (`stitch-visual-e2e-qa-skill`, `npf-mcp-core-manager` `0.14.0`, estado `ARCHIVED`)
> **Repositorio**: `npf-web-core-manager` (`0.20.0` → **`0.21.0`**, `MINOR` `[Q5]`)
> **Principios constitucionales**: `[D1]`, `[D3]`, `[A1]`, `[A3]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q2]`, `[Q3]`, `[Q4]`, `[Q5]`

## Why

`NPF-55.1` (`ARCHIVED`, `bundled-skills-visual-e2e-qa`) formalizó en las skills del pipeline (`npf-change-archiver`, `npf-pipeline-orchestrator`, `npf-change-implementer` y `npf-project-bootstrap`) el protocolo de auditoría visual E2E mediante el script `test:visual-audit`, capturas PNG en `.visual-audit/` (gitignored) y verificación de visibilidad de `data-container`. Sin embargo, `npf-web-core-manager` (`0.20.0`) aún carece de este arnés: QA solo cuenta con verificación estática y tests jsdom, incapaces de detectar regresiones de layout, contenedores ocultos o errores runtime en un navegador real. Incorporar un arnés Playwright ligero con mocks deterministas cierra esa brecha sin tocar el backend ni añadir dependencias pesadas (`[A3]`, `[A4]`, `[S1]`).

## What Changes

- **Script y dependencia ligera (`package.json`, `package-lock.json`, `playwright.visual-audit.config.ts`)**: añadir `@playwright/test` como única nueva `devDependency` (`[A3]`), un perfil headless Chromium único y el script `"test:visual-audit": "node e2e/visual-audit/run.mjs"`.
- **Manifiesto declarativo de rutas, helpers puros y reporte (`e2e/visual-audit/manifest.ts`, `e2e/visual-audit/report.ts`)**: cubrir las 10 vistas principales documentadas en `npf-doc-technical-design/docs/05-frontend-web.md` §5.1 y §5.2 (`Dashboard`, `Cockpit` incl. `pipeline-telemetry-section`, `Kanban`, `Questions`, `Story Detail`, `Change Inspect`, `Repositories Map`, `Repository Detail`, `Constitution`, `Settings`), mapeando `route`, `stitchScreenId`, archivo PNG y lista de `data-container` requeridos.
- **Mocks deterministas y aislamiento de red/SSE (`e2e/visual-audit/mockApi.ts`, `e2e/visual-audit/fixtures.ts`)**: inyectar sesión local válida (`npf.auth.session`), interceptar `**/api/v1/**` vía `page.route` sin llamadas a backend real ni credenciales (`[S1]`), simular `EventSource` de forma determinista (`CONNECTED`, sin conexiones colgadas ni errores `403` en consola) y fallar ante endpoints `/api/v1/**` no mockeados.
- **Runner CLI, especificación Playwright e higiene Git (`e2e/visual-audit/run.mjs`, `e2e/visual-audit/visual-audit.spec.ts`, `.gitignore`)**: servir `dist/` localmente en `127.0.0.1` (puerto configurable/efímero para compatibilidad con worktrees), validar presencia y visibilidad de cada `data-container`, fallar ante errores de consola/`pageerror`/rutas no mockeadas, capturar PNGs deterministas de escritorio y escribir `.visual-audit/report.json`. Distinguir ausencia de binario de navegador (`[PLAYWRIGHT_BROWSER_MISSING]`, exit `2`) de fallos reales de DOM/runtime (`[VISUAL_AUDIT_FAILED]`, exit `1`). Agregar `.visual-audit/` a `.gitignore`.
- **Aislamiento de Vitest y TypeScript (`vite.config.ts`, `src/test/visualAuditHarness.test.ts`)**: excluir `e2e/**` de Vitest para que `npm test` y `tsc && vite build` permanezcan limpios, y añadir tests unitarios Vitest para los helpers puros de manifiesto, rutas y reporte.
- **Referencia Google Stitch (`[A4]`)**: proyecto canónico `17060361252442863318` (`np-factory`, `DESIGN_V2 / REMIX`). Inspección estrictamente en solo lectura (`get_project`, `list_screens`), sin editar pantallas remotas ni alterar el diseño visual de vistas existentes; el arnés verifica las 10 vistas contra sus IDs canónicos: `node_3142751962608551881`, `node_6799900640028979077` (reconciliado con `node_4626840747927329040`), `node_e87a37a23ec740b99cab3d42ee969ed0`, `node_e1430b2a3b5e4496bbfa52dc9445002c`, `node_11982215584617131856`, `node_1952141778839719652`, `node_13893959505202819783`, `node_10604907603849960075`, `node_14441852055242600100`, `node_3813525605763018188`.
- **Versionado SemVer (`[Q5]`, `[Q4]`)**: bump `MINOR` **`0.20.0 → 0.21.0`** alineado en `package.json`, `package-lock.json` (raíz y `packages[""]`) y `src/version.ts` (`APP_VERSION`), más documentación viva en `npf-doc-technical-design`. Nota: el árbol de trabajo actual contiene cambios previos de `NPF-53.2` (`0.20.0`) que deben preservarse sin revertir durante la implementación.

## Capabilities

### New Capabilities
- `visual-audit-harness`: Arnés ligero Playwright (`npm run test:visual-audit`) para auditoría visual E2E determinista de `npf-web-core-manager` con mocks de API/SSE, validación de presencia y visibilidad de `data-container`, capturas PNG y `report.json` en `.visual-audit/` (gitignored), detección diferenciada de navegador ausente y alineación SemVer `0.21.0`.

### Modified Capabilities
- *(Ninguna — no se modifica el comportamiento visual ni los contratos de `src/` de las vistas existentes.)*

## Impact

- **Archivos nuevos**: `playwright.visual-audit.config.ts`, `e2e/visual-audit/manifest.ts`, `e2e/visual-audit/report.ts`, `e2e/visual-audit/fixtures.ts`, `e2e/visual-audit/mockApi.ts`, `e2e/visual-audit/visual-audit.spec.ts`, `e2e/visual-audit/run.mjs`, `src/test/visualAuditHarness.test.ts`.
- **Archivos modificados**: `package.json`, `package-lock.json`, `src/version.ts`, `.gitignore`, `vite.config.ts`.
- **Documentación viva (`npf-doc-technical-design`)**: `docs/05-frontend-web.md` (§2, §4, §5) y `docs/01-arquitectura.md:33` (`0.21.0`), preservando `docs/08-comparativa.md`.
- **Fuera de alcance**: modificaciones a componentes UI en `src/modules/**` o `src/components/**`, ediciones remotas en Stitch `DESIGN_V2`, cambios en `npf-svc-core-manager`/`npf-mcp-core-manager`/`npf-watcher`, pruebas contra backend en vivo o herramientas visuales de pago (Chromatic, Percy, Axe).
