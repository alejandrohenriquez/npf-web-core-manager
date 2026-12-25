# Design: SafeMarkdownContent con tipografía espaciada, tablas GFM y renderizado Mermaid SVG (`NPF-50.1`)

- **Historia padre**: `NPF-50`
- **Change**: `NPF-50.1` (`markdown-typography-tables-and-mermaid-renderer`)
- **Repositorio**: `npf-web-core-manager` (`v0.17.0 -> v0.18.0`)
- **Principios aplicados**: `[A3]`, `[A4]`, `[D1]`, `[D3]`, `[Q1]`, `[Q3]`, `[Q4]`, `[Q5]`, `[S1]`

---

## 1. Contexto y Diagnóstico del Código Vivo

La inspección de `npf-web-core-manager` confirmó:

1. **Ausencia de `@tailwindcss/typography`**: `package.json` usa `tailwindcss: ^3.4.14` y `tailwind.config.js` tiene `plugins: []`. Todas las clases `prose`, `prose-slate`, `prose-sm`, `prose-xs`, `prose-p:my-0`, `prose-p:my-1` y `prose-table:text-xs` son ignoradas en compilación, dejando activos los resets de Preflight (sin tamaños de encabezado, sin viñetas/numeración en listas, sin márgenes entre bloques ni bordes en tablas).
2. **Inventario completo de consumidores Markdown** (resultado de búsqueda exhaustiva de `react-markdown`, `ReactMarkdown`, `remark-gfm` y `SafeMarkdownContent` en `src/`):

| Archivo | Uso actual | Clases actuales | Acción en `NPF-50.1` |
| :--- | :--- | :--- | :--- |
| `src/modules/openspec/SafeMarkdownContent.tsx` | Único wrapper actual (`ReactMarkdown` + `remarkGfm`), solo fuente `language-mermaid` | default `prose prose-slate prose-sm max-w-none` | Actualizar con `.npf-markdown`, overrides tipográficos/tablas/enlaces y `MermaidDiagramBlock` |
| `src/modules/projects/ProjectConstitutionView.tsx:158` | **`ReactMarkdown` directo** sin `SafeMarkdownContent` | `<article className="prose prose-slate prose-sm max-w-none">` | **Migrar a `SafeMarkdownContent`** y eliminar imports directos de `react-markdown`/`remark-gfm` |
| `src/modules/changes/ChangeInspectPanel.tsx:258` | `SafeMarkdownContent` | default | Sin cambio funcional; hereda mejoras |
| `src/modules/openspec/OpenSpecArtifactReadOnlyViewer.tsx:305` | `SafeMarkdownContent` | default | Sin cambio funcional; hereda mejoras |
| `src/modules/constitution/ConstitutionView.tsx:1015,1061,1096,1131` | `SafeMarkdownContent` | `default`, `prose-p:my-1 prose-table:text-xs`, `prose-p:my-0` | Pasar `density="compact"` en tarjetas de principio/prohibición (líneas 1061, 1096) y conservar default en fallback/gobernanza |
| `src/modules/questions/QuestionInteractiveCard.tsx:201` | `SafeMarkdownContent` | `prose prose-slate prose-xs max-w-none` | Pasar `density="compact"` |
| `src/modules/stories/StoryDetailView.tsx:521,537` | `SafeMarkdownContent` | `prose prose-slate prose-sm max-w-none` | Hereda mejoras (limpiar clases `prose-*` inoperantes) |
| `src/modules/stories/StoryTaskReadOnlyList.tsx:346,539` | `SafeMarkdownContent` | `default` (346) y `prose-xs` (539) | Pasar `density="compact"` en línea 539 |

3. **Helper de seguridad existente**: `resolveSafeExternalUrl` en `src/modules/notifications/notificationUtils.ts:33-45` valida protocolo `http:`/`https:` y `hostname` no vacío (descartando `javascript:`, `data:`, rutas relativas y cadenas inválidas), pero actualmente **no** rechaza credenciales embebidas ni userinfo vacío (`https://user:pass@host`, `https://@host`). Se reutilizará en `SafeMarkdownContent` endureciendo previamente dicha validación (`[A3]`, `[S1]`).
4. **Tests existentes dependientes del comportamiento anterior**:
   - `src/modules/changes/__tests__/ChangeInspectView.test.tsx:238` verifica `Diagrama Mermaid (fuente)`.
   - `src/modules/questions/__tests__/QuestionInteractiveCard.test.tsx:82` verifica `[data-container="mermaid-source-block"]` en el render inicial.
