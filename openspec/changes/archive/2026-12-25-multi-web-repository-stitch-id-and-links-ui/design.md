# Design: `multi-web-repository-stitch-id-and-links-ui`

> **Historia**: `NPF-46` | **Change**: `NPF-46.1` (`npf-web-core-manager`) | **Backend de referencia**: `NPF-44.1` (`ARCHIVED`)
> **Constitución**: `v1.3.0` (`[A1]`, `[A3]`, `[A4]`, `[D1]`, `[D3]`, `[S1]`, `[S2]`, `[S3]`, `[S5]`, `[Q1]`, `[Q3]`, `[Q4]`, `[Q5]`)

---

## 1. Contexto y Contrato Real del Backend (`NPF-44.1`)

Verificado directamente contra `npf-doc-technical-design/docs/03-backend-api.md`, `npf-svc-core-manager/app/schemas.py`, `app/domain.py` y `app/api.py`:

| Endpoint | Método | Contrato relevante para `NPF-46.1` | RBAC / Errores |
| :--- | :---: | :--- | :--- |
| `/api/v1/projects` | `GET` | `PaginatedResponse<ProjectResponse>`. Incluye `stitch_repositories: ProjectStitchRepositorySummary[]` (cargado en batch, ordenado por `repository_name`) y conserva `stitch_project_url` legado (`[S3]`). | `VIEWER+` |
| `/api/v1/projects/{project_ref}` | `GET` | `ProjectResponse` con `stitch_repositories` y `stitch_project_url` legado. | `VIEWER+` |
| `/api/v1/projects/bootstrap` | `POST` | `BootstrapRepositoryInput` acepta `stitch_project_id?: string \| null`, normalizado por `@field_validator("stitch_project_id", mode="before")` con rollback atómico ante `422 VALIDATION_ERROR`. | `is_system_admin` (`403 FORBIDDEN`, `409 PROJECT_ALREADY_EXISTS`, `422`) |
| `/api/v1/projects/{project_ref}/repositories` | `GET` | `RepositoryResponse[]` incluye `stitch_project_id: string \| null` y `stitch_project_url: string \| null` derivado (`null` si no hay ID). | `VIEWER+` |
| `/api/v1/projects/{project_ref}/repositories/{repo_ref}` | `GET` | `RepositoryDetailResponse` (hereda `RepositoryResponse`) incluye `stitch_project_id` y `stitch_project_url` derivado. | `VIEWER+` (`404 REPOSITORY_NOT_FOUND`) |
| `/api/v1/projects/{project_ref}/repositories` | `POST` | `RepositoryCreate` acepta `stitch_project_id?: string \| null` con semántica `model_fields_set` en upsert. | `OWNER` / `is_system_admin`, `require_writable=True` (`403`, `409 PROJECT_ARCHIVED_READ_ONLY`, `422`) |
| `/api/v1/projects/{project_ref}/repositories/{repo_ref}` | `PATCH` | `RepositoryUpdate` acepta `exclude_from_graph`, `repo_type` y `stitch_project_id?: string \| null`. **`model_fields_set`**: omitir preserva, `null`/blanco limpia, valor válido normaliza y deriva `stitch_project_url`. | `OWNER` / `is_system_admin`, `require_writable=True` (`403 FORBIDDEN`, `409 PROJECT_ARCHIVED_READ_ONLY`, `404`, `422`) |

### Reglas exactas de `normalize_stitch_project_id` y `build_stitch_project_url` (`app/domain.py:1177-1250`)

- `STITCH_PROJECT_ID_MAX_LENGTH = 120`
- `STITCH_PROJECT_URL_MAX_LENGTH = 500` (tope de entrada bruta)
- `STITCH_CANONICAL_HOST = "stitch.withgoogle.com"`
- `STITCH_PROJECT_BASE_URL = "https://stitch.withgoogle.com/projects"`
- Acepta:
  1. `null` / `undefined` / cadena en blanco → `{ value: null, url: null, error: null }`.
  2. ID directo matching `^[A-Za-z0-9_-]{1,120}$`.
  3. Nombre de recurso `projects/<id>` matching `^projects/([A-Za-z0-9_-]{1,120})/?$`.
  4. URL canónica `https://stitch.withgoogle.com/projects/<id>` (o trailing slash `/`).
