# Design — `npf-web-core-manager-npf-25-1`

> **Historia padre**: `NPF-25` (`NPF-E6` — Canal de Notificaciones por Telegram)
> **Change**: `NPF-25.1` (`npf-web-core-manager`)
> **Principios constitucionales**: `[A1]`, `[A4]`, `[S1]`, `[S2]`, `[Q1]`, `[Q3]`, `[Q4]`
> **Proyecto Stitch canónico**: `projects/17060361252442863318` (`np-factory`)
> **Pantalla Stitch de referencia**: `node_3813525605763018188` (*Configuración del Proyecto - OD*)

## Context

`NPF-22.1` (`ARCHIVED`) extendió `core_manager.project_settings` con los 5 campos `telegram_*` y expuso `POST /api/v1/projects/{project_ref}/settings/test-telegram` sobre la API ya existente (`GET/PATCH /api/v1/projects/{project_ref}/settings` y `PATCH /api/v1/projects/{project_ref}`).

En el estado vivo de `npf-web-core-manager`:
- `src/App.tsx` no define todavía `/projects/:projectKey/settings`, `/projects/:projectKey/notifications` ni `/admin/users`.
- `src/modules/projects/ProjectOperationsDashboard.tsx` (`cockpit-header`) enlaza a `kanban` y `changes`, pero aún no a `settings`.
- `src/services/projectsService.ts` ya implementa `getProject` y `updateProject`, pero no `getProjectSettings`, `updateProjectSettings` ni `testProjectTelegram`.
- `src/modules/auth/AuthContext.tsx` expone `AuthUserSummary` (sin `project_memberships`), mientras que `src/hooks/useUserProfileQuery.ts` (`GET /api/v1/users/me`) sí retorna `is_system_admin` y `project_memberships`.
- `npf-svc-core-manager/app/schemas.py` (`ProjectUpdate`/`ProjectResponse`) todavía **no** incluye `stitch_project_url`.
- En el mockup Stitch `node_3813525605763018188` se detectaron las siguientes brechas respecto al backend y la Constitución:
  1. Solo define `data-container="settings-view"` (faltan contenedores de subsecciones y de Telegram).
  2. Conserva el ancla muerta `href="#sec-backend"` en el `<aside>` (la sección `<section id="sec-backend">` fue eliminada).
  3. Muestra secretos de ejemplo en texto plano (`ghp_...`, `whsec_...`, `7194820193:AAH...`) con botón `Mostrar` activo sobre valores ya existentes, lo cual contradice `[S1]`.
  4. Omite los 3 campos de políticas OpenSpec ya implementados en backend: `min_openspec_coverage_pct`, `block_merge_on_open_questions` y `constitution_template`.
  5. Etiqueta `github_pat` como `"Personal Access Token (sincronización de repositorios)"` en lugar de `"Personal Access Token (GitHub PAT)"` (compromiso diferido `c192cef0-2b6d-4f65-bdb0-428d5b0b7239` de `NPF-19.1`).
  6. Enlaza a rutas inexistentes (`../usuarios-roles/GestionUsuariosRoles.html`, `../mapa-repositorios/MapaDeRepositorios.html`) y muestra `proj-stitch` (`stitch_project_url`), que aún no existe en backend.

## Goals / Non-Goals

### Goals
- Implementar `/projects/:projectKey/settings` (`ProjectSettingsView`) fiel visualmente a `node_3813525605763018188`, consumiendo exclusivamente contratos reales REST de `npf-svc-core-manager` (`[A1]`, `[D1]`).
- Proteger todos los secretos (`github_pat`, `webhook_hmac_secret`, `telegram_bot_token`) con enmascarado de solo lectura y rotación write-only (`[S1]`).
- Aplicar RBAC *fail-closed* en UI usando `GET /api/v1/users/me` (`[S2]`).
- Sincronizar los atributos `data-container` en el código, en la pantalla Stitch `node_3813525605763018188` y en `npf-doc-technical-design/docs/05-frontend-web.md` (`[A4]`).