5. **Estado del repositorio y SemVer (`[Q5]`)**: `package.json`, `package-lock.json` (raíz y `packages[""]`) y `src/version.ts` reportan actualmente `0.17.0` en el árbol de trabajo (sobre `HEAD` `93827e9` / tag `v0.16.0`, con cambios previos no commiteados de `NPF-46.1` y `NPF-49.1`). No se tocará ningún archivo previo ajeno a `NPF-50.1` durante planificación ni implementación.

---

## 2. Decisiones Técnicas y Alternativas

### 2.1. Tipografía y Tablas: CSS acotado (`.npf-markdown`) + Overrides de componentes vs `@tailwindcss/typography`

- **Decisión**: **NO instalar `@tailwindcss/typography`**. En su lugar, definir reglas CSS acotadas `.npf-markdown` y `.npf-markdown--compact` en `src/index.css` (dentro de `@layer components`) **junto con** overrides explícitos de Tailwind en la prop `components` de `ReactMarkdown` dentro de `SafeMarkdownContent.tsx`.
- **Justificación (`[A3]`)**:
  - `@tailwindcss/typography` no incluye `prose-xs` (usado en preguntas y descripciones de tareas) y requiere sobreescribir de todos modos bordes de tabla, wrapper con scroll horizontal, enlaces seguros y `mermaid-diagram-block`.
  - Las reglas CSS acotadas + utilidades Tailwind en `components` evitan añadir un plugin extra, funcionan igual ante una futura migración Tailwind v3 → v4 y exponen estructura/clases verificables directamente en jsdom/Vitest (donde no se computa CSS externo).
  - La composición de clases `['npf-markdown', density === 'compact' ? 'npf-markdown--compact' : '', className]` garantiza que **ningún consumidor pierda tipografía ni bordes** aunque pase un `className` personalizado.
- **Especificación visual**:
  - `default`: `text-sm leading-relaxed text-slate-700`, `p` con `my-2.5` (sin margen exterior en `:first-child`/`:last-child`).
  - `compact`: `text-xs leading-relaxed`, `p` con `my-1.5` (y `my-0.5` en listas), manteniendo jerarquía de encabezados, bordes de tablas y Mermaid.
  - Encabezados: `h1` (`text-lg font-bold text-slate-900 mt-5 mb-2.5 pb-1.5 border-b border-slate-200`), `h2` (`text-base font-semibold text-slate-900 mt-5 mb-2 pb-1 border-b border-slate-100`), `h3` (`text-sm font-semibold text-slate-900 mt-4 mb-1.5`), `h4` (`text-sm font-medium text-slate-800 mt-3 mb-1`).
  - Listas: `ul` (`list-disc pl-5 my-2 space-y-1`), `ol` (`list-decimal pl-5 my-2 space-y-1`), `li` con soporte de listas anidadas (`mt-1`).
  - Citas: `blockquote` (`border-l-4 border-indigo-300 bg-slate-50/80 pl-3.5 pr-3 py-2 my-3 text-slate-600 rounded-r-md`).
  - Código inline: `code` (cuando no es bloque dentro de `<pre>`): `font-mono text-[0.875em] px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200/80`.
  - Regla horizontal: `hr` (`my-4 border-t border-slate-200`).
  - **Tablas GFM (`remark-gfm`)**:
    - Wrapper: `<div data-container="markdown-table-wrapper" className="my-3 overflow-x-auto rounded-lg border border-slate-200">`
    - `table`: `w-full border-collapse text-left text-xs`
    - `thead`: `bg-slate-100/90`
    - `th`: `border border-slate-200 px-3 py-2 font-semibold text-slate-800 align-top`
    - `td`: `border border-slate-200 px-3 py-2 text-slate-700 align-top`
    - `tr`: `even:bg-slate-50/60 hover:bg-indigo-50/30 transition-colors`

### 2.2. Enlaces Seguros y Endurecimiento de `resolveSafeExternalUrl` (`[S1]`)