- Rechaza (error inline en español sin emitir `PATCH`/`POST` `[S1]`):
  - No-string o longitud bruta `> 500`.
  - Cualquier espacio interno (`\s`).
  - En URL (`://`): esquema distinto de `https:`, credenciales embebidas (`user:pass@` o `@` vacío en authority), puerto explícito (incluyendo `:443`, `:8443`, `:`), host distinto de `stitch.withgoogle.com`, parámetros query (`?`) o fragmentos (`#`), o ruta distinta de `/projects/<id>`.
  - En `projects/...` o ID directo: caracteres fuera de `[A-Za-z0-9_-]` o ID `> 120` caracteres.
- URL derivada: `https://stitch.withgoogle.com/projects/${normalizedId}` (nunca almacenada en el estado del repositorio; derivada del ID normalizado).

**Diferencia crítica respecto al campo legado**: `validateStitchProjectUrl` (usado por `projects.stitch_project_url` `[S3]`) permite `http://` y hosts arbitrarios; la nueva `normalizeStitchProjectId` exige estrictamente `https://` y host `stitch.withgoogle.com`. Ambas funciones coexisten en `projectValidation.ts` sin alterarse entre sí.

---

## 2. Flujo de Datos (Mermaid)

```mermaid
sequenceDiagram
    actor Owner as OWNER / is_system_admin
    participant UI as RepositoryDetailView / ProjectSettingsView
    participant Val as projectValidation.ts
    participant Svc as projectsService.updateRepository
    participant API as npf-svc-core-manager
    participant QC as TanStack Query Cache

    Owner->>UI: Ingresa ID, projects/<id> o URL Stitch
    UI->>Val: normalizeStitchProjectId(draft)
    alt Entrada inválida
        Val-->>UI: { value: null, url: null, error }
        UI-->>Owner: Error inline (no emite PATCH)
    else Entrada válida o vacía (limpiar)
        Val-->>UI: { value: normalizedId | null, url, error: null }
        Owner->>UI: Pulsa Guardar / Vincular / Limpiar / Desvincular
        UI->>Svc: PATCH /api/v1/projects/{projectRef}/repositories/{repoRef}
        Svc->>API: { stitch_project_id: normalizedId | null }
        alt 200 OK
            API-->>Svc: RepositoryResponse (stitch_project_id, stitch_project_url)
            Svc-->>QC: invalidate repositories, repository_detail, project, projects
            UI-->>Owner: Feedback de éxito y enlace seguro Abrir en Stitch
        else 403 / 409 PROJECT_ARCHIVED_READ_ONLY / 422 / 404 / red
            API-->>Svc: ErrorResponse
            UI-->>Owner: Mensaje sanitizado en español (conserva borrador)
        end
    end
```

---

## 3. Diseño Técnico por Módulo

### 3.1. Tipos (`src/types/index.ts`)
- Añadir `ProjectStitchRepositorySummary`:
  ```ts
  export interface ProjectStitchRepositorySummary {
    repository_id: string;
    repository_name: string;
    repo_type: ProjectRepository['repo_type'];
    stitch_project_id: string;
    stitch_project_url: string;
  }
  ```
- Añadir `stitch_repositories?: ProjectStitchRepositorySummary[];` en `Project`.
- Añadir `stitch_project_id?: string | null;` y `stitch_project_url?: string | null;` en `ProjectRepository` (heredado por `RepositoryDetailResponse`).
- Añadir `stitch_project_id?: string | null;` en `BootstrapRepositoryInput`.
- Añadir `RepositoryUpdatePayload`:
  ```ts
  export interface RepositoryUpdatePayload {
    exclude_from_graph?: boolean;
    repo_type?: ProjectRepository['repo_type'];
    stitch_project_id?: string | null;
  }
  ```

### 3.2. Validación y derivación segura (`src/modules/projects/projectValidation.ts`)
- Exportar `STITCH_PROJECT_ID_MAX_LENGTH = 120`, `STITCH_CANONICAL_HOST = 'stitch.withgoogle.com'`, `STITCH_PROJECT_BASE_URL = 'https://stitch.withgoogle.com/projects'`.
- Exportar `normalizeStitchProjectId(rawValue?: string | null): StitchProjectIdValidationResult` (`{ value: string | null; url: string | null; error: string | null }`):
  - En detección de puerto explícito para JS (`new URL('https://stitch.withgoogle.com:443/projects/1')` normaliza `:443` y deja `parsed.port === ''`), comprobar además la autoridad cruda (`/^https:\/\/([^/?#]+)/i`) para rechazar cualquier `:` en `authority` (cubre `:443` y puertos vacíos `https://host:/...`).
  - Rechazar `@` en `authority` (`parsed.username !== '' || parsed.password !== '' || authority.includes('@')`).
  - Comparar `parsed.host.toLowerCase() === STITCH_CANONICAL_HOST`.
