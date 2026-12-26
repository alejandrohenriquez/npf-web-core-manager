# Proposal: Alineación de CI Workflow con Gitflow (`NPF-58.4`)

- **Historia**: `NPF-58`
- **Change**: `NPF-58.4` (`npf-web-core-manager`)
- **Principios constitucionales**: `[Q6]`, `[Q5]`, `[Q4]`, `[Q3]`, `[S1]` (sin cambios UI; `[A4]` no aplica).
- **Rama Gitflow**: `feature/NPF-58.4-gitflow-ci-workflow-alignment` (desde `develop` → `develop` vía `git merge --no-ff`)
- **Impacto SemVer esperado (`[Q5]`)**: `PATCH` (para el próximo `release/v0.22.1`; sin bump por Change en `feature/*` → `develop`).

## Why

La Constitución `v1.5.0` (`[Q6]`) adopta Gitflow obligatorio y mueve el bump SemVer oficial y los tags `vX.Y.Z` a `release/vX.Y.Z` y `hotfix/vX.Y.Z` (`[Q5]`). El workflow `.github/workflows/semver.yml` de `npf-web-core-manager` aún ejecutaba bump y commit automático del bot en cada push a `main`, sin validar PRs hacia `develop`.

## What Changes

1. Actualizar `.github/workflows/semver.yml`:
   - `verify`: corre en `pull_request` (`develop`, `main`) y `push` (`main`) ejecutando `npm install --no-audit --no-fund`, `npm run build` y tests.
   - `tag-release`: corre solo en `push` a `main` (`needs: verify`), valida coherencia `package.json` vs `src/version.ts` (`APP_VERSION`) y crea/empuja tag anotado `v${VERSION}` de forma idempotente sin commit extra del bot.
   - `manual-bump`: conservado bajo `workflow_dispatch`.
