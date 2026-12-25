# Tasks: `NPF-50.1` — `markdown-typography-tables-and-mermaid-renderer`

## 1. Dependencias y utilidades Mermaid (`[A3]`, `[S1]`)

- [x] 1.1 Instalar `mermaid` (`^11.x`) y `dompurify` (`^3.x`) en `dependencies`, y `@types/dompurify` en `devDependencies` de `npf-web-core-manager/package.json` y `package-lock.json`
- [x] 1.2 Crear `src/modules/openspec/mermaidDetection.ts` con `detectMermaidBlock(langClass, meta, rawSource)` cubriendo bloques etiquetados (`mermaid`, `mmd`, insensible a mayúsculas, info-string con atributos/`,{:` sin falsos positivos como `language-mermaid-notes`) y bloques sin etiqueta que inicien por directivas Mermaid válidas (`flowchart`, `graph <TB|TD|BT|RL|LR>`, `sequenceDiagram`, `classDiagram`, `stateDiagram`, `erDiagram`, `gantt`, `pie`, `gitGraph`, `mindmap`, `timeline`, `xychart-beta`, `%%{init:`), respetando comentarios `%%` iniciales
- [x] 1.3 Crear `src/modules/openspec/mermaidRenderer.ts` con carga diferida (`import('mermaid')` y `import('dompurify')`), inicialización singleton (`startOnLoad: false`, `securityLevel: 'strict'`, `suppressErrorRendering: true`, `flowchart: { htmlLabels: false }`, paleta `theme: 'base'` de Stitch `node_1952141778839719652`), cola serializada de renderizado, limpieza de nodos temporales `#<id>`/`#d<id>`, sanitización `DOMPurify` (`FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed']`) y errores sanitizados sin stack traces (`[S1]`)

## 2. Tipografía, tablas GFM, enlaces seguros y `MermaidDiagramBlock` (`[A4]`, `[S1]`)

- [x] 2.1 Añadir reglas CSS acotadas `.npf-markdown` y `.npf-markdown--compact` en `src/index.css` (`@layer components`) cubriendo interlineado cómodo, separación vertical entre bloques, jerarquía `h1`–`h4`, listas `ul`/`ol` anidadas con viñetas/numeración indentadas, `blockquote`, código inline, `hr` y tablas
- [x] 2.2 Crear `src/modules/openspec/MermaidDiagramBlock.tsx` con `data-container="mermaid-diagram-block"`, cabecera con directiva detectada, conmutador `Diagrama | Código` (`aria-pressed`), botón `Copiar` con feedback `Copiado` y manejo seguro si `navigator.clipboard` falla, estado de carga no bloqueante, cancelación para React 18 StrictMode, renderizado SVG sanitizado por defecto y aviso inline `role="alert"` junto a `data-container="mermaid-source-block"` ante error o modo `Código`
- [x] 2.3 Endurecer `resolveSafeExternalUrl` en `src/modules/notifications/notificationUtils.ts:33-45` (rechazar `parsed.username !== ''`, `parsed.password !== ''` y `/^https?:\/\/[^/?#]*@/i` sin imponer el límite de 500 chars de Stitch `[S1]`) y actualizar `src/modules/openspec/SafeMarkdownContent.tsx` para aplicar siempre `.npf-markdown` (y prop opcional `density?: 'default' | 'compact'`), overrides tipográficos de `h1`–`h4`, `p`, `ul`, `ol`, `li`, `blockquote`, `code`, `hr`, wrapper `data-container="markdown-table-wrapper"` con `overflow-x-auto` y bordes visibles en `table`/`th`/`td` + cabecera sombreada semibold + contraste de filas, enlaces seguros reutilizando `resolveSafeExternalUrl` (`http`/`https` con `target="_blank" rel="noopener noreferrer"`, anclas `#fragment`, neutralización de `javascript:`/`data:`/`vbscript:`/credenciales embebidas/rutas relativas `[S1]`), y delegación de bloques Mermaid detectados a `MermaidDiagramBlock`

## 3. Unificación de consumidores Markdown

- [x] 3.1 Migrar `src/modules/projects/ProjectConstitutionView.tsx` para usar `SafeMarkdownContent` y eliminar sus imports directos de `react-markdown` y `remark-gfm`
- [x] 3.2 Ajustar `src/modules/constitution/ConstitutionView.tsx` (líneas 1061 y 1096), `src/modules/questions/QuestionInteractiveCard.tsx` (línea 201) y `src/modules/stories/StoryTaskReadOnlyList.tsx` (línea 539) para usar `density="compact"` en lugar de clases inoperantes `prose-xs` / `prose-p:my-0` / `prose-p:my-1`, y limpiar clases `prose-*` redundantes en `src/modules/stories/StoryDetailView.tsx` (líneas 521 y 537)
- [x] 3.3 Confirmar mediante búsqueda en `src/` que no quedan imports directos de `react-markdown` ni `remark-gfm` fuera de `src/modules/openspec/SafeMarkdownContent.tsx`