- Exportar `buildStitchProjectUrl(rawId?: string | null): string | null`: invoca `normalizeStitchProjectId(rawId)` y devuelve `url` únicamente cuando `error === null`.
- Exportar `isWebOrStitchRepository(repo: Pick<ProjectRepository, 'repo_type' | 'stitch_project_id'>): boolean` (`repo.repo_type === 'WEB' || Boolean(repo.stitch_project_id?.trim())`).
- Validar **toda** `stitch_project_url` devuelta por backend con `isSafeExternalHttpUrl(url)` (`projectValidation.ts`, que a diferencia de `resolveSafeExternalUrl` en `notificationUtils.ts` sí rechaza `username`, `password` y `@` vacío en authority) **y** `normalizeStitchProjectId(url).error === null` como defensa en profundidad canónica HTTPS Stitch (`https://stitch.withgoogle.com/projects/<id>`), usando la URL normalizada resultante antes de renderizar cualquier `<a href>` (`[S1]`). Nunca depender solo de `resolveSafeExternalUrl` ni construir un `<a href>` de fallback si el backend devolvió una cadena `stitch_project_url` no vacía pero insegura (p. ej. `javascript:...`, `https://user:pass@stitch.withgoogle.com/projects/123` o `https://@stitch.withgoogle.com/projects/123`).

### 3.3. Servicio y Hooks (`src/services/projectsService.ts`, `src/hooks/useRepositoriesQuery.ts`)
- `projectsService.updateRepository(projectRef, repoRef, payload: RepositoryUpdatePayload): Promise<ProjectRepository>`:
  - `PATCH projects/${encodeURIComponent(projectRef)}/repositories/${encodeURIComponent(repoRef)}` con `JSON.stringify(payload)`.
  - Nunca inyectar `stitch_project_id` cuando el caller no lo incluye en `payload` (preserva `model_fields_set`).
- `useUpdateRepositoryMutation(projectKey: string)`:
  - Invalida `['repositories', projectKey]`, `['repository_detail', projectKey]`, `['project', projectKey]` y `['projects']` en `onSuccess`.
- Helper de errores sanitizados `mapRepositoryStitchError(error: unknown): string` en `repositoryFormatters.ts`:
  - `403` / `FORBIDDEN` → se requiere rol `OWNER` o Administrador del Sistema.
  - `409` / `PROJECT_ARCHIVED_READ_ONLY` → proyecto archivado en modo solo lectura.
  - `422` / `VALIDATION_ERROR` → formato de `stitch_project_id` no válido.
  - `404` / `REPOSITORY_NOT_FOUND` → repositorio no encontrado.
  - `5xx` / red → mensaje genérico sanitizado sin trazas ni secretos (`[S1]`).
- Helper RBAC `canEditRepositoryStitchForProject(profile, isProfileError, projectKey, isArchived): boolean` (*fail-closed* `[S2]`):
  - `false` si `isArchived`, `!profile`, `isProfileError` o `!projectKey`.
  - `true` únicamente si `profile.is_system_admin === true` o la membresía de `projectKey` tiene `role === 'OWNER'`.

### 3.4. Wizard de Nuevo Proyecto (`src/modules/projects/ProjectWizardView.tsx`)
- `DraftRepository` añade `stitch_project_id: string`.
- Paso 2 (`wizard-step-repositories`):
  - Cuando `repoTypeDraft === 'WEB'`, mostrar campo opcional `#new-repo-stitch-id` (`label`: `"Stitch Project ID (opcional · WEB/UI)"`) con vista previa del enlace derivado `https://stitch.withgoogle.com/projects/{id}` cuando la entrada es válida y error inline (`#new-repo-stitch-error`) cuando es inválida, bloqueando `Agregar` hasta corregir o vaciar.
  - Al cambiar `repoTypeDraft` a un tipo distinto de `WEB`, limpiar `repoStitchDraft` y su error inline para evitar asociar accidentalmente un ID de otro formulario.
  - En `#repo-list`, para cada repositorio `WEB` mostrar el ID truncado (`343308…6234` o completo si corto) y enlace seguro `Abrir en Stitch` (`rel="noopener noreferrer"`) si tiene `stitch_project_id`; para otros tipos sin Stitch mostrar `${repo.repo_type} · Sin Stitch`.
