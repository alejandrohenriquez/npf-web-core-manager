# Design: Tooltips de reglas de la Constitución y auto-enlaces a Stories/Changes (`NPF-51.1`)

## 1. Contexto y Hechos Verificados en el Código Vivo

- **Historia padre**: `NPF-51` (dependencias cerradas: `NPF-49` `DONE`, `NPF-50` `DONE`).
- **Versión base verificada**: `npf-web-core-manager` en **`0.18.0`** (`package.json`, `package-lock.json` raíz y `packages[""]`, `src/version.ts` `APP_VERSION = '0.18.0'`, `npf-doc-technical-design/docs/01-arquitectura.md:33`).
- **Constitución vigente (`NPF`)**: `CONSTITUTION.md` `v1.4.0` (`ACTIVE`, SHA-256 `8d323af2bbe4...`).
- **Payload real verificado (`GET /api/v1/projects/NPF/constitution`)**:
  - Campos raíz: `project_key`, `has_constitution`, `repository_id`, `repository_name`, `rel_path`, `source_sha256`, `synced_at`, `sections`, `content`, `metadata`, `principles[]`, `prohibitions[]`, `active_principles_count`, `prohibitions_count`, `counts_by_category`.
  - `principles[]` (17 en `NPF`: `D1–D3`, `A1–A4`, `S1–S5`, `Q1–Q5`): `{ id, category, title, description, section, status, raw_markdown }`.
  - `prohibitions[]` (8 en `NPF`: `P1–P8`): `{ id, index, text, references, raw_markdown }`.
- **Formato real de `cited_principles` verificado (`GET /api/v1/changes/NPF-50.1`)**:
  - Devuelve códigos **sin corchetes**: `["Q5", "Q4", "A3", "A4", "D1", "D3", "Q1", "Q2", "Q3", "S1", "S2", "D2"]`.
  - El helper de normalización (`normalizeRuleCode`) acepta tanto `"A4"` como `"[A4]"` (`raw.replace(/^\[|\]$/g, '').trim().toUpperCase()`).
- **Primitives UI existentes en `src/components/ui/`**: `badge.tsx`, `button.tsx`, `card.tsx`, `dialog.tsx`, `input.tsx`, `sheet.tsx`. **No** existe `@radix-ui/react-tooltip` ni `@radix-ui/react-popover` en `package.json`. Por `[A3]`, no se agregan dependencias externas: se crea una primitiva ligera React + Tailwind con accesibilidad por teclado y `Escape`.
- **Superficies de Markdown y Épicas existentes**:
  - `SafeMarkdownContent.tsx` (`NPF-50.1`, 279 líneas): `.npf-markdown` / `.npf-markdown--compact`, `markdown-table-wrapper`, `MermaidDiagramBlock`, `resolveSafeExternalUrl` y `SAFE_FRAGMENT_RE`.
  - **No existe una vista dedicada `EpicsView`**. Las épicas se muestran en:
    - `src/modules/stories/StoryDetailView.tsx` (líneas `303`, `497–500`).
    - `src/modules/board/BoardStoryCard.tsx` (líneas `175–183`).
    - `src/modules/changes/ChangeInspectPanel.tsx` (líneas `465–468`).
    - `src/modules/projects/ProjectOperationsDashboard.tsx` (líneas `1954–1956`, dentro de fila `<button>` `1899–1972`; títulos de historias también en filas `<button>` `2063–2081` y `2093–2129`, líneas `1942`, `2075`, `2106`).
    - Elementos `<option>` nativos en `BoardFilterToolbar.tsx:93`, `BoardView.tsx:492` y `GroupIntoStoryDialog.tsx:261` (limitación HTML: no admiten tooltips ni enlaces interactivos).
- **Puntos de tarjeta/pregunta y caché constitucional verificados**:
  - `src/modules/board/BoardStoryCard.tsx:85–90`: `handleKeyDown` actualmente no comprueba `event.target === event.currentTarget`, por lo que `Enter`/`Space` sobre un elemento interactivo hijo dispararía `onClick()` de la tarjeta padre si no se protege.
  - `src/modules/questions/QuestionInboxList.tsx:308,320` (no `QuestionsInboxView.tsx`) es el archivo que renderiza `<QuestionInteractiveCard>` con `cardProjectKey`.
  - `src/modules/projects/ProjectConstitutionView.tsx:22–25` usa `useQuery({ queryKey: ['project_constitution', projectKey] })` en lugar de `useProjectConstitutionQuery(projectKey, { category: 'ALL' })` (`['project_constitution', projectKey, { category: 'ALL', q: '' }]`), lo que rompería la deduplicación de consulta única al coexistir con `ConstitutionReferenceProvider`.
