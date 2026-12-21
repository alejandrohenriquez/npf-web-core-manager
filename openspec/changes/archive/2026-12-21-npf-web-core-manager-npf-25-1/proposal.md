# Proposal

> **Historia padre**: `NPF-25` (`NPF-E6` — Canal de Notificaciones por Telegram)
> **Change**: `NPF-25.1` (`npf-web-core-manager`)
> **Dependencias cerradas**: `NPF-22` / `NPF-22.1` (`ARCHIVED` — `npf-svc-core-manager`: columnas `telegram_*` en `project_settings`, cifrado `Fernet` y endpoint `POST /api/v1/projects/{project_ref}/settings/test-telegram`)
> **Proyecto Stitch canónico (`[A4]`)**: `projects/17060361252442863318` (`np-factory`)
> **Pantalla Stitch de referencia**: `node_3813525605763018188` (*Configuración del Proyecto - OD*)
> **Referencias de diseño**: `npf-doc-technical-design/docs/05-frontend-web.md` (§3.8, §5), `npf-doc-technical-design/docs/03-backend-api.md` (§4.11), contratos vivos en `npf-svc-core-manager/app/{api,schemas,services,domain}.py` y decisión `c192cef0-2b6d-4f65-bdb0-428d5b0b7239` (`defer_to_settings_story`) registrada en `NPF-19.1`.
> **Principios constitucionales aplicables**: `[A1]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q3]`, `[Q4]`

## Why

El backend `npf-svc-core-manager` ya expone la configuración completa del proyecto (`GET /api/v1/projects/{project_ref}/settings`, `PATCH /api/v1/projects/{project_ref}/settings`, `PATCH /api/v1/projects/{project_ref}`) incluyendo los 5 campos del canal de Telegram (`NPF-22.1`) y el endpoint de verificación `POST /api/v1/projects/{project_ref}/settings/test-telegram`. Sin embargo, `npf-web-core-manager` todavía no tiene la ruta `/projects/:projectKey/settings` ni ningún enlace para abrir la vista de Configuración del Proyecto desde el Cockpit Operativo.

Para cerrar `NPF-25` de acuerdo con `[A1]`, `[A4]`, `[S1]`, `[S2]` y `[Q1]`, la consola web debe incorporar la vista `/projects/:projectKey/settings` fiel al mockup Stitch `node_3813525605763018188`, exponiendo el bloque **Canal de Telegram del Proyecto** junto con las secciones base respaldadas por `/settings` sin filtrar secretos en claro ni exponer controles de edición a usuarios sin rol `OWNER` o `is_system_admin`.

## What Changes

- **Ruta y navegación (`/projects/:projectKey/settings`)**:
  - Registrar la ruta privada `/projects/:projectKey/settings` en `src/App.tsx` protegida por `RequireAuth`.
  - Agregar el enlace de navegación `Configuración` en el encabezado `cockpit-header` de `src/modules/projects/ProjectOperationsDashboard.tsx`.
- **Tipos, cliente REST y hooks (`[A1]`)**:
  - Extender `src/types/index.ts` con `OpenApiCiValidationMode`, `WebhookRetryPolicy`, `ProjectSettingsResponse`, `ProjectSettingsUpdate` y `TelegramTestResponse` alineados con `npf-svc-core-manager/app/schemas.py`.
  - Extender `src/services/projectsService.ts` con `getProjectSettings`, `updateProjectSettings` y `testProjectTelegram` (reutilizando `updateProject` para `PATCH /projects/{project_ref}`).
  - Crear `src/hooks/useProjectSettingsQuery.ts` con query y mutaciones de TanStack Query.
