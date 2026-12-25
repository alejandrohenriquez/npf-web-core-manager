## ADDED Requirements

### Requirement: Tarjeta settings-stitch-repositories-card para aplicaciones web
Dentro de `/projects/:projectKey/settings`, la vista SHALL renderizar la sección `#sec-stitch` con `data-container="settings-stitch-repositories-card"` (alineado a Stitch `node_8547544683912100036` y `node_3813525605763018188`) listando repositorios `WEB` (y cualquier repo con `stitch_project_id`), con edición inline, vista previa, `Abrir`, `Copiar`, `Guardar`/`Vincular` y `Desvincular`, preservando `projects.stitch_project_url` legado en `settings-general-card` (`[A4]`, `[S1]`, `[S2]`, `[S3]`).

#### Scenario: Listado y gestión independiente de múltiples aplicaciones web
- **GIVEN** un `OWNER` abre `/projects/NPF/settings` en un proyecto `ACTIVE` con `npf-web-admin` (vinculado), `npf-web-portal` (`WEB`, sin vincular) y `npf-svc-core-manager` (`SERVICE`, sin vincular)
- **WHEN** se carga `GET /api/v1/projects/NPF/repositories`
- **THEN** `settings-stitch-repositories-card` lista `npf-web-admin` y `npf-web-portal` (omitiendo `npf-svc-core-manager`) mostrando `"1 de 2 apps WEB vinculadas"`
- **AND** permite guardar `stitch_project_id` en `npf-web-portal` vía `PATCH /api/v1/projects/NPF/repositories/npf-web-portal`, abrir el enlace seguro (`rel="noopener noreferrer"`) sin colisionar con `"Abrir en Stitch"` del campo legado `#proj-stitch`, copiar el ID y desvincular enviando `{ stitch_project_id: null }`

#### Scenario: Preservación de projects.stitch_project_url legado y estados UI
- **GIVEN** el proyecto posee `stitch_project_url` legado en `settings-general-card`
- **WHEN** se renderiza `settings-stitch-repositories-card`
- **THEN** el campo `#proj-stitch` en `settings-general-card` permanece intacto y el pie de `settings-stitch-repositories-card` documenta que es solo compatibilidad legado (`[S3]`)
- **AND** si la consulta de repositorios carga, falla o devuelve 0 repositorios web/UI, se muestran los estados `loading`, `error` con `Reintentar` o `empty` con enlace a `/projects/NPF/repositories`

#### Scenario: Bloqueo fail-closed para roles no-OWNER y proyectos ARCHIVED
- **GIVEN** el usuario tiene rol distinto de `OWNER` (sin `is_system_admin`), o `GET /api/v1/users/me` está cargando/en error, o el proyecto tiene `status === 'ARCHIVED'`
- **WHEN** visualiza `settings-stitch-repositories-card`
- **THEN** los campos de entrada y los botones `Guardar`/`Vincular`/`Desvincular` están deshabilitados y no se emiten peticiones `PATCH`