- **Compatibilidad de pruebas unitarias existentes**:
  - `src/modules/openspec/__tests__/SafeMarkdownContent.test.tsx` renderiza `<SafeMarkdownContent />` **sin** `QueryClientProvider` ni `MemoryRouter`.
  - `src/modules/questions/__tests__/QuestionInteractiveCard.test.tsx` renderiza con `MemoryRouter` pero **sin** `QueryClientProvider`.
  - Por tanto, **no** se debe invocar `useProjectConstitutionQuery` directamente dentro de `SafeMarkdownContent` ni `QuestionInteractiveCard`.
- **Rutas SPA verificadas (`src/App.tsx`)**:
  - `/projects/:projectKey/constitution`
  - `/projects/:projectKey/stories/:storyRef` (`getStoryDetailPath(projectKey, storyKey)` en `src/modules/changes/changeFormatters.ts:221`)
  - `/projects/:projectKey/changes/:ref` (`getChangeInspectPath(projectKey, { id: key, key })` en `src/modules/changes/changeFormatters.ts:202`)

## 2. Arquitectura y Flujo de Datos

```mermaid
flowchart LR
    API["GET /api/v1/projects/:key/constitution"] --> Hook["useProjectConstitutionQuery(key, {category:'ALL'})"]
    Hook --> Provider["ConstitutionReferenceProvider (React Context)"]
    Provider --> Index["buildConstitutionRuleIndex() -> Map<code, RuleEntry>"]
    Index --> Tooltip["ConstitutionRuleTooltip / ConstitutionRuleChip\n(data-container=constitution-rule-tooltip)"]
    Provider --> MD["SafeMarkdownContent\n(remarkEnrichNpfReferences AST plugin)"]
    Provider --> Inline["InlineReferenceText\n(títulos, épicas, bitácora)"]
    MD --> Tooltip
    MD --> Link["SPA <Link> KEY-N.M / KEY-N"]
    Inline --> Tooltip
    Inline --> Link
```

### 2.1. Índice y Proveedor de Contexto (`src/modules/constitution/`)
1. **`constitutionRuleIndex.ts`** (puro, sin React):
   - Tipos `ConstitutionRuleEntry`: `{ code: string; displayCode: string; categoryKey: ConstitutionPrincipleCategory | 'PROHIBITIONS'; categoryLabel: string; badgeClass: string; title: string; description: string; section?: string; }`.
   - `normalizeRuleCode(raw: string): string` (recorta espacios y corchetes, mayúsculas).
   - `buildConstitutionRuleIndex(data?: ProjectConstitutionResponse | null): ReadonlyMap<string, ConstitutionRuleEntry>`:
     - Si `!data?.has_constitution`, devuelve `EMPTY_CONSTITUTION_RULE_MAP`.
     - Recorre `data.principles ?? []`: usa `CONSTITUTION_CATEGORY_META[p.category]` (`label`, `badgeClass`), `title: p.title`, `description: p.description`, `section: p.section`.
     - Recorre `data.prohibitions ?? []`: usa `CONSTITUTION_CATEGORY_META.PROHIBITIONS`, `title: "Prohibición #" + item.index`, `description: item.text`, `section: "5. Prohibiciones Explícitas"`.
2. **`ConstitutionReferenceProvider.tsx`**:
   - Contexto `ConstitutionReferenceContext` con valor por defecto seguro `{ projectKey: undefined, hasConstitution: false, rulesByCode: EMPTY_CONSTITUTION_RULE_MAP }`.
   - Componente `ConstitutionReferenceProvider`: acepta `projectKey?: string` y `children`. Llama **una sola vez** a `useProjectConstitutionQuery(projectKey, { category: 'ALL' })` (caché deduplicada por TanStack Query). Ante `isError`, `isLoading` o `!has_constitution`, provee el mapa vacío sin lanzar ni renderizar banners de error.
   - Hook `useConstitutionReferences()`: solo lee `React.useContext` (cero dependencia obligatoria de `QueryClientProvider`).