- **Vista `ProjectSettingsView` (`data-container="settings-view"`) fiel a Stitch `node_3813525605763018188` (`[A4]`)**:
  - Layout en 2 columnas (navegación lateral por anclas y tarjetas de configuración) con cabecera de contexto y acción `Guardar cambios`, omitiendo el ancla muerta `#sec-backend` presente en el mockup original y omitiendo enlaces hacia rutas aún inexistentes (`/admin/users`, `/projects/:projectKey/notifications`).
  - **Identidad y Workspace** (`#sec-general`, `settings-general-card`): edición de `name`, `workspace_path`, visualización de `key` (solo lectura) y badge de `status` vía `PATCH /projects/{project_ref}`.
  - **GitHub y Repositorios** (`#sec-github`, `settings-github-card`): `github_org`, `default_branch`, `github_pat` con la etiqueta **`Personal Access Token (GitHub PAT)`** (cumpliendo la decisión diferida `c192cef0-2b6d-4f65-bdb0-428d5b0b7239` de `NPF-19.1`), switches `sync_prs_realtime` y `auto_tag_releases`, y enlace a `/projects/:projectKey/changes`.
  - **Políticas OpenSpec** (`#sec-openspec`, `settings-openspec-card`): `openapi_ci_validation_mode`, `webhook_retry_policy`, `block_applying_on_open_questions`, `verify_test_coverage_before_verifying`, `min_openspec_coverage_pct` (`0..100` finito), `block_merge_on_open_questions` y `constitution_template`.
  - **Webhooks, Telegram y Alertas** (`#sec-webhooks`, `settings-webhooks-card`): `webhook_target_url` (`http`/`https`), `webhook_hmac_secret` (solo escritura enmascarado), `alert_human_blockers` y la subsección **`Canal de Telegram del Proyecto (<KEY>)`** (`data-container="settings-telegram-card"`):
    - Badge dinámico de estado (`Telegram conectado` cuando existen `telegram_chat_id` y `has_telegram_bot_token`, `Configuración incompleta` si falta solo uno, `Sin configurar` si faltan ambos).
    - Campo `Canal o Chat ID de Telegram` (`telegram_chat_id`, máx. `120` chars; al vaciar se envía `null`, nunca `""`, para evitar `422`).
    - Campo `Bot Token (Telegram Bot API)` (`telegram_bot_token`) usando un componente reutilizable `SecretRotationField`.
    - Tres toggles persistidos vía `PATCH`: `telegram_notify_human_approvals`, `telegram_notify_blocking_questions` y `telegram_notify_pr_and_archive_summary`.
    - Botón **`Probar envío`** conectado a `POST /api/v1/projects/{project_ref}/settings/test-telegram` con estados *loading*, aviso cuando existen cambios sin guardar, éxito (`chat_id` y fecha `sent_at`) y mapeo de errores `422 TELEGRAM_NOT_CONFIGURED`, `502 TELEGRAM_DELIVERY_FAILED`, `503 SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED` y `403 FORBIDDEN`.
  - **Zona de Peligro** (`#sec-danger`, `settings-danger-card`): botón `Archivar proyecto <KEY>` protegido por `Dialog` de confirmación (`PATCH /projects/{project_ref}` con `{ status: 'ARCHIVED' }`).
- **Seguridad de secretos en cliente (`[S1]`)**:
  - Aplicada de forma uniforme a `github_pat`, `webhook_hmac_secret` y `telegram_bot_token` vía `SecretRotationField`.
  - Los secretos persistidos se muestran únicamente con `*_masked` en modo solo lectura; nunca se precargan en inputs editables ni se reenvían si no cambiaron.
  - El botón `Mostrar`/`Ocultar` aplica **exclusivamente** al texto recién digitado en el campo de rotación (deshabilitado cuando está vacío).
  - La limpieza explícita mediante acción dedicada (`Limpiar` / `Deshacer limpieza`) envía `null` en `PATCH`.
  - Ningún mensaje de error ni banner expone valores de secretos o URLs `/bot<token>/`.
