# Proposal: Tooltips de reglas de la Constitución y auto-enlaces a Stories/Changes en Web (`NPF-51.1`)

> **Historia padre**: `NPF-51` — Tooltips de reglas de la Constitución en Épicas/Stories/Changes y enlaces automáticos a Stories/Changes en Web
> **Repositorio**: `npf-web-core-manager` (`WEB`)
> **SemVer objetivo**: `0.18.0 -> 0.19.0` (`MINOR`, desarrollo pre-`1.0.0`, `[Q5]`)
> **Proyecto Stitch canónico (`[A4]`)**: `17060361252442863318` (`np-factory`, `DESIGN_V2 / REMIX`) — inspección en solo lectura (sin ediciones remotas HTML)

## Why

Los usuarios de `npf-web-core-manager` encuentran referencias constitucionales (`[A4]`, `[S5]`, `[D1]`, `cited_principles`) y claves de trazabilidad (`NPF-44`, `NPF-44.1`) en épicas, historias, changes, tareas, bitácoras y preguntas, pero deben abandonar su vista para consultar la definición de cada regla o abrir la historia/change referenciada. Esta capacidad incorpora tooltips interactivos alimentados por `useProjectConstitutionQuery` y auto-enlaces navegables exclusivamente en la capa web (`[D3]`, `[A1]`), sin dependencias externas adicionales (`[A3]`).

## What Changes

- **Índice y proveedor de referencias constitucionales (`ConstitutionReferenceProvider` + `constitutionRuleIndex.ts`)**:
  - Reutiliza `useProjectConstitutionQuery(projectKey, { category: 'ALL' })` (`GET /api/v1/projects/{projectKey}/constitution`) y `CONSTITUTION_CATEGORY_META` sin llamadas HTTP adicionales por tarjeta ni errores si el componente se renderiza fuera de `QueryClientProvider`.
  - Indexa principios (`principles[]`, p. ej. `D1`–`D3`, `A1`–`A4`, `S1`–`S5`, `Q1`–`Q5`) y prohibiciones (`prohibitions[]`, `P1`–`P8`), normalizando códigos con o sin corchetes (`[A4]` / `A4`).
- **Tooltip accesible `ConstitutionRuleTooltip` (`data-container="constitution-rule-tooltip"`)**:
  - Primitiva ligera React + Tailwind sin añadir Radix Tooltip (`[A3]`, ya que `src/components/ui/` no dispone de esa primitiva).
  - Despliega código, categoría, título, definición real (truncado controlado / Markdown seguro compacto si aplica) y `<Link to="/projects/:projectKey/constitution">` en hover y foco por teclado, con retardo breve de cierre para permitir clicar el enlace, tecla `Escape` y degradación limpia si falta Constitución o el código no existe.
- **Motor puro de detección y AST remark sin dependencias (`referenceEnricher.ts`)**:
  - Detecta `[<code>]` estrictamente contra el índice cargado (evita falsos positivos en `[x]`, `[0]`, etc.).
  - Detecta `<PROJECT_KEY>-<N>.<M>` (change → `/projects/:projectKey/changes/:changeKey`) antes que `<PROJECT_KEY>-<N>` (story → `/projects/:projectKey/stories/:storyKey`), excluyendo épicas (`KEY-EN`), sub-numeraciones (`KEY-N.M.K`), palabras adyacentes (`XNPF-44`, `NPF-44a`) y rutas.
  - En `SafeMarkdownContent`, se ejecuta como plugin `remark` a nivel `mdast` excluyendo estructuralmente `code`, `inlineCode`, `link`, `linkReference`, `image`, `imageReference`, `definition`, `html`, checkboxes GFM y bloques Mermaid (`NPF-50.1`).
  - Exporta además `InlineReferenceText` para texto plano fuera de Markdown (títulos, épicas, bitácoras).
- **Integración en vistas de Épicas, Historias, Changes, Preguntas y Cockpit**:
  - **Changes (`ChangeInspectView`, `ChangeInspectPanel`)**: chips `cited_principles` interactivos (API devuelve códigos sin corchetes, ej. `["Q5","A4"]`), etiqueta de épica y paneles `proposal`/`design`/`specs`/`tasks`.
  - **Historias (`StoryDetailView`, `StoryTaskReadOnlyList`, `OpenSpecArtifactReadOnlyViewer`, `StoryActivityTimeline`)**: descripción, criterios de aceptación, épica, descripciones de tareas y entradas de bitácora (deteniendo propagación en elementos interactivos).
  - **Kanban / Épicas (`BoardView`, `BoardStoryCard`, `ProjectOperationsDashboard`)**: títulos de historia, etiquetas de épica y detalles de ítems del Cockpit (deteniendo propagación dentro de tarjetas `role="button"`), además de contexto Markdown en `QuestionInteractiveCard` agrupado por `question.project_key`.
  - **Constitución (`ConstitutionView`, `ProjectConstitutionView`)**: referencias cruzadas en Markdown renderizado (`[S1]`, `NPF-47.1`).