### Non-Goals
- No crear rutas stub o enlaces rotos hacia `/projects/:projectKey/notifications` ni `/admin/users`. El enlace cruzado desde `notifications-view` hacia `/projects/:projectKey/settings#sec-webhooks` se conectará cuando se implemente `notifications-view`.
- No renderizar ni enviar un campo ficticio `stitch_project_url` hasta que `npf-svc-core-manager` agregue esa columna al contrato `ProjectUpdate`/`ProjectResponse`.
- No modificar `npf-svc-core-manager` ni implementar despachadores asíncronos automáticos de Telegram (posteriores en `NPF-E6`).

## Decisions

### 1. Contratos TypeScript (`src/types/index.ts`)
Alineados 1:1 con `npf-svc-core-manager/app/schemas.py` (`ProjectSettingsResponse`, `ProjectSettingsUpdate`, `TelegramTestResponse`):

```ts
export type OpenApiCiValidationMode = 'contract_only' | 'strict';
export type WebhookRetryPolicy = 'exponential' | 'linear' | 'dlq';

export interface ProjectSettingsResponse {
  project_id: string;
  project_key: string;
  github_org: string | null;
  default_branch: string;
  has_github_pat: boolean;
  github_pat_masked: string | null;
  sync_prs_realtime: boolean;
  auto_tag_releases: boolean;
  openapi_ci_validation_mode: OpenApiCiValidationMode;
  webhook_retry_policy: WebhookRetryPolicy;
  block_applying_on_open_questions: boolean;
  verify_test_coverage_before_verifying: boolean;
  min_openspec_coverage_pct: number;
  block_merge_on_open_questions: boolean;
  constitution_template: string | null;
  webhook_target_url: string | null;
  has_webhook_hmac_secret: boolean;
  webhook_hmac_secret_masked: string | null;
  alert_human_blockers: boolean;
  telegram_chat_id: string | null;
  has_telegram_bot_token: boolean;
  telegram_bot_token_masked: string | null;
  telegram_notify_human_approvals: boolean;
  telegram_notify_blocking_questions: boolean;
  telegram_notify_pr_and_archive_summary: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface ProjectSettingsUpdate {
  github_org?: string | null;
  default_branch?: string;
  github_pat?: string | null;
  sync_prs_realtime?: boolean;
  auto_tag_releases?: boolean;
  openapi_ci_validation_mode?: OpenApiCiValidationMode;
  webhook_retry_policy?: WebhookRetryPolicy;
  block_applying_on_open_questions?: boolean;
  verify_test_coverage_before_verifying?: boolean;
  min_openspec_coverage_pct?: number;
  block_merge_on_open_questions?: boolean;
  constitution_template?: string | null;
  webhook_target_url?: string | null;
  webhook_hmac_secret?: string | null;
  alert_human_blockers?: boolean;
  telegram_chat_id?: string | null;
  telegram_bot_token?: string | null;
  telegram_notify_human_approvals?: boolean;
  telegram_notify_blocking_questions?: boolean;
  telegram_notify_pr_and_archive_summary?: boolean;
}

export interface TelegramTestResponse {
  delivered: boolean;
  chat_id: string;
  sent_at: string;
}
```

### 2. Cliente HTTP y Hooks TanStack Query
- En `src/services/projectsService.ts`:
  - `getProjectSettings(projectRef: string): Promise<ProjectSettingsResponse>` → `GET projects/${projectRef}/settings`
  - `updateProjectSettings(projectRef: string, payload: ProjectSettingsUpdate): Promise<ProjectSettingsResponse>` → `PATCH projects/${projectRef}/settings`
  - `testProjectTelegram(projectRef: string): Promise<TelegramTestResponse>` → `POST projects/${projectRef}/settings/test-telegram`
  - Nota: reutiliza `updateProject` para `PATCH projects/${projectRef}` (campos `name`, `workspace_path` y archivado `{ status: 'ARCHIVED' }`).