- **Control RBAC en interfaz (`[S2]`)**:
  - Evaluación a partir de `useUserProfileQuery()` (`GET /api/v1/users/me`): edición, rotación/limpieza, guardado, archivado y `Probar envío` habilitados solo para `is_system_admin === true` o membresía `OWNER` en el proyecto (`project_key` case-insensitive).
  - Comportamiento *fail-closed* mientras el perfil carga o si falla su consulta; aviso claro de solo lectura (`settings-readonly-banner`) para roles `ARCHITECT`, `DEVELOPER`, `VIEWER` o usuarios sin membresía `OWNER`.
- **Pruebas automatizadas (`[Q3]`, `[Q4]`)**:
  - Tests con `Vitest` + React Testing Library cubriendo enmascarado, `Mostrar` solo sobre texto nuevo, preservación (omisión en `PATCH`), rotación, limpieza (`null`), normalización de `telegram_chat_id`, los 3 toggles, `Probar envío` (éxito y `422`/`502`/`503`/`403`), `503` al guardar secretos, RBAC solo lectura / *fail-closed*, navegación desde `cockpit-header` y ausencia de `#sec-backend` y enlaces rotos.
- **Sincronización Stitch y documentación técnica (`[A4]`)**:
  - Sincronizar en Stitch (`node_3813525605763018188` vía `edit_screens`) los atributos `data-container`, retirar `#sec-backend`, actualizar etiqueta `Personal Access Token (GitHub PAT)`, incorporar los 3 campos de políticas OpenSpec faltantes y reflejar el patrón de secretos enmascarados.
  - Actualizar `npf-doc-technical-design/docs/05-frontend-web.md` (§5.1 fila 16 y §5.2 mapa `data-container`).

### Alcance Diferido / No-Objetivos (Sin Rutas Muertas)

- **Enlace cruzado desde Centro de Notificaciones (`/projects/:projectKey/notifications`)**: esa ruta (`notifications-view`) todavía no existe en `src/App.tsx`. No se agrega ninguna ruta stub ni enlace roto en `NPF-25.1`; `settings-telegram-card` queda bajo el ancla `#sec-webhooks` para enlazarse cuando se implemente `notifications-view`.
- **Enlace lateral a Usuarios Locales y Roles (`/admin/users`)**: ruta inexistente en `src/App.tsx`; se omite hasta que se implemente `users-admin-view`.
- **Campo `stitch_project_url`**: no existe todavía en `ProjectUpdate` / `ProjectResponse` de `npf-svc-core-manager/app/schemas.py`; se difiere hasta su incorporación en backend para no simular persistencia inexistente (`[D1]`).
- **Despacho automático asíncrono de alertas por Telegram**: corresponde a historias posteriores de `NPF-E6` (fuera de `NPF-25.1`).

## Capabilities

### New Capabilities
- `project-settings-and-telegram-ui`: Vista protegida `/projects/:projectKey/settings` con secciones de identidad, GitHub PAT, políticas OpenSpec, webhooks, canal de Telegram (secretos enmascarados, rotación/limpieza, 3 toggles, prueba de envío), zona de peligro, RBAC en solo lectura para no propietarios y alineación `data-container` con Google Stitch `node_3813525605763018188`.

### Modified Capabilities
- *(Ninguna — no se alteran las especificaciones `local-web-authentication` ni `local-user-profile`.)*

## Impact

- **`npf-web-core-manager`**:
  - Nuevos: `src/hooks/useProjectSettingsQuery.ts`, `src/modules/settings/SecretRotationField.tsx`, `src/modules/settings/ProjectSettingsView.tsx`, `src/modules/settings/__tests__/ProjectSettingsView.test.tsx`.
  - Modificados: `src/types/index.ts`, `src/services/projectsService.ts`, `src/App.tsx`, `src/modules/projects/ProjectOperationsDashboard.tsx`.
- **`npf-doc-technical-design`**: `docs/05-frontend-web.md` (§5.1 y §5.2, opcionalmente §4).
- **Google Stitch (`projects/17060361252442863318`)**: actualización de pantalla `node_3813525605763018188` vía `edit_screens`.
- **`npf-svc-core-manager`**: Sin cambios (consume contratos ya archivados en `NPF-10.1` y `NPF-22.1`).