## 4. Pruebas automatizadas Vitest (`[Q3]`)

- [x] 4.1 Crear `src/modules/openspec/__tests__/mermaidDetection.test.ts` validando variantes etiquetadas (`mermaid`, `mmd`, mayúsculas, info-string con atributos/`,{:`), las 13 directivas sin etiqueta, comentarios `%%` iniciales y rechazo de falsos positivos (`graph = new Map()`, `pie = 3.14`, `language-ts` con texto Mermaid, `language-mermaid-notes`)
- [x] 4.2 Crear `src/modules/openspec/__tests__/SafeMarkdownContent.test.tsx` (mockeando `mermaidRenderer`) cubriendo tipografía `h1`–`h4`/`p`/`ul`/`ol`/`blockquote`/código inline/`hr` y modo compacto, tablas GFM con `markdown-table-wrapper` y bordes/cabecera, enlaces seguros `http`/`https` con `rel="noopener noreferrer"` + neutralización de `javascript:`/`data:`/`https://user:pass@example.com`/`https://@example.com`/`../ruta` (`[S1]`), renderizado SVG de bloques Mermaid etiquetados y sin etiqueta en `mermaid-diagram-block`, toggle `Diagrama | Código`, botón `Copiar` (éxito y error), y fallback `role="alert"` + `mermaid-source-block` sin romper el resto del documento; además añadir aserciones en `src/modules/notifications/__tests__/NotificationsView.test.tsx` verificando que `resolveSafeExternalUrl` rechaza `https://user:pass@example.com` y `https://@example.com`
- [x] 4.3 Actualizar `src/modules/changes/__tests__/ChangeInspectView.test.tsx` (entorno línea 238) y `src/modules/questions/__tests__/QuestionInteractiveCard.test.tsx` (entorno línea 82) para mockear `mermaidRenderer` y verificar `mermaid-diagram-block`, toggle a `mermaid-source-block` y botón `Copiar`
- [x] 4.4 Añadir o actualizar prueba para `ProjectConstitutionView` verificando que renderiza mediante `SafeMarkdownContent` (incluyendo `markdown-table-wrapper` y `mermaid-diagram-block`)

## 5. Versionado SemVer (`[Q5]`, `[Q4]`)

- [x] 5.1 Ejecutar `./script/semver.ps1 -Action bump -Part minor` en `npf-web-core-manager` para alinear `0.17.0 -> 0.18.0` en `package.json`, `package-lock.json` (raíz y `packages[""]`) y `src/version.ts` (`APP_VERSION = '0.18.0'`), verificando las tres ubicaciones
- [x] 5.2 Dejar nota explícita para que el commit en `main` incluya `[skip ci]` (evitando doble bump `0.18.0 -> 0.19.0` en `.github/workflows/semver.yml`)

## 6. Documentación viva en `npf-doc-technical-design` (`[A4]`, `[Q2]`)

- [x] 6.1 Actualizar `npf-doc-technical-design/docs/05-frontend-web.md`: §2 (línea 18: stack `mermaid` lazy + `dompurify`), §3.2 (línea 97), §3.5 (línea 147), §3.8 (línea 170), §5.1 (filas 7 y 10 en líneas 320 y 323: retirar nota histórica de Mermaid solo como fuente sin instalar `mermaid` y declarar `[A4](d)` para `mermaid-diagram-block` / `markdown-table-wrapper` / `mermaid-source-block`, además de referenciar `NPF-50.1` en filas 9 `node_11982215584617131856` L322 y 15 `node_14441852055242600100` L328) y §5.2 (líneas 355 y 360: añadir `mermaid-diagram-block` y `markdown-table-wrapper`)
- [x] 6.2 Actualizar `npf-doc-technical-design/docs/01-arquitectura.md:33` reflejando `npf-web-core-manager` en versión `0.18.0`

## 7. Verificación integral y build (`[Q3]`)

- [x] 7.1 Ejecutar la suite completa Vitest en `npf-web-core-manager`: `.\node_modules\.bin\vitest.cmd run --testTimeout=15000 --poolOptions.forks.minForks=1 --poolOptions.forks.maxForks=4` y confirmar 0 fallos
- [x] 7.2 Ejecutar `npm run build` (`tsc && vite build`) y confirmar compilación limpia con chunk(s) asíncronos separados para `mermaid` dentro de `dist/assets/`
- [x] 7.3 Ejecutar `openspec validate "markdown-typography-tables-and-mermaid-renderer" --strict` y verificar estado sincronizado en NP Factory vía `npf-watcher`