- En `src/hooks/useProjectSettingsQuery.ts`:
  - `useProjectSettingsQuery(projectKey)` con `queryKey: ['project_settings', projectKey]`.
  - `useUpdateProjectSettingsMutation(projectKey)` que actualiza la caché (`setQueryData`) e invalida `['project_settings', projectKey]` y `['project_dashboard', projectKey]` (porque cambiar `block_applying_on_open_questions` recomputa fases en backend).
  - `useTestProjectTelegramMutation(projectKey)` sin reintentos automáticos (`retry: false`) para evitar envíos duplicados a Telegram.
  - `useUpdateProjectMutation(projectKey)` que invalida `['project', projectKey]` y `['projects']`.

### 3. Reglas de Construcción del Payload `PATCH` y Manejo Seguro de Secretos (`[S1]`)
Se extrae un helper puro `buildSettingsPatchPayload` y el componente reutilizable `SecretRotationField.tsx`:

| Tipo de campo | Estado en UI | Valor enviado en `PATCH /settings` |
| :--- | :--- | :--- |
| Secretos (`github_pat`, `webhook_hmac_secret`, `telegram_bot_token`) | Sin editar y sin marcar `Limpiar` | **Omitido** (preserva ciphertext en BD) |
| Secretos (`github_pat`, `webhook_hmac_secret`, `telegram_bot_token`) | Texto nuevo no vacío | String con `.trim()` (rota ciphertext) |
| Secretos (`github_pat`, `webhook_hmac_secret`, `telegram_bot_token`) | Marcado `Limpiar` (`clear = true`) | `null` (borra ciphertext sin exigir clave Fernet) |
| `telegram_chat_id` | Sin cambio | Omitido |
| `telegram_chat_id` | Editado a vacío/whitespace | **`null`** (nunca `""`, evita `422`) |
| `telegram_chat_id` | Editado con texto `<= 120` chars | String con `.trim()` |
| `github_org`, `constitution_template`, `webhook_target_url` | Editado a vacío/whitespace | `null` |
| `default_branch` | Editado | String con `.trim()` (validado no vacío en cliente y servidor) |
| `min_openspec_coverage_pct` | Editado | Número finito en `[0, 100]` |
| Booleanos (incluidos los 3 `telegram_notify_*`) | Modificados | `true` / `false` (nunca `null`) |
| `openapi_ci_validation_mode`, `webhook_retry_policy` | Modificados | Valor enum literal |

**Garantías de `SecretRotationField`**:
- Muestra el valor persistido únicamente en texto de solo lectura (`hasSecret ? maskedValue : 'No configurado'`) — **nunca** como `value` del `<input>`.
- El input de rotación inicia vacío (`type="password"`, `autoComplete="new-password"`).
- El botón `Mostrar`/`Ocultar` permanece deshabilitado cuando `draftValue.length === 0` y, cuando se activa, solo cambia `type` del input recién digitado (jamás revela el secreto persistido).
- Tras guardar con éxito o al limpiar, `draftValue` se reinicia a `""`, `clearRequested` a `false` y `isRevealed` a `false`.
- Al deshabilitarse por RBAC (`disabled={!canEdit}`), el campo oculta/deshabilita input, toggle y botón `Limpiar`, conservando visible únicamente el texto enmascarado.

### 4. Flujo de Datos (Load / Save / Test Telegram)