- **Versionado SemVer (`[Q5]`, `[Q4]`) y documentación viva (`[A4]`)**:
  - Incremento `MINOR` `0.18.0 -> 0.19.0` alineado en `package.json`, `package-lock.json` (raíz y `packages[""]`), `src/version.ts` (`APP_VERSION = '0.19.0'`) y `npf-doc-technical-design/docs/01-arquitectura.md:33`.
  - Actualización de `npf-doc-technical-design/docs/05-frontend-web.md` (§3.5, §3.8, §4 y §5.2 registrando `constitution-rule-tooltip` y divergencias `[A4](d)`).

## Capabilities

### New Capabilities
- `constitution-tooltips-and-autolinks`: Índice reactivo de reglas constitucionales, componente `ConstitutionRuleTooltip` (`data-container="constitution-rule-tooltip"`), enriquecimiento de chips `cited_principles`, épicas, títulos de historias y bitácoras, degradación sin Constitución y pruebas de accesibilidad/exclusiones.

### Modified Capabilities
- `safe-markdown-renderer`: Extiende `SafeMarkdownContent` con plugin `remark` sin dependencias para tooltips constitucionales y auto-enlaces `KEY-N.M`/`KEY-N` en Markdown respetando las exclusiones de `code`, `inlineCode`, `link`, `MermaidDiagramBlock` y URIs seguras (`[S1]`, `[D3]`).

## Impact

- **Superficie afectada (`npf-web-core-manager`)**:
  - Nuevos módulos acotados bajo `src/modules/constitution/` (proveedor de contexto, índice y tooltip/chip), `src/modules/openspec/referenceEnricher.ts` y `InlineReferenceText.tsx`.
  - Ajustes puntuales en `SafeMarkdownContent.tsx`, `BoardView.tsx`, `BoardStoryCard.tsx`, `StoryDetailView.tsx`, `StoryTaskReadOnlyList.tsx`, `StoryActivityTimeline.tsx`, `OpenSpecArtifactReadOnlyViewer.tsx`, `ChangeInspectView.tsx`, `ChangeInspectPanel.tsx`, `ProjectOperationsDashboard.tsx`, `QuestionInboxList.tsx`, `QuestionInteractiveCard.tsx`, `ConstitutionView.tsx`, `ProjectConstitutionView.tsx`.
  - Sin cambios en `package.json` `dependencies` (`[A3]`), sin cambios de backend/MCP/watcher ni mutación de texto en disco o BD (`[D3]`).
- **Limitación conocida**: no existe una vista dedicada `EpicsView` en el repositorio; las épicas se enriquecen en sus superficies actuales (`StoryDetailView`, `BoardStoryCard`, `ChangeInspectPanel`, `ProjectOperationsDashboard`). Los `<option>` nativos de `<select>` (`BoardFilterToolbar`, `BoardView`, `GroupIntoStoryDialog`) no soportan tooltips ni enlaces interactivos.
- **Pantallas Stitch inspeccionadas (solo lectura, `[A4]`)**:
  - `node_11982215584617131856` (`Detalle de Historia (OD-14) - OD`)
  - `node_1952141778839719652` (`Inspección de Change (OD-14.1) - OD`)
  - `node_11192088549311678533` (`Inspección de Change (OD-14.2) - OD`)
  - `node_e87a37a23ec740b99cab3d42ee969ed0` (`Tablero Kanban de Historias Transversales - OD`)
- **Principios constitucionales aplicados (`CONSTITUTION.md` `v1.4.0`)**: `[D1]`, `[D2]`, `[D3]`, `[A1]`, `[A3]`, `[A4]`, `[S1]`, `[Q1]`, `[Q2]`, `[Q3]`, `[Q4]`, `[Q5]`.
- **Operación CI/CD**: incluir `[skip ci]` en commits directos a `main` si aplica el flujo habitual del repositorio.