Antes de reutilizar `resolveSafeExternalUrl` (`src/modules/notifications/notificationUtils.ts:33-45`), se endurece para rechazar credenciales embebidas y userinfo vacío **sin** imponer el límite de 500 caracteres propio de URLs Stitch:
- Verificar `!/^https?:\/\/[^/?#]*@/i.test(trimmed)` (bloquea userinfo vacío como `https://@example.com` que algunos parsers normalizan silenciosamente).
- Tras `const parsed = new URL(trimmed)`, exigir `(parsed.protocol === 'https:' || parsed.protocol === 'http:') && Boolean(parsed.hostname) && parsed.username === '' && parsed.password === ''`.

Override de `a` en `SafeMarkdownContent`:
1. Si `href` empieza por `#` y no contiene espacios ni caracteres de control: renderizar `<a href={href} className="text-indigo-600 underline underline-offset-2 hover:text-indigo-800">`.
2. Si `resolveSafeExternalUrl(href)` retorna una URL `http:`/`https:` válida (sin credenciales ni userinfo): renderizar `<a href={safeUrl} target="_blank" rel="noopener noreferrer" className="text-indigo-600 underline underline-offset-2 hover:text-indigo-800">`.
3. En cualquier otro caso (`javascript:`, `data:`, `vbscript:`, `mailto:`, `https://user:pass@example.com`, `https://@example.com`, rutas relativas de disco como `../npf-doc-technical-design/...` `[D3]`): renderizar `<span className="text-slate-600 underline decoration-dotted decoration-slate-300" title="Enlace no navegable en la consola web">{children}</span>` sin atributo `href`.

### 2.3. Detección Confiable de Bloques Mermaid (`src/modules/openspec/mermaidDetection.ts`)

Función pura `detectMermaidBlock(langClass: string, meta: string, rawSource: string): { isMermaid: boolean; directive: string | null }`:

1. **Bloques etiquetados (case-insensitive)**:
   - Tokenizar `langClass` por espacios y verificar `/^language-(?:mermaid|mmd)(?:$|[,{:])/i` (cubre ```` ```mermaid ````, ```` ```mmd ````, ```` ```MERMAID ````, ```` ```mermaid title="Flujo" ````, ```` ```mermaid{theme=base} ```` y ```` ```mermaid,foo ```` sin falsos positivos como `language-mermaid-notes`).
   - El argumento `meta` (cuando `hast` lo expone en `node.data?.meta`) no invalida el match siempre que la clase sea `language-mermaid`/`language-mmd`.
   - Si no hay clase `language-*` en absoluto y `rawSource` no está vacío, evaluar detección sin etiqueta. Si existe otra clase de lenguaje explícita (ej. `language-ts`, `language-sql`, `language-yaml`, `language-text`), **NO** tratar como Mermaid aunque contenga la palabra `graph` o `flowchart`.
2. **Bloques sin etiqueta (`!hasLanguageClass`)**:
   - Quitar BOM inicial (`\uFEFF`) y recorrer líneas descartando líneas en blanco iniciales.
   - Si la primera línea no vacía empieza por `%%{init:` (case-insensitive), retornar `{ isMermaid: true, directive: 'init' }`.
   - Omitir comentarios Mermaid de línea única (`%% ...` que no sean `%%{init:`).
   - Evaluar la primera directiva efectiva (con `i` donde corresponda):
     - `^flowchart(?:\s|$)` → `'flowchart'`
     - `^graph\s+(?:TB|TD|BT|RL|LR)\b` → `'graph'` *(exigir dirección evita falsos positivos como `graph = new Map()` o `graph.addNode()`)*
     - `^sequenceDiagram(?:\s|$)` → `'sequenceDiagram'`
     - `^classDiagram(?:-v2)?(?:\s|$)` → `'classDiagram'`
     - `^stateDiagram(?:-v2)?(?:\s|$)` → `'stateDiagram'`
     - `^erDiagram(?:\s|$)` → `'erDiagram'`
     - `^gantt(?:\s|$)` → `'gantt'`
     - `^pie(?:\s+(?:showData|title\b|")|$)` → `'pie'` *(evita falsos positivos en prosa/variables `pie = ...`)*
     - `^gitGraph(?:\s|$)` → `'gitGraph'`
     - `^mindmap(?:\s|$)` → `'mindmap'`
     - `^timeline(?:\s|$)` → `'timeline'`
     - `^xychart-beta(?:\s|$)` → `'xychart-beta'`
   - En cualquier otro caso retornar `{ isMermaid: false, directive: null }`.