```mermaid
sequenceDiagram
    actor U as Usuario Web
    participant V as ProjectSettingsView
    participant API as npf-svc-core-manager (/api/v1)
    participant TG as Telegram Bot API

    U->>V: Abre /projects/:projectKey/settings
    par Carga inicial
        V->>API: GET /users/me (RBAC)
        V->>API: GET /projects/:projectKey
        V->>API: GET /projects/:projectKey/settings
    end
    API-->>V: Perfil + proyecto + settings (solo *_masked)
    alt OWNER o is_system_admin
        U->>V: Edita campos / rota token / toggles
        U->>V: Click "Guardar cambios"
        V->>API: PATCH /projects/:projectKey/settings (sin secretos intactos)
        API-->>V: 200 ProjectSettingsResponse (o 422 / 403 / 503)
        U->>V: Click "Probar envío"
        V->>API: POST /projects/:projectKey/settings/test-telegram
        API->>TG: sendMessage (token descifrado solo en memoria)
        TG-->>API: Resultado
        API-->>V: 200 {delivered, chat_id, sent_at} / 422 / 502 / 503 / 403
    else ARCHITECT / DEVELOPER / VIEWER / cargando
        V-->>U: Render solo lectura (settings-readonly-banner)
    end
```

### 5. Control de Acceso RBAC en UI (`[S2]`)
Dado que todas las rutas privadas de `npf-web-core-manager` están bajo `<RequireAuth />`, la identidad se consulta mediante `useUserProfileQuery()`:

| Condición | `canEditSettings` | Comportamiento UI |
| :--- | :---: | :--- |
| `profileQuery.isLoading` o `profileQuery.isError` | `false` | *Fail-closed*: controles mutables y `Probar envío` deshabilitados. |
| `profile.is_system_admin === true` | `true` | Edición completa, guardado, rotación/limpieza, archivado y `Probar envío`. |
| Membresía con `project_key` (case-insensitive) === `projectKey` y `role === 'OWNER'` | `true` | Edición completa, guardado, rotación/limpieza, archivado y `Probar envío`. |
| Resto (`ARCHITECT`, `DEVELOPER`, `VIEWER`, sin membresía) | `false` | `settings-readonly-banner` visible; inputs, switches, botones de secretos, `Guardar cambios`, `Probar envío` y `Archivar` deshabilitados. |

El backend sigue siendo la autoridad final (`require_project_role("OWNER")`): cualquier `403 FORBIDDEN` devuelto ante cambios concurrentes de membresía se captura y muestra en un banner inline.

### 6. Mapeo de Errores Sanitizados (`[S1]`, `[A3]`)

| Endpoint | HTTP / `code` | Mensaje mostrado al usuario (ES) |
| :--- | :--- | :--- |
| `POST .../test-telegram` | `422 TELEGRAM_NOT_CONFIGURED` | *"El canal de Telegram aún no está completo. Configura y guarda el Canal/Chat ID y el Bot Token antes de probar."* |
| `POST .../test-telegram` | `502 TELEGRAM_DELIVERY_FAILED` | *"No se pudo entregar el mensaje de prueba a Telegram."* + detalle seguro no secreto (`detail`, ej. `timeout`, `network_error`, `invalid_json`, `ok_false` o descripción sanitizada del backend). |
| `POST .../test-telegram` | `503 SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED` | *"La clave de cifrado del servidor (`NPF_SETTINGS_ENCRYPTION_KEY`) no está configurada o no puede descifrar el token almacenado."* |
| `PATCH .../settings` | `503 SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED` | *"No se pueden guardar ni rotar secretos porque `NPF_SETTINGS_ENCRYPTION_KEY` no está configurada o es inválida en el servidor."* |
| `PATCH .../settings` / `POST .../test-telegram` | `403 FORBIDDEN` | *"No tienes permisos de propietario (OWNER) para modificar la configuración ni probar el envío en este proyecto."* |
| `PATCH .../settings` | `422 VALIDATION_ERROR` | *"Algunos valores no son válidos. Revisa el Chat ID (máx. 120 caracteres), la URL de webhook (`http`/`https`), la rama por defecto y el porcentaje de cobertura (0–100)."* |
| Error de red | Sin HTTP | *"No se pudo conectar con el backend. Verifica la conectividad e intenta nuevamente."* |

