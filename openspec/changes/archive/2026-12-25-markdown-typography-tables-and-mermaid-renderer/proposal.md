# Proposal: Mejora del visualizador Markdown con tipografía espaciada, tablas con bordes y renderizado visual Mermaid SVG

- **Historia padre**: `NPF-50`
- **Change**: `NPF-50.1` (`markdown-typography-tables-and-mermaid-renderer`)
- **Repositorio**: `npf-web-core-manager`
- **Incremento SemVer planificado**: `0.17.0 -> 0.18.0` (`MINOR` pre-`1.0.0`, `[Q5]`, `[Q4]`)
- **Principios constitucionales**: `[A3]`, `[A4]`, `[D1]`, `[D3]`, `[Q1]`, `[Q2]`, `[Q3]`, `[Q4]`, `[Q5]`, `[S1]`

## Why

`SafeMarkdownContent` aplica clases `prose prose-slate prose-sm` (y `prose-xs`), pero `@tailwindcss/typography` no está instalado y `tailwind.config.js` mantiene `plugins: []`. Por el reset de Tailwind Preflight, encabezados, párrafos, listas, citas y tablas GFM se renderizan sin jerarquía, espaciado ni bordes legibles. Además, `ProjectConstitutionView.tsx` usa `ReactMarkdown` directamente sin pasar por `SafeMarkdownContent`, y los bloques Mermaid solo se muestran como fuente monospace (`mermaid-source-block`) aunque los mockups Stitch `OD-14.1`/`OD-14.2` ya contemplan diagramas visuales. Esta falta de legibilidad dificulta la lectura y revisión de artefactos OpenSpec, la Constitución, historias y preguntas en `npf-web-core-manager`.

## What Changes

1. **Tipografía y espaciado Markdown (CSS acotado + overrides de componentes)**: Incorporar reglas `.npf-markdown` en `src/index.css` (`@layer components`) y clases explícitas en `SafeMarkdownContent` para encabezados `h1`–`h4`, párrafos con interlineado cómodo y ritmo vertical, listas `ul`/`ol` con viñetas/numeración e indentación, citas destacadas (`blockquote`), código inline, reglas horizontales (`hr`), enlaces externos `http`/`https` seguros con `target="_blank" rel="noopener noreferrer"` (endureciendo `resolveSafeExternalUrl` para rechazar credenciales embebidas `user:pass@host` y `@host` vacío sin límite de 500 chars, neutralizando `javascript:`/`data:`/`vbscript:` `[S1]`) y modo compacto para contextos densos (`ConstitutionView`, `QuestionInteractiveCard`, `StoryTaskReadOnlyList`).
2. **Tablas GFM con bordes y desplazamiento horizontal**: Envolver cada `<table>` (`remark-gfm`) en `data-container="markdown-table-wrapper"` con `overflow-x-auto`, bordes visibles en `table`/`th`/`td`, cabecera sombreada semibold, padding legible y contraste sutil entre filas.
3. **Detección confiable y renderizado visual Mermaid SVG diferido (`[S1]`, `[A3]`)**:
   - Añadir `mermaid` (`^11.x`), `dompurify` (`^3.x`) y `@types/dompurify` (`devDependencies`), cargando `mermaid` exclusivamente por `import('mermaid')` diferido (chunk asíncrono separado).
   - Detectar bloques etiquetados (`mermaid`, `mmd`, insensible a mayúsculas, info-string con atributos) y bloques sin lenguaje que inicien por directivas Mermaid válidas (`flowchart`, `graph <dir>`, `sequenceDiagram`, `classDiagram`, `stateDiagram`, `erDiagram`, `gantt`, `pie`, `gitGraph`, `mindmap`, `timeline`, `xychart-beta`, `%%{init:`), evitando falsos positivos en código genérico.
   - Renderizar SVG con `securityLevel: 'strict'`, `flowchart: { htmlLabels: false }`, paleta alineada con Stitch `node_1952141778839719652` y sanitización adicional `DOMPurify` (`[S1]`) dentro de `data-container="mermaid-diagram-block"` con conmutador **`Diagrama | Código`** y botón **`Copiar`**.
   - Ante sintaxis inválida o fallo de renderizado/carga, mostrar un aviso inline no bloqueante (`role="alert"`) junto a `data-container="mermaid-source-block"` sin romper el resto del documento.