3. **`ConstitutionRuleTooltip.tsx`**:
   - Props: `code: string`, `label?: string`, `projectKey?: string`, `rulesByCode?: ReadonlyMap<string, ConstitutionRuleEntry>`, `className?: string`.
   - Normaliza `code`; si no existe en el índice efectivo o no hay `projectKey`, renderiza un `<span>` (chip plano si es `cited_principles`, o texto `[code]` si es inline en prosa) sin tooltip ni error.
   - Cuando existe en el índice:
     - Trigger accesible: `<button type="button">` inline (con `onClick`/`onKeyDown` ejecutando `e.stopPropagation()` para no activar tarjetas padre `role="button"`, y alternancia opcional por clic táctil en móvil/touch), `aria-describedby` cuando está abierto.
     - Eventos de apertura/cierre: `onMouseEnter` / `onFocus` abren; `onMouseLeave` / `onBlur` cierran tras `120 ms` (cancelable si el puntero o foco entra al propio tooltip para poder clicar el enlace a `/projects/:projectKey/constitution`); `Escape` cierra de inmediato.
     - Contenedor flotante montado **solo cuando `isOpen === true`** vía `createPortal(..., document.body)` (sin dependencias nuevas `[A3]`): `data-container="constitution-rule-tooltip"` y `role="tooltip"` (garantiza unicidad `[A4]` y DOM liviano). El portal evita el recorte (*clipping*) por `overflow-x-auto` / `overflow-hidden` / `truncate` en `markdown-table-wrapper`, `BoardStoryCard.tsx:180` y `ProjectOperationsDashboard.tsx:1942,1951,1956,2075,2106`.
     - Contenido: cabecera (`[A4]` monospace + pill categoría `CONSTITUTION_CATEGORY_META`), título en negrita, definición real (`line-clamp-5` / scroll interno `max-h-40 overflow-y-auto`, renderizada como texto plano limpio sin Markdown anidado recursivo para evitar bucles infinitos o `QueryClient` extra; se sanean backticks/saltos de línea o se muestra texto legible con `whitespace-pre-line` — *nota*: si se usa un resumen limpio, nunca pierde contenido real ni arriesga XSS `[S1]`), y `<Link to={/projects/${encodeURIComponent(projectKey)}/constitution}>Ver en Constitución →</Link>` con `e.stopPropagation()`.
     - Posicionamiento fijo dependiente del viewport (`position: fixed; z-index: 50`, `w-80 max-w-[calc(100vw-1rem)]`) calculado con `triggerRef.current.getBoundingClientRect()`, ajustando `left` dentro de `[8, window.innerWidth - width - 8]` y ubicando el panel arriba del trigger cuando el espacio inferior no alcance (cerrándose o recalculándose en `scroll`/`resize`). Sin Popper ni dependencias nuevas (`[A3]`).

### 2.2. Motor Puro de Tokenización y Plugin Remark (`src/modules/openspec/referenceEnricher.ts`)

1. **Regex de una sola pasada (sin solapamientos ni re-procesamiento)**:
   - `escapeRegExp(str)` para escapar `projectKey`.
   - Rama 1 (regla constitucional): `\[([A-Z][A-Z0-9_-]{0,19})\]` — **siempre** validada con `rulesByCode.has(code)`! Esto descarta `[x]`, `[ ]`, `[0]`, `[TODO]`, `[DONE]`, etc.
   - Rama 2 (entidad del proyecto activo, **solo si `projectKey` válido `^[A-Z][A-Z0-9]{1,9}$`**): `(?<![A-Za-z0-9_/.-])(${escapedKey}-\d+(?:\.\d+)?)(?![A-Za-z0-9_/-]|\.\d)` — la captura opcional `(?:\.\d+)?` es codiciosa (*greedy*), por lo que `NPF-44.1` siempre se captura completo como `'change'` antes de evaluar `'story'` (`NPF-44`).
   - Casos límite verificados por tabla:

| Entrada (`projectKey = "NPF"`) | Resultado | Motivo |
| :--- | :--- | :--- |
| `[A4]` (indexado) | `rule` (`A4`) | En `rulesByCode` |
| `[x]`, `[0]`, `[Z99]` | `text` plano | No existe en `rulesByCode` |
| `NPF-44.1` | `change` (`NPF-44.1`) | `/projects/NPF/changes/NPF-44.1` |
| `NPF-44.1.` (fin de oración) | `change` (`NPF-44.1`) + `.` | Lookahead `\|\.\d` permite punto final |
| `NPF-44` | `story` (`NPF-44`) | `/projects/NPF/stories/NPF-44` |
| `(NPF-44)` / `NPF-44,` | `story` (`NPF-44`) | Delimitadores válidos |
| `NPF-E8` | `text` plano | `E` no coincide con `\d+` |
| `NPF-44.1.2` | `text` plano | Lookahead `\|\.\d` descarta sub-numeración |
| `P12NT-14` | `text` plano | No coincide con `projectKey` activo |
| `XNPF-44`, `npf-44`, `NPF-44a`, `NPF-44-foo` | `text` plano | Límites y sensibilidad a mayúsculas |
| `docs/NPF-44.md`, `NPF-44/design.md` | `text` plano | Lookbehind/lookahead excluyen `/` |

