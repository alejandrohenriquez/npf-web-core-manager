# project-contextual-navigation-ui Specification

## Purpose

TBD - created by archiving change npf-web-core-manager-npf-34-1. Update Purpose after archive.

## Requirements

### Requirement: Exclusión explícita de /projects/new en Header
El componente `Header` (`src/components/layout/Header.tsx`) SHALL excluir explícitamente `'new'` (comparación *case-insensitive*) del resultado de `useMatch('/projects/:projectKey')` y `useMatch('/projects/:projectKey/*')` para alinear su comportamiento con la ruta estática `/projects/new` (`ProjectWizardView`).

#### Scenario: Wizard /projects/new no expone campana ni enlaces de proyecto ni consulta notificaciones
- **GIVEN** un usuario administrador autenticado navega a `/projects/new` (o `/projects/NEW`)
- **WHEN** se renderiza `Header`
- **THEN** `app-notifications-link` **no** se renderiza en el DOM (ningún enlace apunta a `/projects/new/notifications`)
- **AND** no se renderiza `app-project-switcher` ni enlaces contextuales de proyecto (`Cockpit`, `Kanban`, `Changes`, `Repositorios`, `Constitución`, `Configuración`)
- **AND** no se ejecuta ninguna petición HTTP hacia `/api/v1/projects/new/notifications` ni `/api/v1/projects/NEW/notifications`

### Requirement: Navegación contextual unificada de proyecto y selector rápido
Cuando `activeProjectKey` es un proyecto válido (`!== 'new'`, *case-insensitive*) y `!hideNavigation`, `Header` SHALL exponer navegación contextual unificada y selector rápido de proyecto (`app-project-switcher`) con carga perezosa.

#### Scenario: Enlaces contextuales activos en desktop dentro de /projects/:projectKey/*
- **GIVEN** un usuario autenticado navega a `/projects/NPF/kanban`
- **WHEN** se renderiza `Header`
- **THEN** `app-project-switcher` muestra `NPF` y `app-project-nav` expone enlaces activos hacia `Cockpit` (`/projects/NPF`), `Kanban` (`/projects/NPF/kanban` con `aria-current="page"`), `Changes` (`/projects/NPF/changes`), `Repositorios` (`/projects/NPF/repositories`), `Constitución` (`/projects/NPF/constitution`) y `Configuración` (`/projects/NPF/settings`), además de `app-notifications-link` hacia `/projects/NPF/notifications`
- **AND** todas las claves en las URLs generadas pasan por `encodeURIComponent`

#### Scenario: Selector rápido de proyecto carga lista bajo demanda y no afecta rutas globales
- **GIVEN** el usuario se encuentra en `/` o navega a `/profile`
- **WHEN** se renderiza `Header`
- **THEN** no se ejecuta ninguna llamada a `GET /api/v1/projects?limit=200` ni a `/notifications`
- **GIVEN** el usuario se encuentra en `/projects/NPF`
- **WHEN** hace clic en `app-project-switcher` para abrir el desplegable
- **THEN** consulta `GET /api/v1/projects?limit=200`, renderiza `app-project-switcher-menu` con los proyectos disponibles y `Ver todos los proyectos` (`/`), y al seleccionar otro proyecto (p. ej. `P12NT`) navega a `/projects/P12NT` y cierra el menú

#### Scenario: Cierre accesible del selector rápido
- **GIVEN** `app-project-switcher-menu` está abierto
- **WHEN** el usuario presiona `Escape` o hace clic fuera del contenedor
- **THEN** el menú se cierra y `aria-expanded` retorna a `"false"`

### Requirement: Badge de notificaciones no leídas en Header
En contexto de proyecto válido (`activeProjectKey` definido y `!hideNavigation`), `app-notifications-link` SHALL consultar `GET /api/v1/projects/{project_ref}/notifications?limit=1` reutilizando la familia de query keys `['notifications', activeProjectKey, 'unread-badge']` para mostrar el contador global `counts.unread`.

#### Scenario: Renderizado de contador numérico y tope 99+
- **GIVEN** `GET /api/v1/projects/NPF/notifications?limit=1` responde con `counts.unread: 5`
- **WHEN** se renderiza `app-notifications-link`
- **THEN** muestra `app-notifications-badge` con el texto `5` y un `aria-label` accesible que informa las notificaciones no leídas
- **AND** si `counts.unread` es `142`, el badge muestra `99+`
- **AND** si `counts.unread` es `0`, `app-notifications-badge` no se renderiza

#### Scenario: Invalidación compartida y degradación silenciosa ante error
- **GIVEN** se dispara una mutación de lectura (`PATCH /notifications/{id}/read`, `POST /notifications/read-all`) o un evento SSE `notification.created` / `stream.reset`
- **WHEN** TanStack Query invalida `['notifications', 'NPF']` o `['notifications']`
- **THEN** la consulta `['notifications', 'NPF', 'unread-badge']` se refetchea y actualiza el badge
- **AND** si el endpoint devuelve error (`403`, `500` o red) o un payload sin `counts.unread` numérico, `Header` omite el badge en silencio sin romper el shell ni exponer detalles de error (`[S1]`)

### Requirement: Menú móvil colapsable responsive
En viewports móviles (`< md`), `Header` SHALL ocultar las barras de navegación extendidas y ofrecer `app-mobile-menu-button` que despliega condicionalmente `app-mobile-nav-drawer` (fiel a `node_2259157216580984441`).

#### Scenario: Apertura, navegación y cierre del menú móvil sin enlaces duplicados en reposo
- **GIVEN** el usuario se encuentra en `/projects/NPF` con `app-mobile-nav-drawer` cerrado (`aria-expanded="false"`)
- **WHEN** se inspecciona el DOM
- **THEN** `app-mobile-nav-drawer` no está montado (evitando enlaces duplicados en el DOM para herramientas de accesibilidad y pruebas)
- **WHEN** el usuario pulsa `app-mobile-menu-button`
- **THEN** se monta `app-mobile-nav-drawer` con `Dashboard`, `Bandeja de Preguntas`, `Usuarios` (solo `is_system_admin`), los 7 enlaces contextuales del proyecto (`Cockpit`, `Kanban`, `Changes`, `Repositorios`, `Constitución`, `Notificaciones` con badge si `unread > 0`, `Configuración`), estado del backend y accesos de perfil / cierre de sesión
- **AND** al navegar a otra ruta o pulsar `Escape`, el menú se cierra automáticamente