- Paso 4 (`wizard-step-review`):
  - Mostrar para cada repositorio con `stitch_project_id` su vista previa segura (`https://stitch.withgoogle.com/projects/{id}`, `target="_blank" rel="noopener noreferrer"`).
- En `handleSubmitBootstrap`:
  - Incluir `stitch_project_id: repo.stitch_project_id` en el objeto de `BootstrapRepositoryInput` únicamente cuando exista un ID normalizado (omitir la clave cuando esté vacío, preservando compatibilidad estricta con el backend).

### 3.5. Mapa y Detalle de Repositorios (`RepositoriesMapView.tsx`, `RepositoryDetailView.tsx`)
- **`RepositoriesMapView.tsx` (`repo-matrix`)**:
  - Añadir columna `Proyecto Stitch` en la tabla.
  - Si `repo.stitch_project_id` existe y `repo.stitch_project_url` pasa `isSafeExternalHttpUrl(url)` y `normalizeStitchProjectId(url).error === null`: mostrar ID monospace (`title={repo.stitch_project_id}`) y enlace `Abrir en Stitch` con la URL normalizada (`target="_blank" rel="noopener noreferrer"`, `aria-label="Abrir ${repo.name} en Stitch"`).
  - Si `repo.stitch_project_url` existe pero es insegura: mostrar `"URL no segura omitida"` sin `<a href>`.
  - Si no hay `stitch_project_id`: mostrar `—`.
- **`RepositoryDetailView.tsx`**:
  - Cabecera (`repository-detail-header`): si `repo.stitch_project_id` existe y `repo.stitch_project_url` pasa `isSafeExternalHttpUrl(url)` y `normalizeStitchProjectId(url).error === null`, renderizar enlace seguro `Abrir en Stitch` con la URL normalizada (`target="_blank" rel="noopener noreferrer"`).
  - Nueva tarjeta **`data-container="repository-detail-stitch-card"`** en la columna derecha (junto a `repository-detail-github-card` y `repository-detail-artifacts-card`), separando claramente el RBAC de GitHub (`DEVELOPER+`) del RBAC de edición de Stitch (`OWNER` / `is_system_admin`, bloqueado en `ARCHIVED` `[S2]`):
    - Bloque de lectura: ID actual (`"Sin vincular"` si es `null`), URL derivada segura (validada con `isSafeExternalHttpUrl(url)` y `normalizeStitchProjectId(url).error === null`) y botón `Copiar` (copia `stitch_project_id` con feedback `Copiado` o error seguro si `navigator.clipboard` no está disponible).
    - Bloque de edición: input controlado (sincronizado con `repo.stitch_project_id` al cambiar repositorio o tras guardar), vista previa en vivo de `https://stitch.withgoogle.com/projects/{id}`, error inline de validación, botón `Guardar` (`PATCH` con `{ stitch_project_id: normalizedId }`) y botón `Limpiar` (`PATCH` con `{ stitch_project_id: null }`, deshabilitado cuando el repo ya no tiene ID guardado).
    - Nota de permisos explícita: `"Editable solo por OWNER / is_system_admin · bloqueado en ARCHIVED."` + banner/estado inline si el proyecto está archivado o el usuario es `ARCHITECT`/`DEVELOPER`/`VIEWER`/perfil falló.

