## REMOVED Requirements

### Requirement: Tarjeta de historia (`story-card`) enriquecida y apertura de detalle
**Reason**: Se reemplaza la apertura de `StoryDetailSheet` por navegación directa a la ruta dedicada `/projects/:projectKey/stories/:storyRef` (`NPF-49.1`).
**Migration**: Reemplazado por `Tarjeta de historia (story-card) enriquecida y navegación a detalle`.

## ADDED Requirements

### Requirement: Tarjeta de historia (`story-card`) enriquecida y navegación a detalle
`BoardStoryCard` (`data-container="story-card"`) SHALL alinear su contenido con Stitch `node_e87a37a23ec740b99cab3d42ee969ed0` y `05-frontend-web.md` §3.3, navegando a la ruta dedicada `/projects/:projectKey/stories/:storyRef` mediante clic o teclado sin abrir `StoryDetailSheet` (`[A4]`).

#### Scenario: Renderizado de metadatos, referencias, preguntas y mini-carriles de changes
- **GIVEN** una historia `NPF-30` con `priority="HIGH"`, `external_refs=["HU-030","RF-014","STITCH:node_e87a37a23ec740b99cab3d42ee969ed0","EXTRA-4"]`, `open_questions_count=2`, `pending_dependencies_count=1`, `tasks_completed=4`, `tasks_total=8`, `progress_pct=50` y dos `changes` (`npf-svc-core-manager` en `ARCHIVED` `4/4`, `npf-web-core-manager` en `APPLYING` `0/4`)
- **WHEN** `BoardStoryCard` se renderiza en su columna
- **THEN** muestra la clave `NPF-30`, el badge de prioridad `P1 · HIGH`, hasta 3 chips de `external_refs` más el badge `+1` (con todas las referencias en tooltip), el indicador de dependencia pendiente (`1`), el badge textual `2 preguntas abiertas`, el título (truncado a 2 líneas), la épica si existe, un mini-carril por cada change mostrando nombre de repositorio, badge de fase y `tasks_completed/tasks_total`, y la barra agregada de tareas `4/8 · 50%`

#### Scenario: Historia sin tareas estimadas o con change cancelado
- **GIVEN** una historia con `tasks_total === 0` o con un change en fase `CANCELLED`
- **WHEN** se renderiza `BoardStoryCard`
- **THEN** un change `CANCELLED` se muestra visualmente atenuado (`Cancelado`) y no se suma al conteo de changes activos
- **AND** cuando `tasks_total === 0`, la tarjeta muestra `0/0` sin dividir por cero ni renderizar una barra de progreso engañosa

#### Scenario: Navegación accesible a la ruta dedicada de Detalle de Historia
- **GIVEN** una tarjeta `story-card` visible en el tablero de `NPF` para la historia `NPF-49`
- **WHEN** el usuario hace clic o presiona `Enter`/`Espacio` sobre ella
- **THEN** la aplicación navega a `/projects/NPF/stories/NPF-49` (`StoryDetailView`)
- **AND** no se monta ningún drawer lateral `StoryDetailSheet` dentro de `BoardView`