### 7. Mapa `data-container` (`kebab-case`) y Sincronización Stitch (`[A4]`)
Los contenedores que existirán en `ProjectSettingsView.tsx`, en la pantalla Stitch `node_3813525605763018188` y en `npf-doc-technical-design/docs/05-frontend-web.md`:

| `data-container` | Rol |
| :--- | :--- |
| `settings-view` | Raíz de la vista `/projects/:projectKey/settings` |
| `settings-header` | Franja superior (volver al Cockpit, clave del proyecto, feedback y `Guardar cambios`) |
| `settings-readonly-banner` | Aviso inline cuando `!canEditSettings` |
| `settings-nav` | Navegación lateral por anclas (`#sec-general`, `#sec-github`, `#sec-openspec`, `#sec-webhooks`, `#sec-danger`) |
| `settings-general-card` | Sección Identidad y Workspace (`#sec-general`) |
| `settings-github-card` | Sección GitHub y Repositorios (`#sec-github`, etiqueta `Personal Access Token (GitHub PAT)`) |
| `settings-openspec-card` | Sección Políticas OpenSpec (`#sec-openspec`, incluyendo `min_openspec_coverage_pct`, `block_merge_on_open_questions`, `constitution_template`) |
| `settings-webhooks-card` | Sección Webhooks, Telegram y Alertas (`#sec-webhooks`) |
| `settings-telegram-card` | Sub-bloque Canal de Telegram del Proyecto (`chat_id`, token enmascarado/rotación, 3 toggles y `Probar envío`) |
| `settings-telegram-feedback` | Banner inline de resultado/error de `Probar envío` |
| `settings-danger-card` | Sección Zona de Peligro (`#sec-danger`, archivado con confirmación) |

### 8. Notas de Integración y Brechas Conocidas
- **Enlace desde Centro de Notificaciones**: cuando se implemente `notifications-view` (`/projects/:projectKey/notifications`), enlazará directamente a `/projects/:projectKey/settings#sec-webhooks` para aterrizar en `settings-telegram-card`.
- **Enlace a Repositorios**: dentro de `settings-github-card`, el enlace `"Ver repositorios"` apunta a la ruta existente `/projects/:projectKey/changes` hasta que exista `/projects/:projectKey/repositories`.
- **Validación `Probar envío` vs cambios sin guardar**: `settings-telegram-card` compara el borrador Telegram (`telegram_chat_id`, `telegram_bot_token` draft, flag `clear`) contra el snapshot persistido y muestra un aviso no bloqueante recordando guardar antes de probar cambios nuevos.
- **Sin `stitch_project_url` ni `#sec-backend` ni `/admin/users`**: se omiten explícitamente hasta contar con soporte en backend y rutas en `src/App.tsx`.

## Risks / Trade-offs
- **Dirty state de proyecto vs settings al guardar**: `Guardar cambios` invoca `PATCH /projects/{ref}` solo si cambió `name` o `workspace_path` y `PATCH /projects/{ref}/settings` solo si cambió algún campo de settings, evitando llamadas innecesarias o errores de estado parcial; si uno falla tras el otro, se muestra el error correspondiente sin perder el borrador del bloque fallido y se refresca la caché del bloque guardado.
- **Edición en `settings-view` para tokens en `node_3813525605763018188`**: usar `edit_screens` sobre el proyecto Stitch canónico actualiza el HTML del mockup; si la herramienta Stitch devuelve error o restricción, se reporta en lugar de crear un proyecto paralelo (`[A4]`).

## Verification Plan
- `npm test` (`vitest run`) en `npf-web-core-manager`.
- `npm run build` (`tsc && vite build`) en `npf-web-core-manager`.
- `openspec validate "npf-web-core-manager-npf-25-1" --strict`.
- Revisión visual/HTML de `node_3813525605763018188` y verificación de tabla `data-container` en `npf-doc-technical-design/docs/05-frontend-web.md`.