### 3.6. Configuración del Proyecto (`src/modules/settings/ProjectSettingsView.tsx`)
- Añadir entrada `sec-stitch` (`Aplicaciones Web (Stitch)`) en `NAV_ITEMS` (o ancla justo después de `sec-general`).
- Nueva tarjeta **`data-container="settings-stitch-repositories-card"`** (`id="sec-stitch"`):
  - Obtiene repositorios con `useRepositoriesMapQuery(projectKey)`.
  - Filtra con `isWebOrStitchRepository(repo)` (todos los `WEB` más cualquier repositorio de otro tipo que ya posea `stitch_project_id`).
  - Cabecera: badge `${linkedCount} de ${rows.length} apps WEB vinculadas` (si hay repositorios no-`WEB` con Stitch, contar total de aplicaciones mostradas con texto claro) y badge `Editable: OWNER / Admin`.
  - Estados explícitos: `loading`, `error` con `Reintentar`, `empty` (0 repositorios web/UI con enlace a `/projects/${encodedKey}/repositories`).
  - Cada fila permite editar borrador independiente por `repo.id`, ver URL derivada en vivo, error inline, botón `Abrir` (`Abrir ↗`, `aria-label="Abrir ${repo.name} en Stitch"`, solo si `repo.stitch_project_url` pasa `isSafeExternalHttpUrl(url)` y `normalizeStitchProjectId(url).error === null` sin depender de `resolveSafeExternalUrl`, para no colisionar con el enlace legado `"Abrir en Stitch"` de `settings-general-card`), `Copiar`, `Guardar` / `Vincular` (`PATCH` con `{ stitch_project_id: normalized }`) y `Desvincular` (`PATCH` con `{ stitch_project_id: null }`, solo cuando `repo.stitch_project_id` existe).
  - Resaltado visual ámbar suave (`bg-amber-50/40`) en apps `WEB` sin vincular con nota `"Recomendado antes de planificar UI (gate [A4])."`.
  - Guarda RBAC *fail-closed* con `canEditRepositoryStitchForProject` (incluyendo bloqueo explícito cuando `project.status === 'ARCHIVED'`, `[S2]`).
  - Pie de tarjeta con nota explícita de compatibilidad: `projects.stitch_project_url` se mantiene solo como legado (`[S3]`) en `settings-general-card`.

### 3.7. Dashboard Multi-Proyecto (`src/modules/projects/ProjectDashboardCard.tsx`)
- Derivar `safeStitchLinks` exclusivamente de `project.stitch_repositories ?? []`, filtrando cada entrada por `Boolean(item.stitch_project_id?.trim()) && isSafeExternalHttpUrl(item.stitch_project_url) && normalizeStitchProjectId(item.stitch_project_url).error === null` y usando `normalizeStitchProjectId(item.stitch_project_url).url` como `href` (defensa en profundidad canónica HTTPS Stitch; no depender de `resolveSafeExternalUrl`, que no rechaza `username`, `password` ni `@` vacío en authority `[S1]`).
- Cuando `safeStitchLinks.length > 0`, renderizar fila compacta con etiqueta `Stitch:` y chips `<a target="_blank" rel="noopener noreferrer">` con etiqueta legible corta derivada de `repository_name` (p. ej. quitar prefijo `*-web-` / capitalizar, preservando `repository_name` completo en `title` y `aria-label="Abrir ${repository_name} en Stitch"`).
- Cuando `stitch_repositories` está ausente o vacío, no renderizar la fila ni enlaces mock ni leer el campo legado `projects.stitch_project_url`.

---

## 4. Trazabilidad Google Stitch (`[A4]`) y Divergencias Declaradas (`[A4](d)`)

Proyecto canónico: **`projects/17060361252442863318`** (`np-factory`, `DESIGN_V2 / REMIX`). Inspección de solo lectura vía `stitch:get_screen` + `stitch:download_file` (sin editar HTML remoto):

| Pantalla Stitch | Nombre | `data-container` afectados / nuevos | Divergencias declaradas `[A4](d)` |
| :--- | :--- | :--- | :--- |
| `node_8547544683912100036` | Vínculo Stitch por Aplicación Web — Propuesta | `settings-stitch-repositories-card`, `repository-detail-stitch-card`, `wizard-step-repositories`, `repo-matrix`, `project-card` | Propuesta de referencia de estructura y `data-container` (HTML limpio verificado con 9 contenedores). En React se usan tokens Tailwind `slate-*`/`indigo-*`/`emerald-*`/`amber-*`/`red-*` e iconos `lucide-react` en lugar de estilos inline de mockup, además de estados `loading`/`error`/`empty` y copia al portapapeles real. |
| `node_10119040237177992449` | Nuevo Proyecto - Wizard - OpenData | `wizard-step-repositories`, `wizard-step-review` | Añade campo opcional `#new-repo-stitch-id` para `WEB` en Paso 2 y vista previa por repo en Paso 4, preservando las 8 divergencias previas de `05-frontend-web.md` fila 5. |
| `node_13893959505202819783` | Mapa de Repositorios - OD | `repo-matrix` | Añade columna `Proyecto Stitch` con ID y enlace seguro `Abrir en Stitch`, preservando las 9 divergencias previas de fila 13. |
| `node_10604907603849960075` | Detalle de Repositorio (`od-svc-core-manager`) - OD | `repository-detail-header`, `repository-detail-stitch-card` *(nuevo)* | Añade enlace `Abrir en Stitch` en cabecera y tarjeta `repository-detail-stitch-card` en columna derecha con edición `OWNER`/`is_system_admin` y bloqueo `ARCHIVED`, preservando las 9 divergencias previas de fila 14. |
| `node_3813525605763018188` | Configuración del Proyecto - OD | `settings-stitch-repositories-card` *(nuevo)*, `settings-nav` | Añade sección `#sec-stitch` (`settings-stitch-repositories-card`) manteniendo intacto `#proj-stitch` legado en `settings-general-card` (`[S3]`) y las divergencias previas de fila 16. |
| `node_3142751962608551881` | Dashboard de Proyectos - OpenData | `project-card` | Añade fila de chips reales `Stitch:` alimentada exclusivamente por `project.stitch_repositories` cuando no está vacío (sin enlaces mock). |