2. **Plugin `remarkEnrichNpfReferences` (cero dependencias)**:
   - Recibe `{ projectKey?: string; rulesByCode: ReadonlyMap<string, ConstitutionRuleEntry> }`.
   - Recorre `tree` recursivamente con lista negra explícita de nodos `mdast` excluidos:
     `code`, `inlineCode`, `link`, `linkReference`, `image`, `imageReference`, `definition`, `html`.
   - Como `remark-gfm` convierte checkboxes de listas en `listItem.checked` y bloques ```` ```mermaid ```` / sin etiqueta en nodos `code`, ambos quedan estructuralmente fuera del recorrido.
   - Para cada nodo `text` con coincidencias, reemplaza por un arreglo de nodos `text` y nodos custom seguros con `data.hName`:
     - Regla: `{ type: 'npfRuleRef', data: { hName: 'npf-rule-ref', hProperties: { 'data-code': code } } }`
     - Entidad: `{ type: 'npfEntityLink', data: { hName: 'npf-entity-link', hProperties: { 'data-kind': kind, 'data-key': key, href } } }`
   - **Sin `rehype-raw`** (`[S1]`). En `SafeMarkdownContent`, `components` mapea `'npf-rule-ref'` → `<ConstitutionRuleTooltip />` y `'npf-entity-link'` → `<Link to={href} onClick={(e) => e.stopPropagation()} ... />` (manteniendo intactos `a` y `resolveSafeExternalUrl` para todo enlace Markdown normal).
   - **Orden obligatorio de plugins**: `remarkPlugins={[remarkGfm, enrichPlugin]}` (en ese orden estricto) para que los autolinks GFM ya existan como nodos `link` en `mdast` antes de ejecutar `enrichPlugin` y queden excluidos estructuralmente.
   - Nota de memoización: `useMemo` en `SafeMarkdownContent` para `remarkPlugins` dependiente de `[effectiveProjectKey, effectiveRules]` evitando recomputar AST innecesariamente.
3. **`InlineReferenceText.tsx`**:
   - Usa la misma función pura `tokenizeNpfReferences(text, { projectKey, rulesByCode })` para renderizar texto plano con tooltips y `<Link>` (con `e.stopPropagation()`).
   - Si no hay `projectKey` ni `rulesByCode` con entradas, devuelve `text` directamente (`<>{text}</>`).

### 2.3. Integración por Vista y Manejo de Pruebas Existentes

| Vista / Componente | Wrapping `ConstitutionReferenceProvider` | Superficies enriquecidas |
| :--- | :--- | :--- |
| `BoardView.tsx` + `BoardStoryCard.tsx` | `BoardView` envuelve `<BoardKanbanView>` con `projectKey` | `BoardStoryCard`: `story.title`, `story.epic.title` vía `InlineReferenceText` (`stopPropagation` en triggers/links). **Guardia de teclado (`BoardStoryCard.tsx:85–90`)**: añadir `if (event.target !== event.currentTarget) return;` en `handleKeyDown` para que `Enter`/`Space` sobre un tooltip o auto-enlace no navegue a la historia padre. |
| `StoryDetailView.tsx` + `StoryTaskReadOnlyList.tsx` + `StoryActivityTimeline.tsx` + `OpenSpecArtifactReadOnlyViewer.tsx` | `StoryDetailView` envuelve toda la vista con `effectiveProjectKey` | `epic` pill (`497–500`), `title`, `description`, `acceptance_criteria`, `tasks` (`title` y `description`), `artifacts`, y `logs[].content` en `StoryActivityTimeline`. |
| `ChangeInspectView.tsx` + `ChangeInspectPanel.tsx` | `ChangeInspectView` envuelve `<ChangeInspectPanel>` con `projectKey` | Chips `cited_principles` (`ConstitutionRuleChip` / `ConstitutionRuleTooltip`), `epic_title`, `proposal.md`, `design.md`, `specs/`, `tasks.md` y preview inline. |
| `ProjectOperationsDashboard.tsx` | Envuelve vista con `projectKey` | Convertir las 3 filas `<button type="button">` (`1899–1972`, `2063–2081`, `2093–2129`) en `<div role="button" tabIndex={0}>` (evitando `<button>`/`<a>` anidados inválidos en HTML5) con `onKeyDown` que verifique `event.target === event.currentTarget` antes de ejecutar `navigateToStory(st.key)`. Enriquecer `st.title` (`1942`, `2075`, `2106`) y `st.epic.title` (`1954–1956`) vía `InlineReferenceText`. |
| `QuestionInboxList.tsx` + `QuestionInteractiveCard.tsx` | `QuestionInboxList.tsx:308,320` envuelve cada `<QuestionInteractiveCard>` con `<ConstitutionReferenceProvider projectKey={cardProjectKey ?? undefined}>` (reutilizable tanto en `/questions` como embebido en `StoryDetailView`) | `question.context` (`SafeMarkdownContent`, `density="compact"`). |
| `ConstitutionView.tsx` + `ProjectConstitutionView.tsx` | `ConstitutionView` y `ProjectConstitutionView` envuelven con `projectKey` | Referencias cruzadas `[S1]`, `[S2]`, `NPF-47.1` en `SafeMarkdownContent`. Migrar `ProjectConstitutionView.tsx:22–25` desde `useQuery({ queryKey: ['project_constitution', projectKey] })` a `useProjectConstitutionQuery(projectKey, { category: 'ALL' })` para compartir exactamente la misma `queryKey` deduplicada con `ConstitutionReferenceProvider`. |

- **Nota de pruebas existentes**: `BoardView.test.tsx`, `StoryDetailView.test.tsx`, `ChangeInspectView.test.tsx`, `ProjectOperationsDashboard.test.tsx` y `QuestionsInboxView.test.tsx` pueden usar mocks estrictos de `projectsService` / `apiClient`. En la implementación se verificará la suite completa para añadir mocks neutros (`has_constitution: false`) donde corresponda, manteniendo intactos los tests sin `QueryClientProvider`.

## 3. Alineación Visual Google Stitch (`[A4]`) y Divergencias Declaradas

- **Proyecto canónico**: `17060361252442863318` (`np-factory`, `DESIGN_V2 / REMIX`).
- **Pantallas inspeccionadas en solo lectura**:
  1. `node_11982215584617131856` (`Detalle de Historia (OD-14) - OD`).
  2. `node_1952141778839719652` (`Inspección de Change (OD-14.1) - OD`): referencia visual de chips de principios (`bg-indigo-50 text-indigo-700 border-indigo-200 font-mono`) enlazables a Constitución.
  3. `node_11192088549311678533` (`Inspección de Change (OD-14.2) - OD`).
  4. `node_e87a37a23ec740b99cab3d42ee969ed0` (`Tablero Kanban de Historias Transversales - OD`).
- **Nuevo `data-container` único (`kebab-case`)**: `constitution-rule-tooltip` (en `src/modules/constitution/ConstitutionRuleTooltip.tsx`, montado solo mientras está abierto).
- **Divergencias `[A4](d)` a registrar en `npf-doc-technical-design/docs/05-frontend-web.md`**:
  1. Sin edición remota HTML en Stitch `DESIGN_V2 / REMIX`.
  2. El tooltip flotante (`constitution-rule-tooltip`) usa Tailwind `slate-*`/`indigo-*` y `lucide-react` sin añadir `@radix-ui/react-tooltip` (`[A3]`).
  3. Auto-enlaces web `KEY-N.M`/`KEY-N` con estilo consistente con enlaces de `SafeMarkdownContent` (`text-indigo-600 underline underline-offset-2`).
  4. No existe una pantalla `EpicsView` dedicada; los tooltips/auto-enlaces de épicas se integran en las vistas existentes.

## 4. Seguridad, Fuentes de Verdad y Versionado

- **Solo lectura sobre disco/API (`[D3]`)**: cero endpoints nuevos, cero escrituras en BD o `<repo>/openspec/`.
- **Seguridad XSS (`[S1]`)**: sin `dangerouslySetInnerHTML`, sin `rehype-raw`; `resolveSafeExternalUrl` intacto para URLs externas y `encodeURIComponent` en todos los `<Link>` internos.
- **SemVer (`[Q5]`, `[Q4]`)**: incremento `MINOR` **`0.18.0 -> 0.19.0`** en:
  - `npf-web-core-manager/package.json`
  - `npf-web-core-manager/package-lock.json` (raíz y `packages[""]`)
  - `npf-web-core-manager/src/version.ts` (`APP_VERSION = '0.19.0'`)
  - `npf-doc-technical-design/docs/01-arquitectura.md:33` (`0.19.0`)
- **Documentación viva (`[A4]`)**: actualizar `npf-doc-technical-design/docs/05-frontend-web.md` (§3.5, §3.8, §4 y §5.2 registrando `constitution-rule-tooltip`).
