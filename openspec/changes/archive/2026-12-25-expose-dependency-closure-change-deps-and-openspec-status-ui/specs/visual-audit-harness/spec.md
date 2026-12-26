## ADDED Requirements

### Requirement: Visual Audit Coverage for NPF-43.2 Containers and Fixtures
`e2e/visual-audit/manifest.ts` and `fixtures.ts` SHALL include `change-dependencies-panel` (`06-change-inspect`), `openspec-version-status-badge` (`01-dashboard`, `07-repositories-map`, `08-repository-detail`), and synthetic `NPF-38`/`NPF-39` payload fields without breaking live-network isolation (`[A4]`, `[S1]`, `[Q3]`).

#### Scenario: Visual audit verifies new containers cleanly
- **GIVEN** `e2e/visual-audit/fixtures.ts` seeds `dependency_closure_mode`, `depends_on_changes`, and `openspec_version_status` across mock payloads
- **WHEN** `npm run test:visual-audit` executes across all 10 routes
- **THEN** `01-dashboard`, `06-change-inspect`, `07-repositories-map`, and `08-repository-detail` report `status: "passed"` with the new containers visible and zero unmocked requests

### Requirement: SemVer MINOR Bump to 0.22.0 Aligned Across Package Files and APP_VERSION
`npf-web-core-manager` SHALL bump its version from `0.21.0` to `0.22.0` (`MINOR` pre-`1.0.0`, `[Q5]`, `[Q4]`) consistently in `package.json`, `package-lock.json` (root and `packages[""]`), and `src/version.ts` (`APP_VERSION`), syncing `npf-doc-technical-design/docs/01-arquitectura.md:33`.

#### Scenario: All version declarations report 0.22.0 consistently
- **GIVEN** `NPF-43.2` implementation is complete
- **WHEN** inspecting `package.json`, `package-lock.json`, `src/version.ts`, and `npf-doc-technical-design/docs/01-arquitectura.md:33`
- **THEN** all four references declare `0.22.0` consistently
- **AND** the integration commit message note includes `[skip ci]`
