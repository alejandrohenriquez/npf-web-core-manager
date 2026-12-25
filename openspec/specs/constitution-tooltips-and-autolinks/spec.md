# constitution-tooltips-and-autolinks Specification

## Purpose

TBD - created by archiving change constitution-rule-tooltips-and-entity-autolinks. Update Purpose after archive.

## Requirements

### Requirement: Índice reactivo de Constitución sin dependencias ni regresiones sin Provider
La aplicación SHALL exponer `ConstitutionReferenceProvider` reutilizando `useProjectConstitutionQuery(projectKey, { category: 'ALL' })` y `CONSTITUTION_CATEGORY_META` para indexar principios (`principles[]`) y prohibiciones (`prohibitions[]`) con una única consulta deduplicada por proyecto, degradando silenciosamente cuando falte `QueryClientProvider` o `has_constitution` sea `false` (`[A1]`, `[A3]`).

#### Scenario: Indexación de principios y prohibiciones desde GET /constitution
- **GIVEN** `GET /api/v1/projects/NPF/constitution` devuelve `has_constitution: true` con `principles` (`D1`..`Q5`) y `prohibitions` (`P1`..`P8`)
- **WHEN** `ConstitutionReferenceProvider` envuelve una vista con `projectKey="NPF"`
- **THEN** el índice resuelve `[A4]`, `A4`, `[S5]`, `[D1]` y `[P1]` devolviendo código, categoría localizada, título, definición real y ruta `/projects/NPF/constitution`
- **AND** múltiples tarjetas hijas dentro de la misma vista comparten la caché de TanStack Query sin disparar peticiones duplicadas

#### Scenario: Renderizado seguro sin Constitución o sin QueryClientProvider
- **GIVEN** un proyecto con `has_constitution: false`, un error de red en `/constitution` o un componente aislado sin `ConstitutionReferenceProvider`
- **WHEN** se renderiza una referencia constitucional o una clave de entidad
- **THEN** no se lanzan excepciones ni se muestra un banner de error bloqueante
- **AND** las referencias constitucionales degradan a texto plano o chip sin tooltip

### Requirement: Tooltip constitucional interactivo y accesible (`constitution-rule-tooltip`)
`ConstitutionRuleTooltip` SHALL mostrar `data-container="constitution-rule-tooltip"` únicamente mientras esté abierto por hover o foco por teclado, exhibiendo código, categoría, título, definición real y enlace SPA a `/projects/:projectKey/constitution`, con cierre por `Escape` y sin interceptar la navegación de tarjetas clicables (`[A4]`, `[D1]`).

#### Scenario: Apertura por hover y foco por teclado con enlace a Constitución
- **GIVEN** una referencia `[A4]` o un chip `cited_principles` `"A4"` dentro de `NPF` con Constitución indexada
- **WHEN** el usuario posa el puntero o enfoca el trigger por teclado
- **THEN** se renderiza `[data-container="constitution-rule-tooltip"]` (`role="tooltip"`) con el código `[A4]`, la categoría `Arquitectura [A]`, el título, la definición real indexada y un enlace a `/projects/NPF/constitution`
- **AND** al presionar `Escape` o retirar el puntero/foco (tras un retardo breve que permite clicar el enlace), el tooltip se desmonta

#### Scenario: Degradación de chip cited_principles desconocido o sin Constitución
- **GIVEN** `ChangeInspectPanel` recibe `cited_principles: ["A4", "X99"]`
- **WHEN** `"A4"` existe en el índice y `"X99"` no existe (o el proyecto no tiene Constitución)
- **THEN** `"A4"` despliega `constitution-rule-tooltip` al hacer hover/focus mientras `"X99"` se renderiza como chip plano informativo sin tooltip ni error

### Requirement: Cobertura transversal en Épicas, Historias, Changes, Bitácora y Cockpit
La aplicación SHALL aplicar tooltips constitucionales y auto-enlaces `KEY-N`/`KEY-N.M` en las superficies de épicas (`StoryDetailView`, `BoardStoryCard`, `ChangeInspectPanel`, `ProjectOperationsDashboard`), historias (descripción, criterios, título, tarjeta y bitácora), changes (`cited_principles`, `proposal`, `specs`, `design`, `tasks`) y preguntas (`QuestionInteractiveCard`), preservando los clics propios de tarjetas `role="button"`.

#### Scenario: Referencias en tarjeta Kanban sin activar navegación de la tarjeta padre
- **GIVEN** una `BoardStoryCard` (`story-card`) de `NPF-51` cuyo título o épica contiene `[A4]` y `NPF-44.1`
- **WHEN** el usuario enfoca `[A4]` o hace clic en el enlace `NPF-44.1`
- **THEN** `[A4]` muestra `constitution-rule-tooltip` y `NPF-44.1` navega a `/projects/NPF/changes/NPF-44.1`
- **AND** la propagación del evento se detiene para no abrir `/projects/NPF/stories/NPF-51`

#### Scenario: Referencias en bitácora de historia, tareas y épica de ChangeInspectPanel
- **GIVEN** `StoryDetailView` muestra una entrada de bitácora (`StoryActivityTimeline`) con `"Aplica [S5] según NPF-40.1"` y `ChangeInspectPanel` muestra `cited_principles: ["D3", "A4"]` y una épica con `[D1]`
- **WHEN** el usuario visualiza ambas pantallas
- **THEN** `[S5]`, `[D3]`, `[A4]` y `[D1]` muestran tooltips con sus definiciones reales y `NPF-40.1` enlaza a `/projects/NPF/changes/NPF-40.1`
- **AND** los `<option>` nativos de `<select>` permanecen como texto plano (limitación HTML estándar)

### Requirement: Versionado SemVer `0.19.0`, documentación viva y verificación automatizada
El Change SHALL incrementar `npf-web-core-manager` de `0.18.0` a `0.19.0` (`MINOR`, `[Q5]`, `[Q4]`) en `package.json`, `package-lock.json` y `src/version.ts`, actualizar `npf-doc-technical-design` y cubrir tooltips, auto-enlaces, exclusiones y degradación con pruebas Vitest y `npm run build` (`[Q3]`, `[A4]`).

#### Scenario: Coherencia de versión, documentación y suite de calidad
- **GIVEN** los artefactos e implementación completados para `NPF-51.1`
- **WHEN** se ejecutan las verificaciones previas al archivo
- **THEN** `package.json`, `package-lock.json` (raíz y `packages[""]`), `src/version.ts` (`APP_VERSION`) y `npf-doc-technical-design/docs/01-arquitectura.md:33` declaran `0.19.0`
- **AND** `npf-doc-technical-design/docs/05-frontend-web.md` (§3.5, §3.8, §4 y §5.2) registra `constitution-rule-tooltip` y los nuevos módulos, y pasan Vitest y `npm run build` (`tsc && vite build`)