---

## 5. Estrategia de Verificación y SemVer (`[Q3]`, `[Q5]`)

1. **Pruebas unitarias y de integración (`vitest run --testTimeout=15000`)**:
   - `projectValidation.test.ts` (o dentro de `ProjectWizardView.test.tsx`): paridad completa de `normalizeStitchProjectId` y `buildStitchProjectUrl` (ID de 120 chars, `projects/<id>`, trailing slash, URL canónica HTTPS, vacío/`null`, rechazo de `http://`, host ajeno, puerto explícito `:443`/`:8443`, credenciales `user:pass@`/`@`, query `?node-id=...`, fragmento `#...`, espacios, `>120`, `>500`, caracteres inválidos).
   - `projectsServiceRepositories.test.ts`: `updateRepository` con payload parcial (`model_fields_set`: omitir vs string vs `null`) y URL-encoding de `projectRef`/`repoRef`.
   - `ProjectWizardView.test.tsx`: flujo multi-web (`app-web-admin`, `app-web-portal`) con validación, vista previa en Paso 2 y Paso 4, y payload exacto en `POST /api/v1/projects/bootstrap` (incluyendo limpieza al cambiar de `WEB` a `SERVICE`).
   - `RepositoriesMapView.test.tsx`: columna `Proyecto Stitch` con enlace seguro, omisión de URL insegura (`javascript:...`) y con credenciales embebidas (`https://user:pass@stitch.withgoogle.com/projects/123`, `https://@stitch.withgoogle.com/projects/123`), y `—` cuando es `null`.
   - `RepositoryDetailView.test.tsx`: enlace en cabecera (incluyendo omisión ante URL insegura o con credenciales embebidas `user:pass@` / `@`), `repository-detail-stitch-card`, copiar ID, guardar/limpiar `PATCH`, RBAC fail-closed (`OWNER`/admin vs `ARCHITECT`/`DEVELOPER`/`VIEWER`/perfil en error), bloqueo `ARCHIVED`, y errores `403`/`409`/`422`.
   - `ProjectSettingsView.test.tsx`: `settings-stitch-repositories-card`, conteo `X de Y`, vincular/guardar/desvincular/copiar, enlace seguro sin colisión con `#proj-stitch` legado (`[S3]`), bloqueo `ARCHIVED` y no-`OWNER`, y estado vacío/error.
   - `ProjectDashboardView.test.tsx`: preservación del caso sin enlaces mock cuando `stitch_repositories` está ausente/vacío + renderizado de múltiples chips reales con `rel="noopener noreferrer"` y rechazo de URL insegura (`javascript:...`) y con credenciales embebidas (`user:pass@` / `@`).
2. **Compilación y tipos**: `npm run build` (`tsc && vite build`).
3. **SemVer (`[Q5]`)**: bump `MINOR` en `npf-web-core-manager/package.json` (`0.16.0` → `0.17.0`).
4. **Diseño técnico**: actualizar `npf-doc-technical-design/docs/05-frontend-web.md` (§3.1, §3.8, §5.1 —filas 4, 5, 13, 14, 16 y fila propia para `node_8547544683912100036` actualizando el conteo del encabezado de `19` a `20` canónicas— y §5.2).
