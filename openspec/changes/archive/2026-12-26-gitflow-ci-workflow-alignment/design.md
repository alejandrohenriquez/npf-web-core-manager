# Design: Alineación de CI Workflow con Gitflow (`NPF-58.4`)

- **Historia**: `NPF-58`
- **Change**: `NPF-58.4` (`npf-web-core-manager`)
- **Principios**: `[Q6]`, `[Q5]`, `[Q4]`, `[Q3]`, `[S1]`
- **Rama Gitflow**: `feature/NPF-58.4-gitflow-ci-workflow-alignment` (`base_branch: develop`)
- **Impacto SemVer esperado**: `PATCH` (próximo `release/v0.22.1`; sin bump en esta rama `feature/*`).
- **UI / Stitch (`[A4]`)**: no aplica (solo `.github/workflows/semver.yml`, cero cambios en `src/`).

## Diseño del Workflow `.github/workflows/semver.yml`

- `on.pull_request.branches`: `["develop", "main"]`
- `on.push.branches`: `["main"]`
- `on.workflow_dispatch.inputs.bump`: `patch | minor | major`
- Job `verify`: Node 24, `npm install --no-audit --no-fund`, `npm run build`.
- Job `tag-release`: `needs: verify`, `if: github.event_name == 'push' && github.ref == 'refs/heads/main' && github.actor != 'github-actions[bot]'`, valida `package.json` (`version`) == `src/version.ts` (`APP_VERSION`), crea y empuja tag `v${VERSION}` solo si no existe en `origin` (sin commits bot).
- Job `manual-bump`: `if: github.event_name == 'workflow_dispatch'`, conserva bump manual explícito.
