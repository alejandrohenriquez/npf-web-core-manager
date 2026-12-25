## ADDED Requirements

### Requirement: Tipografía legible, espaciado y enlaces seguros en SafeMarkdownContent
`SafeMarkdownContent` SHALL aplicar estilos tipográficos propios (`.npf-markdown` y modo `compact`, sin depender de `@tailwindcss/typography`) con interlineado cómodo, separación vertical entre bloques, jerarquía `h1`–`h4`, listas `ul`/`ol` indentadas con viñetas/numeración, citas `blockquote` y código inline, y validar enlaces `http`/`https` con `target="_blank" rel="noopener noreferrer"` neutralizando esquemas inseguros (`[S1]`, `[A3]`).

#### Scenario: Jerarquía visual, espaciado y modo compacto
- **GIVEN** un documento Markdown con encabezados `h1`–`h4`, párrafos, listas `ul`/`ol` anidadas, `blockquote`, código inline y `hr`
- **WHEN** se renderiza con `SafeMarkdownContent` en modo `default` o `compact`
- **THEN** el contenedor raíz incluye la clase `npf-markdown` (y `npf-markdown--compact` en modo compacto)
- **AND** los elementos muestran clases explícitas de jerarquía tipográfica, espaciado vertical, viñetas/numeración indentadas, borde de cita e inline code legible

#### Scenario: Enlaces externos seguros y neutralización de URIs peligrosas
- **GIVEN** un documento con `https://example.com`, `#seccion`, `javascript:alert(1)`, `data:text/html,...`, `https://user:pass@example.com`, `https://@example.com` y `../docs/a.md`
- **WHEN** se renderiza con `SafeMarkdownContent`
- **THEN** `https://example.com` se renderiza como `<a>` con `target="_blank"` y `rel="noopener noreferrer"` y `#seccion` como ancla interna
- **AND** `javascript:`, `data:`, `https://user:pass@example.com`, `https://@example.com` y la ruta relativa se renderizan como texto `<span>` sin atributo `href` (`[S1]`)

### Requirement: Tablas GFM con bordes visibles y desplazamiento horizontal
Cada tabla Markdown (`remark-gfm`) renderizada por `SafeMarkdownContent` SHALL envolverse en un contenedor con desplazamiento horizontal (`data-container="markdown-table-wrapper"`), bordes visibles en `table`/`th`/`td`, cabecera sombreada semibold, padding legible y contraste entre filas (`[A4]`).

#### Scenario: Renderizado de tabla GFM con wrapper de scroll y bordes
- **GIVEN** un artefacto OpenSpec o documento constitucional que incluye una tabla GFM con cabecera y múltiples filas
- **WHEN** se renderiza mediante `SafeMarkdownContent`
- **THEN** la tabla se ubica dentro de `[data-container="markdown-table-wrapper"]` con `overflow-x-auto` y borde
- **AND** `th` y `td` presentan bordes definidos y padding legible, con `thead` sombreado y `th` en `font-semibold`

### Requirement: Detección confiable de bloques Mermaid etiquetados y sin etiqueta
`SafeMarkdownContent` SHALL detectar bloques Mermaid etiquetados (`mermaid`, `mmd`, insensible a mayúsculas, info-string con atributos) y bloques sin lenguaje explícito que inicien por directivas Mermaid válidas (`flowchart`, `graph <dir>`, `sequenceDiagram`, `classDiagram`, `stateDiagram`, `erDiagram`, `gantt`, `pie`, `gitGraph`, `mindmap`, `timeline`, `xychart-beta`, `%%{init:`), evitando falsos positivos en otros lenguajes o código genérico.

#### Scenario: Variantes etiquetadas y sin etiqueta detectadas
- **GIVEN** bloques fenced ```` ```mermaid ````, ```` ```mmd ````, ```` ```MERMAID ````, ```` ```mermaid title="Flujo" ```` y bloques sin lenguaje iniciados con `flowchart LR`, `graph TD`, `sequenceDiagram`, `erDiagram`, `xychart-beta` o `%%{init:`
- **WHEN** `detectMermaidBlock` analiza cada bloque
- **THEN** todos se clasifican como `isMermaid: true` identificando su directiva cuando corresponde

#### Scenario: Exclusión de falsos positivos
- **GIVEN** un bloque sin lenguaje con `graph = new Map()` o `pie = 3.14`, un bloque `language-ts` cuyo texto inicia con `flowchart LR` y un bloque `language-mermaid-notes`
- **WHEN** `detectMermaidBlock` analiza cada bloque
- **THEN** todos se clasifican como `isMermaid: false` y se renderizan como `<pre>` estándar

### Requirement: Renderizado visual SVG diferido y seguro de Mermaid con fallback
Los bloques Mermaid detectados SHALL renderizarse de forma diferida (`import('mermaid')`) con `securityLevel: "strict"`, `htmlLabels: false` y sanitización `DOMPurify` (`[S1]`) dentro de `data-container="mermaid-diagram-block"` con conmutador `Diagrama | Código` y botón `Copiar`, cayendo sin romper el documento a un aviso inline (`role="alert"`) y `data-container="mermaid-source-block"` si falla el renderizado.

#### Scenario: Renderizado SVG visual, conmutador Diagrama/Código y botón Copiar
- **GIVEN** un documento contiene un bloque Mermaid válido
- **WHEN** se renderiza en `SafeMarkdownContent` y completa la carga diferida
- **THEN** muestra `[data-container="mermaid-diagram-block"]` con el SVG sanitizado, conmutador `Diagrama | Código` (`Diagrama` activo) y botón `Copiar`
- **AND** al seleccionar `Código` muestra `[data-container="mermaid-source-block"]` con la fuente intacta; al pulsar `Copiar` copia la fuente con feedback `Copiado`

#### Scenario: Fallback inline no bloqueante ante sintaxis inválida o error de carga
- **GIVEN** un documento contiene un bloque Mermaid con sintaxis inválida (o falla el renderizador) seguido de un párrafo válido
- **WHEN** se renderiza en `SafeMarkdownContent`
- **THEN** muestra un aviso inline no bloqueante (`role="alert"`) junto a `[data-container="mermaid-source-block"]` con el código fuente
- **AND** el párrafo posterior se renderiza normalmente sin excepciones no controladas

### Requirement: Unificación de consumidores Markdown sobre SafeMarkdownContent
Todos los consumidores de Markdown de `npf-web-core-manager` (incluyendo `ProjectConstitutionView`, `ConstitutionView`, `ChangeInspectPanel`, `OpenSpecArtifactReadOnlyViewer`, `QuestionInteractiveCard`, `StoryDetailView` y `StoryTaskReadOnlyList`) SHALL reutilizar `SafeMarkdownContent`, prohibiendo imports directos de `react-markdown` o `remark-gfm` fuera de `src/modules/openspec/SafeMarkdownContent.tsx`.

#### Scenario: ProjectConstitutionView unificado sin ReactMarkdown directo
- **GIVEN** la vista embebida `ProjectConstitutionView` recibe una Constitución Markdown con tablas GFM y un diagrama Mermaid
- **WHEN** se renderiza en modo `Vista`
- **THEN** delega el renderizado en `SafeMarkdownContent` mostrando `[data-container="markdown-table-wrapper"]` y `[data-container="mermaid-diagram-block"]`
- **AND** no existen imports directos de `react-markdown` ni `remark-gfm` fuera de `src/modules/openspec/SafeMarkdownContent.tsx`
