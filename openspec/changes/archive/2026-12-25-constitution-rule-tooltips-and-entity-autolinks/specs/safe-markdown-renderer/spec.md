# Delta Specification: safe-markdown-renderer

## ADDED Requirements

### Requirement: Enriquecimiento AST de reglas constitucionales en SafeMarkdownContent
`SafeMarkdownContent` SHALL detectar referencias entre corchetes (`[A4]`, `[S5]`, `[D1]`, `[P1]`) dentro de nodos de texto Markdown mediante un plugin `remark` sin dependencias nuevas y renderizarlas como chips interactivos con tooltip (`data-container="constitution-rule-tooltip"`) únicamente cuando el código exista en el índice constitucional activo (`[D1]`, `[A3]`, `[A4]`).

#### Scenario: Regla indexada en párrafo, lista, encabezado o tabla GFM
- **GIVEN** un contexto constitucional activo que contiene `[A4]` y `[S5]`
- **WHEN** `SafeMarkdownContent` renderiza un documento con `[A4]` en un párrafo, `[S5]` en una celda de tabla GFM y `**[D1]**` en una lista
- **THEN** cada referencia indexada se renderiza como trigger interactivo con tooltip accesible que muestra código, categoría, título, definición real y enlace a `/projects/:projectKey/constitution`
- **AND** los estilos `.npf-markdown`, `.npf-markdown--compact` y `markdown-table-wrapper` permanecen intactos

#### Scenario: Códigos desconocidos, checkboxes y sin Constitución degradan limpiamente
- **GIVEN** un documento Markdown con `[x]`, `[0]`, `[Z99]` y `[A4]`
- **WHEN** se renderiza sin Constitución indexada o cuando `[Z99]` no existe en el índice
- **THEN** `[x]`, `[0]` y `[Z99]` (y `[A4]` sin Constitución) permanecen como texto plano sin tooltip, error ni enlace roto

### Requirement: Auto-enlaces web seguros a Stories (`KEY-N`) y Changes (`KEY-N.M`) en Markdown
`SafeMarkdownContent` SHALL convertir referencias textuales `<PROJECT_KEY>-<N>.<M>` en enlaces SPA a `/projects/:projectKey/changes/:changeKey` y `<PROJECT_KEY>-<N>` en enlaces SPA a `/projects/:projectKey/stories/:storyKey` exclusivamente en la vista web, evaluando `KEY-N.M` antes que `KEY-N` y preservando intacto el contenido fuente en disco y API (`[D3]`, `[S1]`).

#### Scenario: Coexistencia de KEY-N.M y KEY-N en un mismo texto
- **GIVEN** `projectKey="NPF"` y un Markdown con `"Ver NPF-44.1 (de la historia NPF-44) y NPF-51.1."`
- **WHEN** se renderiza en `SafeMarkdownContent` dentro de `MemoryRouter`
- **THEN** `NPF-44.1` enlaza a `/projects/NPF/changes/NPF-44.1`, `NPF-51.1` enlaza a `/projects/NPF/changes/NPF-51.1` y `NPF-44` enlaza a `/projects/NPF/stories/NPF-44`
- **AND** el texto fuente pasado a `SafeMarkdownContent` no se muta

#### Scenario: Exclusión de épicas, otros proyectos y sub-numeraciones inválidas
- **GIVEN** `projectKey="NPF"` y un texto con `NPF-E8`, `P12NT-14`, `NPF-44.1.2`, `XNPF-44`, `NPF-44a` y `npf-44`
- **WHEN** se renderiza en `SafeMarkdownContent`
- **THEN** ninguno de esos tokens se convierte en `<a href>` ni enlace SPA

### Requirement: Exclusión estructural en código, Mermaid y enlaces existentes
El enriquecimiento de reglas constitucionales y auto-enlaces en `SafeMarkdownContent` SHALL omitir estructuralmente bloques fenced (`code`), código inline (`inlineCode`), diagramas Mermaid (`MermaidDiagramBlock`), enlaces Markdown o GFM existentes (`link`, `linkReference`), imágenes y HTML crudo (`[S1]`).

#### Scenario: Sin transformaciones dentro de código, Mermaid o enlaces existentes
- **GIVEN** un Markdown con `` `[A4] NPF-44.1` ``, un bloque ` ```ts ` con `[S5] NPF-44`, un bloque ` ```mermaid ` con `A[NPF-44] --> B[A4]` y `[NPF-44 y [A4]](https://example.com)`
- **WHEN** `SafeMarkdownContent` renderiza el documento
- **THEN** no se crean tooltips constitucionales ni auto-enlaces dentro de `code`, `pre`, `mermaid-diagram-block`/`mermaid-source-block` ni dentro del enlace `https://example.com`
- **AND** `resolveSafeExternalUrl` sigue sanitizando enlaces externos y neutralizando `javascript:` / `data:` / URLs con credenciales (`[S1]`)
