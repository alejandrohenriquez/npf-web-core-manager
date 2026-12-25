## REMOVED Requirements

### Requirement: Artifact Review RBAC, Archived Lock, and Safe Mermaid Fallback
**Reason**: Reemplaza la restricción histórica de renderizar bloques Mermaid solo como texto fuente sin dependencia runtime `mermaid` por renderizado visual SVG diferido y seguro (`securityLevel: "strict"` + `DOMPurify`) con fallback no bloqueante (`NPF-50.1`, `[S1]`, `[A4]`).
**Migration**: Usar el requisito `Artifact Review RBAC, Archived Lock, and Visual Mermaid SVG Rendering`.

## ADDED Requirements

### Requirement: Artifact Review RBAC, Archived Lock, and Visual Mermaid SVG Rendering
Artifact review mutations SHALL be enabled ONLY when `project.status !== 'ARCHIVED'` and the user holds `ARCHITECT`, `OWNER`, or `is_system_admin`, evaluated *fail-closed* via `useUserProfileQuery()` (`[S2]`). Mermaid blocks SHALL render lazily as sanitized SVG via `mermaid` (`securityLevel: "strict"`) and `DOMPurify` inside `mermaid-diagram-block` with `Diagrama | Código` toggle and `Copiar`, falling back to `mermaid-source-block` on error (`[S1]`, `[A4]`).

#### Scenario: Viewer, Developer, profile error, or archived project cannot review artifacts
- **GIVEN** the user holds role `VIEWER` or `DEVELOPER`, or the user profile query failed, or the project status is `ARCHIVED`
- **WHEN** `ChangeInspectView` or `OpenSpecArtifactReadOnlyViewer` renders
- **THEN** a read-only explanation banner (`change-inspect-readonly-banner`) is displayed and `Validar y aprobar` / `Solicitar cambios` controls are disabled with explanatory text
- **AND** no review HTTP mutation is dispatched

#### Scenario: Mermaid code blocks rendered as sanitized SVG with source toggle and fallback
- **GIVEN** an artifact Markdown contains a tagged or untagged Mermaid diagram block
- **WHEN** the artifact panel renders in `Vista` mode
- **THEN** `SafeMarkdownContent` displays `[data-container="mermaid-diagram-block"]` with the lazily rendered sanitized SVG (`securityLevel: "strict"`), `Diagrama | Código` toggle, and `Copiar` button
- **AND** toggling `Código` or encountering a syntax/render error displays `[data-container="mermaid-source-block"]` (with a non-blocking `role="alert"` warning on error) without breaking the rest of the artifact
