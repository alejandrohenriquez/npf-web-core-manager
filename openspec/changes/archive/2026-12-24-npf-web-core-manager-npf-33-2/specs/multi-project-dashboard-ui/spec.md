## MODIFIED Requirements

### Requirement: Control de acceso RBAC para creación de proyectos
En concordancia con `POST /api/v1/projects/bootstrap` (`[S2]`), la creación de proyectos desde el dashboard SHALL restringirse a usuarios con `is_system_admin === true`. Los botones `"Nuevo Proyecto"` y `"Registrar Nuevo Proyecto"` en `/` SHALL navegar a la ruta dedicada protegida `/projects/new` (`RequireAuth` + guarda `is_system_admin === true`), que renderiza el Wizard guiado de 4 pasos (`wizard-view`, `node_10119040237177992449`) en reemplazo de `new-project-dialog`.

#### Scenario: Usuario administrador ve y usa las acciones de creación
- **GIVEN** el usuario autenticado tiene `is_system_admin: true`
- **WHEN** accede a `/` y activa `"Nuevo Proyecto"` en `dashboard-header` o la tarjeta punteada `"Registrar Nuevo Proyecto"` al final de `dashboard-projects-grid`
- **THEN** navega a la ruta protegida `/projects/new`, donde se renderiza el Wizard guiado de 4 pasos (`wizard-view`) que ejecuta `POST /api/v1/projects/bootstrap` e invalida las queries `['projects']` y `['projects_summary']` al completarse con `201 Created`

#### Scenario: Usuario no administrador no ve acciones de creación
- **GIVEN** el usuario autenticado tiene `is_system_admin: false`
- **WHEN** accede a `/`
- **THEN** no se renderiza el botón `"Nuevo Proyecto"` ni la tarjeta `"Registrar Nuevo Proyecto"`

#### Scenario: Error de validación o conflicto en new-project-dialog
- **GIVEN** un administrador envía el formulario del Wizard en `/projects/new` (`wizard-view`, que reemplaza a `new-project-dialog`)
- **WHEN** `POST /api/v1/projects/bootstrap` responde `409 PROJECT_ALREADY_EXISTS`, `422 VALIDATION_ERROR`, `403 FORBIDDEN` o `503 SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED`
- **THEN** el asistente permanece en `/projects/new` conservando los valores ingresados y muestra `wizard-error-banner` sanitizado sin exponer trazas ni secretos (`[S1]`)