### 2.4. Renderizado Diferido, Serializado y Sanitizado (`src/modules/openspec/mermaidRenderer.ts`)

- **Dependencias nuevas**:
  - `dependencies`: `mermaid` (`^11.4.1` o versión estable `11.x` compatible con Vite 5) y `dompurify` (`^3.2.4`).
  - `devDependencies`: `@types/dompurify` (`^3.2.0`).
  - Se declara `dompurify` como dependencia directa en lugar de confiar en la dependencia transitiva de `mermaid`, asegurando import tipado y trazable (`[S1]`).
- **Carga diferida (`[A3]`)**: `import('mermaid')` y `import('dompurify')` solo dentro de `loadMermaidRuntime()` memoizado como singleton de promesa, para aislar Mermaid en chunk(s) asíncronos separados fuera del bundle inicial.
- **Configuración de inicialización**:
  - `startOnLoad: false`
  - `securityLevel: 'strict'` (`[S1]`)
  - `suppressErrorRendering: true`
  - `flowchart: { htmlLabels: false }` *(garantiza etiquetas SVG nativas sin `<foreignObject>`, compatible con sanitización estricta)*
  - `theme: 'base'` y `themeVariables` tomados de Stitch `node_1952141778839719652`:
    - `primaryColor: '#eef2ff'`, `primaryTextColor: '#1e1b4b'`, `primaryBorderColor: '#4f46e5'`
    - `lineColor: '#64748b'`, `secondaryColor: '#ecfdf5'`, `tertiaryColor: '#f8fafc'`
    - `fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'`, `fontSize: '13px'`
- **Cola serializada y limpieza DOM**:
  - Encadenar llamadas `renderMermaidSvg(source, renderId)` sobre una promesa cola (`let renderChain = Promise.resolve()`) para evitar colisiones internas cuando un documento contiene múltiples diagramas (como `OD-14.1` con 3 bloques).
  - Validar primero con `mermaid.parse(source, { suppressErrors: true })` (o capturar error de `parse`/`render`); si falla, limpiar cualquier nodo residual `#${safeId}` o `#d${safeId}` creado por Mermaid en `document.body` y devolver `{ ok: false, errorMessage: sanitizeMermaidError(err) }` (una línea breve sin stack trace `[S1]`).
  - Sanitizar el SVG resultante con `DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true }, FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed'], FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover'] })`. Nota de defensa en profundidad (`[S1]`): `DOMPurify` v3 ya neutraliza por defecto cualquier atributo manejador `on*` y las URIs peligrosas en `href`/`xlink:href` dentro de SVG, además de los `FORBID_ATTR` declarados explícitamente.
  - Si el resultado sanitizado queda vacío o no contiene `<svg`, tratarlo como fallo y activar fallback a fuente.

### 2.5. Componente Interactivo `MermaidDiagramBlock.tsx`

- **Contenedor principal**: `data-container="mermaid-diagram-block"` (en `kebab-case`, `[A4]`).
- **Cabecera**: etiqueta `"Diagrama Mermaid"`, chip monospace con `directive || 'mermaid'`, conmutador **`Diagrama | Código`** (`type="button"`, `aria-pressed`) y botón **`Copiar`** (`Copiado` por `2000 ms`, o aviso inline discreto si `navigator.clipboard.writeText` falla o no existe).
- **Estados**:
  - `loading`: indicador `"Renderizando diagrama..."` sin bloquear el resto del Markdown.
  - `ready` + modo `Diagrama` (por defecto): `<div className="flex justify-center overflow-x-auto bg-white p-4" dangerouslySetInnerHTML={{ __html: sanitizedSvg }} />` (SVG previamente sanitizado por `mermaid` `strict` + `DOMPurify` `[S1]`).
  - Modo `Código` (por acción del usuario): renderiza `data-container="mermaid-source-block"` con `<pre>{rawSource}</pre>`.
  - `error`: aviso inline no bloqueante `role="alert"` (`"No se pudo renderizar el diagrama Mermaid. Se muestra el código fuente."` + `errorMessage` sanitizado) seguido inmediatamente de `data-container="mermaid-source-block"`. En estado de error, el botón `Diagrama` permanece visible/deshabilitado o muestra el aviso junto al fuente sin lanzar excepciones hacia React ErrorBoundary.
