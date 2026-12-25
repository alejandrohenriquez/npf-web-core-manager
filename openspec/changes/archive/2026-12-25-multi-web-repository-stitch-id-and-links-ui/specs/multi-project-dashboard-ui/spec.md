## MODIFIED Requirements

### Requirement: Tarjeta ProjectDashboardCard enriquecida y modos de proyecto
Cada elemento de `dashboard-projects-grid` SHALL renderizarse con `ProjectDashboardCard` (`data-container="project-card"`) utilizando exclusivamente campos reales de `ProjectResponse` (`[D1]`, `[A3]`, `[A4]`, `[S1]`), incluyendo enlaces Stitch seguros derivados únicamente de `project.stitch_repositories`.

#### Scenario: Proyecto activo con historias y tareas estimadas
- **GIVEN** un proyecto `ACTIVE` con `repositories_count: 4`, `synced_repositories_count: 4`, `stories_completed_count: 12`, `stories_total_count: 16`, `progress_pct: 75`, `openspec_version: "2.4.1"`, `is_openspec_outdated: false`, `ungrouped_changes_count: 2` y `open_questions_count: 1`
- **WHEN** se renderiza su tarjeta `project-card`
- **THEN** muestra clave, badge `ACTIVE`, `workspace_path`, `4 repositorios`, badge de `1` pregunta enlazado a `/questions?project=<KEY>`, enlace de configuración hacia `/projects/<KEY>/settings`, `12 / 16 (75%)` con barra de progreso al `75%` y desglose real (`12 completadas · 4 en curso/pendientes`)
- **AND** muestra el indicador OpenSpec `v2.4.1 · al día` y las acciones de navegación `Cockpit` (`/projects/<KEY>`), `Kanban` (`/projects/<KEY>/kanban`) y `Changes` (`/projects/<KEY>/changes`)

#### Scenario: Proyecto con versión OpenSpec desactualizada o ausente
- **GIVEN** un proyecto tiene `openspec_version: "2.3.0"` e `is_openspec_outdated: true`
- **WHEN** se renderiza `project-card`
- **THEN** muestra `v2.3.0 · desactualizado` en estilo de advertencia ámbar
- **AND** si otro proyecto tiene `openspec_version: null`, muestra `Sin versión detectada` sin marcarlo como desactualizado

#### Scenario: Estado inicial "Organizar Historias" cuando stories_total_count es 0
- **GIVEN** un proyecto tiene `stories_total_count: 0` y `ungrouped_changes_count: 14`
- **WHEN** se renderiza `project-card`
- **THEN** muestra el texto *"Sin historias definidas"* junto a *"14 changes en historial"*
- **AND** renderiza la acción `Organizar Historias` enlazada a `/projects/<KEY>/changes`

#### Scenario: Proyecto con historias existentes pero sin tareas estimadas
- **GIVEN** un proyecto tiene `stories_total_count: 3`, `stories_completed_count: 0` y `progress_pct: null`
- **WHEN** se renderiza `project-card`
- **THEN** muestra `0 / 3` y el estado *"Sin tareas estimadas"* con la barra en `0%`
- **AND** no muestra la pantalla inicial *"Organizar Historias"*

#### Scenario: Proyecto ARCHIVED en modo solo lectura
- **GIVEN** un proyecto tiene `status: "ARCHIVED"` y `workspace_path: null`
- **WHEN** se renderiza `project-card`
- **THEN** muestra el badge `ARCHIVED` acompañado de la etiqueta `Solo lectura` con estilo visual atenuado distinto de `ACTIVE`
- **AND** muestra *"Workspace desvinculado"* en lugar de una ruta vacía
- **AND** conserva disponibles los enlaces de lectura hacia `Cockpit`, `Kanban`, `Changes` y `Configuración`

#### Scenario: Ausencia de enlaces externos no respaldados por ProjectResponse
- **GIVEN** `ProjectResponse` no incluye `github_org` ni entradas válidas en `stitch_repositories`
- **WHEN** se renderiza la grilla de proyectos
- **THEN** `project-card` no renderiza enlaces externos simulados a GitHub o Stitch ni dispara peticiones adicionales a `/projects/:projectKey/settings`

#### Scenario: Enlaces Stitch reales desde stitch_repositories y ausencia de enlaces mock
- **GIVEN** `ProjectResponse` incluye `stitch_repositories` con `p12nt-web-admin` y `p12nt-web-portal` y URLs canónicas HTTPS
- **WHEN** se renderiza `project-card`
- **THEN** muestra chips de enlace seguro (`target="_blank" rel="noopener noreferrer"`) únicamente para cada entrada válida de `stitch_repositories` (identificando el repositorio en `title`/`aria-label`)
- **AND** cuando una entrada contiene una URL insegura (ej. `javascript:...`), no renderiza ningún enlace `<a href>` hacia dicha URL