4. **Unificación de todos los consumidores Markdown**: Migrar `src/modules/projects/ProjectConstitutionView.tsx` a `SafeMarkdownContent` (eliminando sus imports directos de `react-markdown`/`remark-gfm`) y verificar que los 6 consumidores restantes (`ChangeInspectPanel`, `OpenSpecArtifactReadOnlyViewer`, `ConstitutionView`, `QuestionInteractiveCard`, `StoryDetailView`, `StoryTaskReadOnlyList`) operen con la tipografía, tablas y Mermaid unificados.
5. **Contratos de specs, pruebas y documentación viva**:
   - **BREAKING** *(comportamiento visual por defecto)*: no rompe API REST ni esquemas de BD; actualiza las specs `change-inspection-and-story-detail-ui` y `questions-inbox-ui` para reemplazar la restricción histórica "sin dependencia runtime `mermaid`" por renderizado visual SVG diferido y seguro con fallback `mermaid-source-block`.
   - Actualizar pruebas Vitest (`mermaidDetection.test.ts`, `SafeMarkdownContent.test.tsx`, `ChangeInspectView.test.tsx`, `QuestionInteractiveCard.test.tsx` y `ProjectConstitutionView`) y build `tsc && vite build`.
   - Actualizar `npf-doc-technical-design/docs/05-frontend-web.md` (§2, §3.2, §3.5, §3.8, §5.1, §5.2) y `npf-doc-technical-design/docs/01-arquitectura.md:33` (`0.18.0`).
   - Incrementar SemVer `0.17.0 -> 0.18.0` en `package.json`, `package-lock.json` (raíz y `packages[""]`) y `src/version.ts` (`[Q5]`, `[Q4]`).

## Capabilities

### New Capabilities
- `safe-markdown-renderer`: Tipografía espaciada y jerárquica, tablas GFM con bordes y scroll horizontal, enlaces seguros `[S1]`, detección de variantes Mermaid (etiquetadas y sin etiqueta), renderizado SVG diferido con `Diagrama | Código`, `Copiar`, fallback `mermaid-source-block` y unificación de consumidores.

### Modified Capabilities
- `change-inspection-and-story-detail-ui`: Actualiza el comportamiento de bloques Mermaid en artefactos (`Artifact Review RBAC, Archived Lock, and Safe Mermaid Fallback`) para renderizar SVG visual seguro y diferido con fallback a fuente.
- `questions-inbox-ui`: Actualiza el escenario de bloques Mermaid en contexto de preguntas (`question-card`) para usar el renderizador visual seguro de `SafeMarkdownContent` con fallback a fuente.

## UI / Stitch Traceability (`[A4]`)

- **Proyecto Stitch canónico**: `projects/17060361252442863318` (`np-factory`, tipo `DESIGN_V2 / REMIX`). Inspección estrictamente en solo lectura (`get_project`, `list_screens`, `download_file`), sin ediciones remotas HTML.
- **Pantallas afectadas**:
  - `node_1952141778839719652` — *Inspección de Change (OD-14.1) - OD* (incluye `mermaid@11` y `themeVariables` base usados como referencia visual).
  - `node_11192088549311678533` — *Inspección de Change (OD-14.2) - OD* (misma superficie con `design.md` pendiente).
  - `node_11982215584617131856` — *Detalle de Historia (OD-14) - OD* (descripción, criterios de aceptación, visor de artefactos y tareas).
  - `node_14441852055242600100` — *Constitución del Proyecto - OD* (principios, prohibiciones, gobernanza y fallback completo).
- **Contenedores `data-container` (`kebab-case`)**: `markdown-table-wrapper` *(nuevo)*, `mermaid-diagram-block` *(nuevo)* y `mermaid-source-block` *(existente, ahora usado para vista `Código` y fallback de error)*.

## Impact

- **Archivos de código afectados**: `package.json`, `package-lock.json`, `src/version.ts`, `src/index.css`, `src/modules/openspec/SafeMarkdownContent.tsx`, nuevos `mermaidDetection.ts`, `mermaidRenderer.ts` y `MermaidDiagramBlock.tsx`, `src/modules/projects/ProjectConstitutionView.tsx`, ajustes de clases compactas en `ConstitutionView.tsx`, `QuestionInteractiveCard.tsx`, `StoryDetailView.tsx`, `StoryTaskReadOnlyList.tsx` y sus tests.
- **Sin impacto en**: backend (`npf-svc-core-manager`), MCP (`npf-mcp-core-manager`), `npf-watcher`, esquema SQL ni contratos REST/SSE.
- **Dependencias cruzadas**: ninguna; los cambios en `npf-doc-technical-design` se ejecutan como tareas explícitas de documentación viva dentro de `NPF-50.1` (`[Q2]`).

## Out of Scope

- Edición remota de pantallas HTML en Google Stitch (`DESIGN_V2 / REMIX`).
- Exportación de diagramas Mermaid a PNG/PDF, zoom/pan avanzado o soporte de temas oscuros interactivos.
- Resaltado sintáctico completo (`prism`/`shiki`) para bloques de código no-Mermaid.
- Migración de Tailwind v3 a Tailwind v4.