- **Cancelación React 18 StrictMode**: efecto `useEffect` usa bandera `cancelled = true` en cleanup e IDs únicos generados con `useId()` sanitizado a `[A-Za-z0-9_-]` + contador incremental.

```mermaid
sequenceDiagram
    participant C as Consumidor UI
    participant M as SafeMarkdownContent
    participant D as mermaidDetection
    participant B as MermaidDiagramBlock
    participant R as mermaidRenderer (lazy)

    C->>M: content (Markdown)
    M->>D: detectMermaidBlock(className, meta, rawSource)
    alt Bloque no-Mermaid
        M-->>C: <pre> código estándar / tablas / tipografía
    else Bloque Mermaid (etiquetado o sin etiqueta)
        M->>B: rawSource + directive
        B->>R: renderMermaidSvg(rawSource, safeId)
        R->>R: dynamic import('mermaid' + 'dompurify') [1 vez]
        R->>R: parse + render (securityLevel: strict, htmlLabels: false)
        alt Render válido
            R->>R: DOMPurify.sanitize(svg)
            R-->>B: { ok: true, svg }
            B-->>C: data-container="mermaid-diagram-block" (Diagrama | Código, Copiar)
        else Error de sintaxis o carga
            R->>R: cleanup nodos temporales + sanitizeMermaidError
            R-->>B: { ok: false, errorMessage }
            B-->>C: role="alert" + data-container="mermaid-source-block"
        end
    end
```

---

## 3. Trazabilidad UI / Google Stitch (`[A4]`)

- **Proyecto canónico**: `projects/17060361252442863318` (`np-factory`, `DESIGN_V2 / REMIX`).
- **Pantallas inspeccionadas en solo lectura** (sin `edit_screens`, `generate_screen_from_text` ni `generate_variants`):

| Stitch Screen ID | Nombre | Uso en `NPF-50.1` | Divergencias declaradas `[A4](d)` |
| :--- | :--- | :--- | :--- |
| `node_1952141778839719652` | Inspección de Change (OD-14.1) - OD | Referencia visual directa: incluye `mermaid@11` y `themeVariables` base (`#eef2ff`, `#1e1b4b`, `#4f46e5`, `#64748b`, `#ecfdf5`, `#f8fafc`). | Se reemplaza la nota histórica "solo fuente sin instalar `mermaid`" por carga diferida segura con `securityLevel: 'strict'` + `DOMPurify`, añadiendo `mermaid-diagram-block` (`Diagrama \| Código`, `Copiar`), `markdown-table-wrapper` y fallback `role="alert"` + `mermaid-source-block`. |
| `node_11192088549311678533` | Inspección de Change (OD-14.2) - OD | Misma superficie con `design.md` pendiente. | Mismas divergencias declaradas que `OD-14.1`. |
| `node_11982215584617131856` | Detalle de Historia (OD-14) - OD | Descripción, criterios de aceptación, visor de artefactos y tareas. | Hereda `.npf-markdown`, `markdown-table-wrapper` y `mermaid-diagram-block` vía `SafeMarkdownContent`. |
| `node_14441852055242600100` | Constitución del Proyecto - OD | Principios, prohibiciones, gobernanza y fallback completo. | Hereda `.npf-markdown` (`compact` en tarjetas de regla/prohibición), tablas con bordes y `mermaid-diagram-block`. |

- **Contenedores `data-container` (`kebab-case`)**:
  - `markdown-table-wrapper` *(nuevo)*
  - `mermaid-diagram-block` *(nuevo)*
  - `mermaid-source-block` *(existente, ahora modo `Código` y fallback de error)*

---

## 4. Estrategia de Pruebas y Verificación (`[Q3]`)

