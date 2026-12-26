## 1. Configuración, Dependencia Ligera e Higiene Git

- [x] 1.1 Instalar `@playwright/test` como única nueva `devDependency` en `npf-web-core-manager` y agregar el script `"test:visual-audit": "node e2e/visual-audit/run.mjs"` en `package.json` (`[A3]`, `[Q3]`), verificando que `dependencies` no cambie.
- [x] 1.2 Actualizar `.gitignore` añadiendo `.visual-audit/` para impedir que capturas PNG o `report.json` sean rastreados por Git (`NPF-55.1`).
- [x] 1.3 Actualizar `vite.config.ts` agregando `exclude: ['node_modules/**', 'dist/**', 'e2e/**']` bajo `test` para aislar Vitest de las specs Playwright (`[Q3]`).
- [x] 1.4 Crear `playwright.visual-audit.config.ts` con un único proyecto headless Chromium (`1280x800`, `reducedMotion: 'reduce'`, `testDir: './e2e/visual-audit'`, `testMatch: '**/*.spec.ts'`, `workers: 1`, `retries: 0`).

## 2. Manifiesto Declarativo, Fixtures y Mocks Deterministas

- [x] 2.1 Crear `e2e/visual-audit/manifest.ts` (puro TypeScript sin imports de Node/Playwright) declarando `STITCH_PROJECT_ID = '17060361252442863318'` y las 10 vistas principales (`01-dashboard` a `10-settings`) con `route`, `stitchScreenId`, `screenshotFile` y `requiredContainers` fieles a `docs/05-frontend-web.md` §5.1/§5.2 y al DOM vivo.
- [x] 2.2 Crear `e2e/visual-audit/report.ts` (puro TypeScript) con los tipos `VisualAuditRouteResult`, `VisualAuditReport` y la función `buildVisualAuditReport` que calcula los totales (`routes`, `passed`, `failed`, `missingContainers`, `hiddenContainers`, `consoleErrors`, `pageErrors`, `unmockedRequests`).
- [x] 2.3 Crear `e2e/visual-audit/fixtures.ts` con payloads sintéticos deterministas (cero credenciales reales `[S1]`) para usuario admin, proyectos, dashboard con `active_changes.length >= 2`, `pipeline-metrics`, épicas, historias en las 7 etapas, detalle `NPF-55` + logs, change `NPF-55.2` con artefactos aprobados (`approval_source`), preguntas `OPEN` bloqueantes, repositorios + detalle `npf-web-core-manager`, constitución, settings (solo flags `has_*`) y notificaciones.
- [x] 2.4 Crear `e2e/visual-audit/mockApi.ts` con `installVisualAuditMocks(page)` que inyecta `window.__NPF_CONFIG__`, sesión `npf.auth.session` y stub de `EventSource` (`CONNECTED`), intercepta `**/api/v1/**` vía `page.route`, bloquea recursos externos no locales y registra peticiones `/api/v1/**` no mockeadas devolviendo `501 UNMOCKED_API_ROUTE`.

## 3. Runner CLI y Spec de Auditoría Visual

- [x] 3.1 Crear `e2e/visual-audit/run.mjs` que verifique/compile `dist/index.html`, sirva `dist/` sobre `127.0.0.1` en puerto `VISUAL_AUDIT_PORT` o efímero (`0`) con fallback SPA, detecte Chromium bundled vs. canal Chrome/Edge de sistema (saliendo con código `2` y `[PLAYWRIGHT_BROWSER_MISSING]` si no hay navegador disponible, o respetando `VISUAL_AUDIT_DISABLE_SYSTEM_BROWSER=1`), ejecute Playwright en el directorio de trabajo actual (compatible con `worktree_mode`) y cierre el servidor en `finally`.
- [x] 3.2 Crear `e2e/visual-audit/visual-audit.spec.ts` que recorra las 10 entradas de `manifest.ts`, espere renderizado estable sin hanging de red, valide presencia y `toBeVisible()` de cada `requiredContainer`, capture `<id>.png` (`fullPage: true`, `animations: 'disabled'`) en `.visual-audit/`, recolecte `console.error`, `pageerror` y `unmockedRequests`, escriba `.visual-audit/report.json` y falle explícitamente con `[VISUAL_AUDIT_FAILED]` (exit `1`) ante cualquier incumplimiento.

## 4. Tests Unitarios, SemVer y Documentación Viva

- [x] 4.1 Crear `src/test/visualAuditHarness.test.ts` validando unicidad de IDs/rutas/filenames, validez de `stitchScreenId`, ausencia de duplicados en `requiredContainers` y agregación exacta de `buildVisualAuditReport` (incluyendo casos de fallo por contenedor faltante, oculto, `consoleErrors` y `unmockedRequests`).
- [x] 4.2 Aplicar bump SemVer `MINOR` **`0.20.0 → 0.21.0`** (`[Q5]`, `[Q4]`) preservando los cambios vigentes de `NPF-53.2` en `package.json`, `package-lock.json` (raíz y `packages[""]`) y `src/version.ts` (`APP_VERSION = '0.21.0'`), dejando nota `[skip ci]` para la integración del commit.
- [x] 4.3 Actualizar documentación viva en `npf-doc-technical-design`: `docs/05-frontend-web.md` (§2 Stack, §4 estructura `e2e/visual-audit/` + `playwright.visual-audit.config.ts`, §5 protocolo `npm run test:visual-audit`, `.visual-audit/` y manifiesto de 10 rutas) y `docs/01-arquitectura.md:33` (`npf-web-core-manager` `0.21.0`), preservando intacto `docs/08-comparativa.md`.

## 5. Verificación Integral e Higiene

- [x] 5.1 Ejecutar `npm run build` (`tsc && vite build`) y la suite Vitest secuencial (`npx vitest run --testTimeout=15000 --poolOptions.forks.minForks=1 --poolOptions.forks.maxForks=4`), confirmando aislamiento respecto de `e2e/visual-audit/*.spec.ts` y verde total.
- [x] 5.2 Ejecutar `npm run test:visual-audit`, inspeccionar `.visual-audit/report.json` (`10/10` rutas `passed`, `0` errores) y comprobar capturas representativas PNG; luego ejecutar la prueba de degradación `VISUAL_AUDIT_DISABLE_SYSTEM_BROWSER=1` con `PLAYWRIGHT_BROWSERS_PATH` vacío para confirmar exit code `2` y `[PLAYWRIGHT_BROWSER_MISSING]`.
- [x] 5.3 Confirmar que `git status --porcelain` ignora `.visual-audit/` y eliminar `.visual-audit/` al finalizar para dejar el repositorio limpio de artefactos temporales (`NPF-55.1`).
