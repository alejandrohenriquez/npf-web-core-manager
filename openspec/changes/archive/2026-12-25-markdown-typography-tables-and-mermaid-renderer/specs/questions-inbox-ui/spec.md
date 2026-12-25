## MODIFIED Requirements

### Requirement: Tarjeta `question-card` con claves legibles, autoría y recomendaciones
Cada `question-card` SHALL mostrar `project_key`, `story_key`, `change_key` y `repository_name` enlazados a rutas SPA URL-encoded (incluyendo `/projects/:key/stories/:story`), `phase`, badge `Bloqueante`, estado, `asked_by`, fecha, contexto vía `SafeMarkdownContent` (con modo compacto y Mermaid SVG seguro `[S1]`) y respuesta con etiquetas resueltas, `answered_by` y `answered_at` (`[D1]`, `[D2]`, `[A4]`).

#### Scenario: Renderizado de pregunta OPEN con jerarquía completa y opción recomendada
- **GIVEN** una pregunta `OPEN` con `project_key: "NPF"`, `story_key: "NPF-49"`, `change_key: "NPF-49.1"`, `repository_name: "npf-web-core-manager"`, `phase: "DESIGN"`, `is_blocking: true`, `asked_by: "ANTIGRAVITY"` y una opción con `is_recommended: true`
- **WHEN** se renderiza `question-card`
- **THEN** muestra enlaces hacia `/projects/NPF`, `/projects/NPF/stories/NPF-49`, `/projects/NPF/changes/NPF-49.1` y `/projects/NPF/repositories/npf-web-core-manager`
- **AND** muestra `DESIGN`, el badge `Bloqueante`, `OPEN` y la autoría `ANTIGRAVITY`
- **AND** la opción recomendada exhibe el badge exacto `Recomendado por Antigravity` y aparece preseleccionada en `SINGLE_SELECT` / `MULTI_SELECT`

#### Scenario: Contexto Markdown con bloque Mermaid renderizado de forma segura
- **GIVEN** una pregunta contiene en `context` un bloque Mermaid etiquetado o sin etiqueta
- **WHEN** se renderiza `question-card`
- **THEN** delega el renderizado a `SafeMarkdownContent` mostrando `[data-container="mermaid-diagram-block"]` con SVG sanitizado (`securityLevel: "strict"`), conmutador `Diagrama | Código` y botón `Copiar`
- **AND** al cambiar a `Código` o ante un error de sintaxis muestra `[data-container="mermaid-source-block"]` (con aviso inline `role="alert"` si falla) sin ejecutar código arbitrario (`[S1]`)