- **Unitarias puras (`src/modules/openspec/__tests__/mermaidDetection.test.ts`)**: tagged (`mermaid`, `mmd`, `MERMAID`, info-string con atributos, `{...}`), untagged para las 13 directivas (`flowchart`, `graph LR`, `sequenceDiagram`, `classDiagram`, `stateDiagram-v2`, `erDiagram`, `gantt`, `pie`, `gitGraph`, `mindmap`, `timeline`, `xychart-beta`, `%%{init:`), comentarios `%%` previos, y falsos positivos (`graph = new Map()`, `pie = 3.14`, `language-ts` con texto `flowchart`, `language-mermaid-notes`).
- **Componente (`src/modules/openspec/__tests__/SafeMarkdownContent.test.tsx`)**:
  - Jerarquía `h1`–`h4`, párrafos, `ul`/`ol`, `blockquote`, código inline, `hr` y modo `density="compact"`.
  - Enlaces `http`/`https` con `target="_blank" rel="noopener noreferrer"`, ancla `#seccion`, y neutralización de `javascript:`, `data:` y rutas relativas sin `<a href>` (`[S1]`).
  - Tablas GFM dentro de `[data-container="markdown-table-wrapper"]` con `overflow-x-auto`, bordes en `table`/`th`/`td` y cabecera semibold sombreada.
  - Mermaid (mockeando `mermaidRenderer` limpiamente en jsdom): bloque etiquetado y bloque sin etiqueta renderizando SVG en `mermaid-diagram-block`, alternancia **`Diagrama | Código`** mostrando `mermaid-source-block`, botón **`Copiar`** (éxito y manejo de error de clipboard), fallo de renderizado mostrando `role="alert"` + `mermaid-source-block` sin romper párrafos posteriores.
- **Unificación**: test para `ProjectConstitutionView` comprobando renderizado vía `SafeMarkdownContent` (tablas con `markdown-table-wrapper` y Mermaid), y actualización de `ChangeInspectView.test.tsx:238` y `QuestionInteractiveCard.test.tsx:82` para mockear `mermaidRenderer` y validar `mermaid-diagram-block` + conmutador a `mermaid-source-block`.
- **Suite completa y build**:
  - `.\node_modules\.bin\vitest.cmd run --testTimeout=15000 --poolOptions.forks.minForks=1 --poolOptions.forks.maxForks=4`
  - `npm run build` (`tsc && vite build`), verificando que `dist/assets/` contiene chunk(s) asíncronos separados para `mermaid`.

---

## 5. SemVer, Documentación Viva y Riesgos

- **SemVer (`[Q5]`, `[Q4]`)**: `0.17.0 -> 0.18.0` (`MINOR` pre-`1.0.0`) usando `./script/semver.ps1 -Action bump -Part minor` (actualiza `package.json`, `package-lock.json` en raíz y `packages[""]`, y `src/version.ts`). Cualquier commit directo a `main` llevará `[skip ci]` para evitar que `.github/workflows/semver.yml` aplique un doble bump a `0.19.0`.
- **Documentación viva (`npf-doc-technical-design`)**:
  - `docs/05-frontend-web.md`: líneas 18 (§2 stack), 97 (§3.2 preguntas), 147 (§3.5 detalle historia), 170 (§3.8 inspección change), 316 y 319 (§5.1 filas 7 y 10), 351 y 356 (§5.2 contenedores) — retirar nota histórica "sin instalar `mermaid`" / solo fuente y documentar `mermaid` (lazy) + `dompurify`, `mermaid-diagram-block` y `markdown-table-wrapper`.
  - `docs/01-arquitectura.md:33`: actualizar versión vigente de `npf-web-core-manager` de `0.17.0` a `0.18.0`.
- **Riesgos y mitigaciones**:
  1. *Peso de `mermaid` en bundle*: mitigado con `import('mermaid')` diferido (chunk asíncrono verificado en `dist/assets/`).
  2. *Etiquetas con saltos de línea bajo `htmlLabels: false`*: `flowchart: { htmlLabels: false }` renderiza SVG `<text>` limpio compatible con `DOMPurify` sin `<foreignObject>`; si un diagrama complejo usa `<br/>`, Mermaid v11 lo divide en `<tspan>`.
  3. *Fugas de DOM por errores de Mermaid*: limpieza explícita de `#${safeId}` y `#d${safeId}` en `finally`/`catch` + `suppressErrorRendering: true`.
  4. *Compatibilidad jsdom en Vitest*: Mermaid depende de medidas SVG del navegador (`getBBox`), ausentes en jsdom; los tests unitarios de componentes mockean `mermaidRenderer` limpiamente, mientras el renderizado real se verifica con build y smoke check en navegador.
