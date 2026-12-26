# Tasks — `gitflow-ci-workflow-alignment` (`NPF-58.4`)

## 1. CI Workflow y Verificación
- [x] 1.1 Actualizar `.github/workflows/semver.yml` con jobs `verify` (`pull_request` a `develop`/`main` + `push` a `main`), `tag-release` idempotente sin commit bot y `manual-bump` (`workflow_dispatch`).
- [x] 1.2 Validar sintaxis YAML de `.github/workflows/semver.yml` y ejecutar `npm run build` en `npf-web-core-manager`.
- [x] 1.3 Archivar en rama `feature/NPF-58.4-gitflow-ci-workflow-alignment`, integrar con `git merge --no-ff` en `develop`, sincronizar watcher y limpiar worktree/rama.
