# Spec Delta: `change-inspection-and-story-detail-ui` (`NPF-36.2`)

## ADDED Requirements

### Requirement: Artifact Approval Source Audit Badge and HUMAN_WEB Submission
`changesService.approveArtifact` and `changesService.requestArtifactChanges` SHALL default `approval_source` to `"HUMAN_WEB"`. `ChangeInspectPanel` and `OpenSpecArtifactReadOnlyViewer` SHALL render `data-container="artifact-approval-source-badge"` contextualized by `review_status`, hiding it when `approval_source` is `null` or `UNREVIEWED` (`[D2]`, `[A4]`).

#### Scenario: Web approve and request-changes send HUMAN_WEB source
- **GIVEN** an authenticated `ARCHITECT` triggers `"Validar y aprobar"` or `"Solicitar cambios"` from any web view (`ChangeInspectPanel`, `StoryDetailSheet`, or `ProjectOperationsDashboard`)
- **WHEN** `changesService.approveArtifact` or `changesService.requestArtifactChanges` executes without an explicit override
- **THEN** `POST .../approve` sends JSON body `{ approval_source: "HUMAN_WEB" }`
- **AND** `POST .../request-changes` sends JSON body `{ reason: "<reason>", approval_source: "HUMAN_WEB" }`

#### Scenario: Contextual badge renders for APPROVED and NEEDS_CHANGES sources
- **GIVEN** an artifact is `APPROVED` with `approval_source: "REVIEWER_AGENT"` (and `approved_by: null`) and another is `NEEDS_CHANGES` with `approval_source: "HUMAN_WEB"`
- **WHEN** `ChangeInspectPanel` or `OpenSpecArtifactReadOnlyViewer` renders both artifacts
- **THEN** the first renders `artifact-approval-source-badge` with `"Aprobado · Agente revisor (REVIEWER_AGENT)"` even without an actor summary
- **AND** the second renders `artifact-approval-source-badge` with `"Ajustes · Web (HUMAN_WEB)"` using distinct warning/error styling

#### Scenario: Badge covers AUTO_POLICY and SERVICE_TOKEN and hides on UNREVIEWED or pre-022 null
- **GIVEN** artifacts with `APPROVED` + `"AUTO_POLICY"`, `APPROVED` + `"SERVICE_TOKEN"`, `APPROVED` + `null` (pre-`022`), and `UNREVIEWED` + `null`
- **WHEN** the artifact panels render
- **THEN** `"AUTO_POLICY"` and `"SERVICE_TOKEN"` display distinct Spanish source badges with enum code
- **AND** no `artifact-approval-source-badge` is rendered when `approval_source` is `null` or `review_status` is `"UNREVIEWED"`

#### Scenario: Stale APPROVED artifact retains origin badge alongside stale banner
- **GIVEN** an artifact has `review_status: "APPROVED"`, `is_approval_stale: true`, and `approval_source: "HUMAN_WEB"`
- **WHEN** `ChangeInspectPanel` renders the panel
- **THEN** both `artifact-stale-banner` and `artifact-approval-source-badge` (`"Aprobado · Web (HUMAN_WEB)"`) are visible
