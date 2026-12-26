# ci-gitflow-release Specification

## Purpose

TBD - created by archiving change gitflow-ci-workflow-alignment. Update Purpose after archive.

## Requirements

### Requirement: Gitflow CI verification and idempotent tag-only release workflow
`.github/workflows/semver.yml` in `npf-web-core-manager` SHALL verify Pull Requests targeting `develop` and `main` and pushes to `main` via `npm run build`, and SHALL idempotently publish tag `v${VERSION}` on `push` to `main` after verifying `package.json` matches `src/version.ts` (`APP_VERSION`) without creating extra bot commits.

#### Scenario: CI workflow triggers on develop/main PRs and tags main without bot commits
- **GIVEN** `.github/workflows/semver.yml` in `npf-web-core-manager`
- **WHEN** parsed as YAML
- **THEN** `pull_request` triggers on `develop` and `main` running job `verify` (`npm run build`)
- **AND** `tag-release` runs only on `push` to `main` after `verify` and pushes tag `v${VERSION}` only if absent
- **AND** `manual-bump` remains available under `workflow_dispatch`
