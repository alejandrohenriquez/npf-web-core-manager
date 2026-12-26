export interface ProjectStitchRepositorySummary {
  repository_id: string;
  repository_name: string;
  repo_type: ProjectRepository['repo_type'];
  stitch_project_id: string;
  stitch_project_url: string;
}

export type OpenSpecVersionStatus = 'UP_TO_DATE' | 'OUTDATED' | 'PARTIAL' | 'UNKNOWN';
export type RepositoryOpenSpecVersionStatus = 'UP_TO_DATE' | 'OUTDATED' | 'UNKNOWN';

export interface Project {
  id: string;
  key: string;
  name: string;
  description?: string;
  workspace_path?: string | null;
  stitch_project_url?: string | null;
  stitch_repositories?: ProjectStitchRepositorySummary[];
  status: 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
  story_sequence: number;
  epic_sequence: number;
  progress_pct: number | null;
  ungrouped_changes_count: number;
  open_questions_count: number;
  constitution_repository_id?: string | null;
  constitution_repository_name?: string | null;
  has_constitution?: boolean;
  constitution_sha256?: string | null;
  repositories_count?: number;
  synced_repositories_count?: number;
  stories_completed_count?: number;
  stories_total_count?: number;
  openspec_version?: string | null;
  is_openspec_outdated?: boolean;
  openspec_version_status?: OpenSpecVersionStatus;
  openspec_up_to_date_repositories_count?: number;
  openspec_outdated_repositories_count?: number;
  openspec_unknown_repositories_count?: number;
  last_synced_at?: string | null;
  created_at: string;
  updated_at: string;
}

export type WatcherHealthStatus = 'ONLINE' | 'STALE' | 'OFFLINE';

export interface ProjectsSummaryResponse {
  total_projects_count: number;
  active_projects_count: number;
  connected_repositories_count: number;
  synced_repositories_count: number;
  open_questions_count: number;
  blocking_questions_count: number;
  stories_completed_count: number;
  stories_total_count: number;
  outdated_projects_count: number;
  openspec_version_status?: OpenSpecVersionStatus;
  openspec_up_to_date_repositories_count?: number;
  openspec_outdated_repositories_count?: number;
  openspec_unknown_repositories_count?: number;
  up_to_date_projects_count?: number;
  partial_projects_count?: number;
  unknown_projects_count?: number;
  target_openspec_version: string | null;
  last_sync_at: string | null;
  watcher_status: WatcherHealthStatus;
  watcher_last_heartbeat_at: string | null;
  watcher_version: string | null;
}

export interface ListProjectsParams {
  limit?: number;
  offset?: number;
  q?: string;
  status?: 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
  openspec_outdated?: boolean;
}

export type ConstitutionPrincipleCategory = 'D' | 'A' | 'S' | 'Q';

export type ConstitutionCategoryFilter = 'ALL' | ConstitutionPrincipleCategory | 'PROHIBITIONS';

export interface ConstitutionMetadataResponse {
  version: string | null;
  status: string | null;
  effective_date: string | null;
  precedence_hierarchy: string[];
  language_convention: string | null;
}

export interface ConstitutionPrincipleResponse {
  id: string;
  category: ConstitutionPrincipleCategory;
  title: string;
  description: string;
  section: string;
  status: string;
  raw_markdown: string;
}

export interface ConstitutionProhibitionResponse {
  id: string;
  index: number;
  text: string;
  references: string[];
  raw_markdown: string;
}

export interface GetProjectConstitutionParams {
  section?: string;
  category?: ConstitutionCategoryFilter;
  q?: string;
}

export interface ConstitutionAmendmentCreateRequest {
  title: string;
  rationale: string;
  proposed_change: string;
  change_slug?: string | null;
  target_section?: string | null;
  target_principles?: string[];
  story_ref?: string | null;
}

export interface ConstitutionAmendmentResponse {
  change_id: string;
  change_key?: string | null;
  change_slug: string;
  change_ref: string;
  story_id?: string | null;
  story_key?: string | null;
  repository_id: string;
  repository_name: string;
  phase: string;
  sync_state: string;
  origin: string;
  proposal_draft_markdown: string;
  openspec_command: string;
  created_at: string;
}

export interface ProjectConstitutionResponse {
  project_key: string;
  has_constitution: boolean;
  repository_id?: string | null;
  repository_name?: string | null;
  rel_path?: string | null;
  source_sha256?: string | null;
  synced_at?: string | null;
  sections: string[];
  content?: string | null;
  metadata?: ConstitutionMetadataResponse | null;
  principles?: ConstitutionPrincipleResponse[];
  prohibitions?: ConstitutionProhibitionResponse[];
  active_principles_count?: number;
  prohibitions_count?: number;
  counts_by_category?: Record<ConstitutionPrincipleCategory | 'PROHIBITIONS', number>;
}

export type RepositoryGitHubStatus = 'NOT_CONNECTED' | 'CONNECTED' | 'SYNCING' | 'ERROR';

export interface AppliedChangesSummary {
  total: number;
  in_main: number;
  in_pr: number;
  applied_today: number;
}

export interface AppliedChangeBrief {
  id: string;
  key?: string | null;
  change_slug: string;
  phase: string;
  origin: string;
  story_key?: string | null;
  completed_at?: string | null;
  synced_at?: string | null;
}

export interface RepositoryPublishedArtifact {
  id?: string | null;
  external_id?: string | null;
  artifact_type: string;
  name: string;
  version?: string | null;
  tag_name?: string | null;
  url?: string | null;
  commit_sha?: string | null;
  change_id?: string | null;
  published_at?: string | null;
  metadata?: Record<string, unknown>;
}

export interface RepositoryPullRequest {
  id?: string | null;
  change_id?: string | null;
  number: number;
  title: string;
  state: string;
  is_draft: boolean;
  is_ready_to_merge: boolean;
  mergeable_state?: string | null;
  url?: string | null;
  source_branch?: string | null;
  target_branch?: string | null;
  head_sha?: string | null;
  author_login?: string | null;
  merged_at?: string | null;
  closed_at?: string | null;
  updated_at?: string | null;
}

export interface RepositoryCiCheck {
  id?: string | null;
  external_check_id?: string | null;
  commit_sha?: string | null;
  name: string;
  status: string;
  conclusion?: string | null;
  duration_seconds?: number | null;
  url?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
}

export interface ProjectRepository {
  id: string;
  project_id: string;
  name: string;
  repo_type: 'SERVICE' | 'WORKER' | 'JOB' | 'CLI' | 'BFF' | 'LIB' | 'WEB' | 'DOC' | 'INFRA' | 'MCP' | 'TOOL' | 'TEMPLATE' | 'OTHER';
  repo_path?: string;
  stitch_project_id?: string | null;
  stitch_project_url?: string | null;
  exclude_from_graph?: boolean;
  specs_count: number;
  specs_inventory: string[];
  coverage_pct?: number | null;
  openspec_version?: string | null;
  openspec_version_status?: RepositoryOpenSpecVersionStatus;
  last_scanned_at?: string | null;
  applied_changes?: AppliedChangesSummary;
  recent_applied_changes?: AppliedChangeBrief[];
  github_status?: RepositoryGitHubStatus;
  github_url?: string | null;
  description?: string | null;
  default_branch?: string | null;
  active_branch?: string | null;
  last_commit_sha?: string | null;
  last_commit_at?: string | null;
  latest_artifact?: RepositoryPublishedArtifact | null;
  created_at: string;
  updated_at?: string;
}

export interface RepositoryMapSummaryResponse {
  total_repositories_count: number;
  active_repositories_count: number;
  synced_repositories_count: number;
  applied_changes_total: number;
  applied_changes_in_main: number;
  applied_changes_in_pr: number;
  applied_changes_today: number;
  latest_artifact?: RepositoryPublishedArtifact | null;
  github_status_counts: Record<RepositoryGitHubStatus, number>;
}

export interface RepositoryDetailResponse extends ProjectRepository {
  changes: Change[];
  active_pr?: RepositoryPullRequest | null;
  ci_checks: RepositoryCiCheck[];
  published_artifacts: RepositoryPublishedArtifact[];
}

export interface ListRepositoriesParams {
  q?: string;
  github_status?: 'ALL' | RepositoryGitHubStatus;
}

export interface GitHubSyncRequest {
  include_packages?: boolean;
  branch?: string | null;
}

export interface GitHubRepositorySyncResult {
  repository_id: string;
  repository_name: string;
  github_status: RepositoryGitHubStatus;
  github_url?: string | null;
  default_branch?: string | null;
  active_branch?: string | null;
  last_commit_sha?: string | null;
  last_commit_at?: string | null;
  pull_requests_synced: number;
  ci_checks_synced: number;
  artifacts_synced: number;
  notifications_created: number;
  synced_at: string;
  error?: string | null;
}

export interface GitHubProjectSyncResponse {
  status: 'synced' | 'partial' | 'failed';
  project_key: string;
  synced_at: string;
  repositories_count: number;
  synced_count: number;
  failed_count: number;
  pull_requests_synced: number;
  ci_checks_synced: number;
  artifacts_synced: number;
  notifications_created: number;
  results: GitHubRepositorySyncResult[];
}

export interface Epic {
  id: string;
  project_id: string;
  epic_number: number;
  key: string;
  title: string;
  description?: string;
  color: string;
  status: 'OPEN' | 'DONE' | 'ARCHIVED';
  stories_count?: number;
  stories_done_count?: number;
}

export type TaskStatus = 'READY' | 'APPLYING' | 'DONE';

export type ArtifactsReviewStatus =
  | 'NONE'
  | 'UNREVIEWED'
  | 'APPROVED'
  | 'STALE'
  | 'NEEDS_CHANGES';

export interface ActorSummary {
  id: string;
  username: string;
  full_name: string;
  name: string;
  primary_role: string;
  project_role?: string | null;
  role: string;
}

export interface ArtifactsReviewSummary {
  status: ArtifactsReviewStatus;
  total_count: number;
  approved_count: number;
  unreviewed_count: number;
  needs_changes_count: number;
  stale_count: number;
  key_artifacts_approved: boolean;
}

export interface TaskItem {
  id: string;
  change_id: string;
  task_code?: string;
  section?: string;
  title: string;
  description?: string;
  is_completed: boolean;
  status?: TaskStatus;
  position: number;
  synced_at: string;
}

export type ApprovalMode = 'HUMAN' | 'REVIEWER_AGENT' | 'AUTO_POLICY';

export type DependencyClosureMode = 'DONE_ONLY' | 'INCLUDE_IN_REVIEW';

export interface ChangeDependencyItem {
  id: string;
  key?: string | null;
  change_slug: string;
  repository_name?: string | null;
  ref: string;
  phase: string;
  is_closed: boolean;
  is_pending: boolean;
}

export type ArtifactApprovalSource =
  | 'HUMAN_WEB'
  | 'REVIEWER_AGENT'
  | 'AUTO_POLICY'
  | 'SERVICE_TOKEN';

export type QuestionAnswerSource =
  | 'HUMAN_WEB'
  | 'AUTO_RECOMMENDED'
  | 'SERVICE_TOKEN';

export interface ChangeArtifact {
  id: string;
  change_id: string;
  artifact_id: string;
  rel_path: string;
  content: string;
  source_sha256: string;
  review_status: 'UNREVIEWED' | 'APPROVED' | 'NEEDS_CHANGES';
  approved_sha256?: string;
  is_approval_stale?: boolean;
  approved_by_user_id?: string | null;
  approved_by?: ActorSummary | null;
  approved_at?: string | null;
  approval_source?: ArtifactApprovalSource | null;
  requested_changes_reason?: string | null;
  requested_changes_by_user_id?: string | null;
  requested_changes_by?: ActorSummary | null;
  requested_changes_at?: string | null;
  reviewed_by?: ActorSummary | null;
  synced_at: string;
}

export interface Change {
  id: string;
  project_id: string;
  story_id?: string;
  story_key?: string | null;
  story_title?: string | null;
  epic_key?: string | null;
  epic_title?: string | null;
  repository_id: string;
  repository_name?: string;
  repo_type?: string;
  key?: string;
  change_number?: number;
  name: string;
  change_slug: string;
  archived_folder?: string;
  phase: 'PENDING' | 'PLANNING' | 'READY' | 'BLOCKED' | 'APPLYING' | 'VERIFYING' | 'ARCHIVED' | 'CANCELLED';
  sync_state: 'NOT_CREATED' | 'SYNCED' | 'MISSING';
  origin: 'NATIVE' | 'IMPORTED_ACTIVE' | 'IMPORTED_ARCHIVE';
  is_planning_complete: boolean;
  skip_specs: boolean;
  artifact_status: Record<string, string>;
  tasks_total: number;
  tasks_completed: number;
  open_questions_count: number;
  cited_principles?: string[];
  specs_count?: number;
  artifacts_review_summary?: ArtifactsReviewSummary;
  last_pulse_at?: string | null;
  last_agent_name?: string | null;
  openspec_version?: string | null;
  synced_at?: string;
  completed_at?: string | null;
  depends_on_changes?: ChangeDependencyItem[];
  depends_on_change_refs?: string[];
  change_dependencies_total?: number;
  change_dependencies_closed_count?: number;
  pending_change_dependencies_count?: number;
  pending_change_dependencies?: string[];
  closed_change_dependencies?: string[];
  artifacts?: ChangeArtifact[];
  tasks?: TaskItem[];
}

export interface ListChangesParams {
  ungrouped?: boolean;
  repository_name?: string;
  origin?: Change['origin'];
  phase?: Change['phase'];
  q?: string;
  limit?: number;
  offset?: number;
}

export interface GroupChangesIntoStoryPayload {
  change_ids: string[];
  title: string;
  description?: string;
  acceptance_criteria?: string;
  priority?: StoryPriority;
  epic_ref?: string;
  external_refs?: string[];
  depends_on?: string[];
}

export interface ArtifactApprovePayload {
  approval_source?: ArtifactApprovalSource;
}

export interface ArtifactRequestChangesPayload {
  reason: string;
  approval_source?: ArtifactApprovalSource;
}

export type StoryPipelineStage =
  | 'PENDING'
  | 'PLANNING'
  | 'BLOCKED'
  | 'READY'
  | 'APPLYING'
  | 'VERIFYING'
  | 'DONE'
  | 'CANCELLED';

export type StoryPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface StoriesListParams {
  epic_ref?: string;
  repository_name?: string;
  pipeline_stage?: StoryPipelineStage;
  status?: Story['status'];
  q?: string;
  priority?: StoryPriority;
  external_ref?: string;
  has_open_questions?: boolean;
  limit?: number;
  offset?: number;
}

export interface StoryCreatePayload {
  title: string;
  description?: string;
  acceptance_criteria?: string;
  priority?: StoryPriority;
  epic_ref?: string;
  external_refs?: string[];
  target_repositories?: (string | { repository_name: string; change_slug?: string })[];
  depends_on?: string[];
}

export interface StoryDependencyItem {
  id: string;
  key: string;
  title: string;
  status: 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE' | 'CANCELLED';
  is_closed: boolean;
  is_pending: boolean;
}

export interface Story {
  id: string;
  project_id: string;
  key: string;
  story_number: number;
  change_sequence: number;
  title: string;
  description?: string;
  acceptance_criteria?: string;
  external_refs: string[];
  status: 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE' | 'CANCELLED';
  pipeline_stage?: StoryPipelineStage;
  priority: StoryPriority;
  position: number;
  epic?: Epic;
  tasks_total: number;
  tasks_completed: number;
  progress_pct: number;
  task_progress?: {
    completed: number;
    total: number;
    percentage: number;
  };
  open_questions_count: number;
  depends_on?: StoryDependencyItem[];
  depends_on_keys?: string[];
  dependencies_total?: number;
  dependencies_closed_count?: number;
  pending_dependencies_count?: number;
  pending_dependency_keys?: string[];
  closed_dependency_keys?: string[];
  changes: Change[];
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export type QuestionStatus = 'OPEN' | 'ANSWERED' | 'APPLIED' | 'DISMISSED';

export type QuestionStatusFilter = 'ALL' | QuestionStatus;

export type QuestionPhase = 'DISCOVERY' | 'PROPOSAL' | 'SPECS' | 'DESIGN' | 'TASKS' | 'APPLY';

export interface QuestionSummaryResponse {
  ALL: number;
  OPEN: number;
  ANSWERED: number;
  APPLIED: number;
  DISMISSED: number;
}

export interface QuestionsListParams {
  status?: QuestionStatusFilter;
  project_key?: string;
  repository_name?: string;
  story_ref?: string;
  change_ref?: string;
  is_blocking?: boolean;
  phase?: 'ALL' | QuestionPhase;
  q?: string;
}

export interface QuestionsSummaryParams {
  project_key?: string;
  repository_name?: string;
  story_ref?: string;
  change_ref?: string;
  is_blocking?: boolean;
  phase?: 'ALL' | QuestionPhase;
  q?: string;
}

export interface QuestionOption {
  id: string;
  label?: string;
  text?: string;
  description?: string;
  is_recommended?: boolean;
}

export interface QuestionAnswerPayload {
  selected_options?: any[];
  answer_text?: string;
  answer_source?: QuestionAnswerSource;
}

export interface OpenQuestion {
  id: string;
  project_id?: string | null;
  project_key?: string | null;
  story_id?: string | null;
  story_key?: string | null;
  change_id?: string | null;
  change_key?: string | null;
  repository_name?: string | null;
  phase: QuestionPhase;
  question_type: 'SINGLE_SELECT' | 'MULTI_SELECT' | 'FREE_TEXT';
  question_text: string;
  question?: string | null;
  context?: string | null;
  is_blocking: boolean;
  options: QuestionOption[];
  selected_options?: any[] | null;
  answer_text?: string | null;
  status: QuestionStatus;
  asked_by: 'ANTIGRAVITY' | 'USER' | string;
  answered_by_user_id?: string | null;
  answered_by?: ActorSummary | null;
  answer_source?: QuestionAnswerSource | null;
  created_at: string;
  answered_at?: string | null;
  applied_at?: string | null;
  applied_note?: string | null;
  applied_files?: string[];
}

export interface StoryLog {
  id: string;
  story_id: string;
  change_id?: string;
  author_type: 'USER' | 'ANTIGRAVITY' | 'SYSTEM';
  log_type: 'COMMENT' | 'PROGRESS' | 'STATUS_CHANGE' | 'QUESTION_ANSWERED' | 'BLOCKER';
  content: string;
  metadata?: Record<string, any>;
  created_at: string;
}


export interface RepositoryServiceAlias {
  id: string;
  project_id: string;
  service_key: string;
  target_repository_id: string;
  target_repository_name: string;
  created_at: string;
  updated_at: string;
}

export interface RepositoryGraphNode {
  id: string;
  name: string;
  repo_type: string;
  specs_count: number;
  specs_inventory: string[];
  is_unresolved: boolean;
}

export interface RepositoryGraphEdgeDetail {
  service_key: string;
  endpoints_count: number;
  resolution_method: string;
  source_file?: string;
}

export interface RepositoryGraphEdge {
  id: string;
  source_id: string;
  target_id: string;
  endpoints_count: number;
  service_keys: string[];
  resolution_methods: string[];
  details: RepositoryGraphEdgeDetail[];
}

export interface RepositoryGraphResponse {
  project_key: string;
  nodes: RepositoryGraphNode[];
  edges: RepositoryGraphEdge[];
  aliases: RepositoryServiceAlias[];
}

export interface DashboardPendingStoryItem {
  id: string;
  key: string;
  title: string;
  status: 'BACKLOG' | 'TODO';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  epic?: Epic;
  changes_count: number;
  tasks_total: number;
  tasks_completed: number;
  progress_pct: number;
  open_questions_count: number;
  pending_dependencies_count: number;
  updated_at: string;
}

export interface DashboardCompletedStoryItem {
  id: string;
  key: string;
  title: string;
  status: 'DONE';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  epic?: Epic;
  tasks_total: number;
  tasks_completed: number;
  completed_at?: string | null;
  finished_at: string;
  is_estimated_time: boolean;
}

export interface DashboardCompletedChangeItem {
  id: string;
  key?: string | null;
  change_slug: string;
  phase: 'ARCHIVED' | 'VERIFYING';
  repository_name?: string | null;
  repo_type?: string | null;
  story_id?: string | null;
  story_key?: string | null;
  story_title?: string | null;
  tasks_total: number;
  tasks_completed: number;
  completed_at?: string | null;
  finished_at: string;
  is_estimated_time: boolean;
}

export interface NextWorkExclusionSummary {
  blocked_questions: number;
  pending_dependencies: number;
  unapproved_or_stale: number;
  planning_or_pending: number;
  verifying_ready_to_archive: number;
  empty_tasks: number;
}

export interface NextWorkCandidate {
  story_id?: string | null;
  story_key?: string | null;
  story_title?: string | null;
  story_priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  change_id: string;
  change_key?: string | null;
  change_slug: string;
  repository_name?: string | null;
  phase: string;
  tasks_completed: number;
  tasks_total: number;
  next_task: TaskItem;
  artifact_paths: string[];
}

export interface NextWorkResponse {
  project_key: string;
  eligible: boolean;
  require_approval: boolean;
  dependency_closure_mode?: DependencyClosureMode;
  selection_reason?: string | null;
  message: string;
  selected: NextWorkCandidate | null;
  exclusions: NextWorkExclusionSummary;
  has_constitution: boolean;
  constitution_repository_name?: string | null;
  constitution_sha256?: string | null;
}

export type DashboardReviewItemKind =
  | 'BLOCKING_QUESTION'
  | 'ARTIFACT_APPROVAL'
  | 'STALLED_CHANGE'
  | 'VERIFYING_ARCHIVE'
  | 'ANSWERED_QUESTION'
  | 'PENDING_DEPENDENCY'
  | 'PLANNING_INCOMPLETE';

export interface DashboardReviewItem {
  id: string;
  kind: DashboardReviewItemKind;
  severity: 'HIGH' | 'MEDIUM';
  title: string;
  detail?: string | null;
  story_id?: string | null;
  story_key?: string | null;
  story_title?: string | null;
  change_id?: string | null;
  change_key?: string | null;
  change_slug?: string | null;
  change_phase?: string | null;
  repository_name?: string | null;
  artifact_id?: string | null;
  artifact_rel_path?: string | null;
  artifact_review_state?: 'UNREVIEWED' | 'STALE' | 'NEEDS_CHANGES' | null;
  question_id?: string | null;
  pending_dependency_keys: string[];
  created_at?: string | null;
}

export type DashboardExecutionState =
  | 'IN_PROGRESS'
  | 'READY'
  | 'NEEDS_APPROVAL'
  | 'BLOCKED_QUESTION'
  | 'VERIFYING'
  | 'PLANNING'
  | 'PENDING'
  | 'BLOCKED_DEPENDENCY';

export interface DashboardExecutionQueueItem {
  id: string;
  key: string;
  title: string;
  status: 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW';
  pipeline_stage?: StoryPipelineStage;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  queue_position: number;
  execution_state: DashboardExecutionState;
  is_next_work: boolean;
  epic?: Epic;
  changes_count: number;
  tasks_total: number;
  tasks_completed: number;
  progress_pct: number;
  open_questions_count: number;
  pending_dependencies_count: number;
  pending_dependency_keys: string[];
  updated_at: string;
}

export interface DashboardHumanAttention {
  total: number;
  open_questions_count: number;
  pending_approvals_count: number;
  stalled_changes_count: number;
  items: DashboardReviewItem[];
}

export interface DashboardActiveChangeHealth {
  change_id: string;
  change_key?: string | null;
  change_slug: string;
  phase: string;
  repository_name?: string | null;
  tasks_completed: number;
  tasks_total: number;
  started_at?: string | null;
  last_progress_at?: string | null;
  elapsed_seconds: number;
  is_stalled: boolean;
  story_id?: string | null;
  story_key?: string | null;
  story_title?: string | null;
  story_tasks_completed: number;
  story_tasks_total: number;
  story_progress_pct: number;
  artifact_status?: Record<string, string>;
  agent_name?: string | null;
}

export interface DashboardEngineHealth {
  status: 'ACTIVE' | 'STALLED' | 'IDLE' | 'BLOCKED';
  threshold_seconds: number;
  active_agents_count?: number;
  active_change?: DashboardActiveChangeHealth | null;
  active_changes?: DashboardActiveChangeHealth[];
}

export interface DashboardPhaseBreakdown {
  phase: string;
  stories_count: number;
  changes_count: number;
  tasks_total: number;
  tasks_completed: number;
}

export interface DashboardProgressSummary {
  stories_done: number;
  stories_active: number;
  stories_planning: number;
  stories_pending?: number;
  stories_blocked_dep: number;
  stories_blocked_human: number;
  stories_total: number;
  tasks_completed: number;
  tasks_total: number;
  unestimated_stories_count: number;
  phase_distribution?: DashboardPhaseBreakdown[];
}

export interface DashboardRepositoryCoverageItem {
  repository_id: string;
  repository_name: string;
  repo_type: string;
  has_openspec: boolean;
  specs_count: number;
  coverage_pct?: number | null;
  active_changes_count: number;
  archived_changes_count: number;
  openspec_version?: string | null;
  last_scanned_at?: string | null;
}

export interface DashboardThroughputBucket {
  bucket_start: string;
  label: string;
  tasks_completed: number;
  changes_completed: number;
  stories_completed: number;
}

export interface DashboardThroughput {
  window_24h: DashboardThroughputBucket[];
  window_7d: DashboardThroughputBucket[];
  tasks_completed_24h: number;
  tasks_completed_7d: number;
  changes_completed_24h: number;
  changes_completed_7d: number;
  stories_completed_24h: number;
  stories_completed_7d: number;
  tasks_completed_prev_7d?: number;
  changes_completed_prev_7d?: number;
  stories_completed_prev_7d?: number;
  tasks_per_hour_24h: number;
  tasks_per_day_7d: number;
  trend_pct: number;
  trend_direction: 'UP' | 'DOWN' | 'FLAT';
  trend_7d_pct?: number;
  trend_7d_direction?: 'UP' | 'DOWN' | 'FLAT';
  avg_change_cycle_minutes?: number | null;
}

export interface ProjectDashboardResponse {
  project_id: string;
  project_key: string;
  project_name: string;
  pending_total: number;
  backlog_count: number;
  todo_count: number;
  in_progress_count: number;
  in_review_count: number;
  open_questions_count: number;
  blocking_questions_count: number;
  pending_stories: DashboardPendingStoryItem[];
  last_completed_story: DashboardCompletedStoryItem | null;
  recent_completed_stories: DashboardCompletedStoryItem[];
  last_completed_change: DashboardCompletedChangeItem | null;
  recent_completed_changes: DashboardCompletedChangeItem[];
  next_work?: NextWorkResponse | null;
  review_items_count: number;
  review_items: DashboardReviewItem[];
  execution_queue: DashboardExecutionQueueItem[];
  human_attention?: DashboardHumanAttention;
  pipeline_pending_items?: DashboardReviewItem[];
  dependency_waits?: DashboardReviewItem[];
  engine_health?: DashboardEngineHealth;
  progress_summary?: DashboardProgressSummary;
  throughput?: DashboardThroughput;
  repository_coverage?: DashboardRepositoryCoverageItem[];
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  detail?: unknown;
}

export type ProjectRole = 'OWNER' | 'ARCHITECT' | 'DEVELOPER' | 'VIEWER';

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface AuthUserSummary {
  id: string;
  username: string;
  email: string;
  full_name: string;
  primary_role: string;
  timezone: string;
  is_active: boolean;
  is_system_admin: boolean;
  notify_blocking_questions?: boolean;
  confirm_on_design_approval?: boolean;
  must_change_password?: boolean;
}

export interface UserProjectMembershipSummary {
  project_id: string;
  project_key: string;
  project_name: string;
  project_status: string;
  role: ProjectRole;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface UserProfileResponse {
  id: string;
  username: string;
  email: string;
  full_name: string;
  primary_role: string;
  timezone: string;
  is_active: boolean;
  is_system_admin: boolean;
  notify_blocking_questions: boolean;
  confirm_on_design_approval: boolean;
  must_change_password?: boolean;
  project_memberships: UserProjectMembershipSummary[];
  created_at: string;
  updated_at: string;
}

export interface UserResponse extends UserProfileResponse {}

export interface ListUsersParams {
  limit?: number;
  offset?: number;
  q?: string;
  is_active?: boolean;
}

export interface AdminUserCreateRequest {
  username: string;
  email: string;
  password: string;
  full_name?: string;
  primary_role?: string;
  timezone?: string;
  is_active?: boolean;
  is_system_admin?: boolean;
  notify_blocking_questions?: boolean;
  confirm_on_design_approval?: boolean;
  must_change_password?: boolean;
}

export interface AdminUserUpdateRequest extends UserProfileUpdateRequest {
  is_active?: boolean;
  is_system_admin?: boolean;
}

export interface AdminResetPasswordRequest {
  new_password: string;
  must_change_password?: boolean;
}

export interface AdminResetPasswordResponse {
  status: string;
  user_id: string;
  revoked_sessions_count: number;
  must_change_password: boolean;
}

export interface UserProfileUpdateRequest {
  full_name?: string;
  email?: string;
  primary_role?: string;
  timezone?: string;
  notify_blocking_questions?: boolean;
  confirm_on_design_approval?: boolean;
}

export interface UserSessionResponse {
  id: string;
  user_id: string;
  remember_me: boolean;
  is_current: boolean;
  expires_at: string;
  refresh_expires_at: string;
  revoked_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChangePasswordRequest {
  current_password: string;
  new_password: string;
}

export interface ChangePasswordResponse {
  status: string;
}

export interface AuthTokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_at: string;
  refresh_expires_at: string;
  user: AuthUserSummary;
}

export interface LoginRequest {
  identifier: string;
  password: string;
  remember_me: boolean;
}

export interface RefreshRequest {
  refresh_token: string;
}

export interface LogoutRequest {
  refresh_token?: string | null;
}

export interface StoredAuthSession extends AuthTokenResponse {
  remember_me: boolean;
}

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
  approval_mode: ApprovalMode;
  dependency_closure_mode?: DependencyClosureMode;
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
  approval_mode?: ApprovalMode;
  dependency_closure_mode?: DependencyClosureMode;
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

export type NotificationCategory = 'GITHUB_PR' | 'OPENSPEC_CHANGE' | 'QUESTION' | 'SYSTEM';
export type NotificationSeverity = 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';

export interface NotificationItem {
  id: string;
  project_id: string;
  story_id: string | null;
  change_id: string | null;
  repository_id: string | null;
  question_id: string | null;
  category: NotificationCategory;
  event_type: string;
  severity: NotificationSeverity | string;
  title: string;
  message: string;
  badge_label: string | null;
  story_key: string | null;
  change_key: string | null;
  change_slug: string | null;
  repository_name: string | null;
  metadata: Record<string, unknown>;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface NotificationCounts {
  all: number;
  unread: number;
  GITHUB_PR: number;
  OPENSPEC_CHANGE: number;
  QUESTION: number;
  SYSTEM: number;
}

export interface NotificationOperationalSummary {
  active_blockers_count: number;
  pending_prs_count: number;
  last_synced_at: string | null;
}

export interface NotificationsListResponse extends PaginatedResponse<NotificationItem> {
  counts: NotificationCounts;
  summary: NotificationOperationalSummary;
}

export interface NotificationReadAllResponse {
  project_key: string;
  marked_read_count: number;
  read_at: string;
}

export interface ListNotificationsParams {
  category?: NotificationCategory;
  unread_only?: boolean;
  q?: string;
  limit?: number;
  offset?: number;
}

export type SseEventType =
  | 'openspec.sync.completed'
  | 'story.updated'
  | 'change.updated'
  | 'question.created'
  | 'notification.created'
  | 'stream.reset';

export interface SseEnvelope<T = Record<string, unknown>> {
  id: string | null;
  event: SseEventType;
  project_key: string | null;
  project_id: string | null;
  timestamp: string;
  data: T;
}

export interface StreamTicketResponse {
  ticket: string;
  expires_at: string;
  ttl_seconds: number;
}

export type RealtimeConnectionState =
  | 'IDLE'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'POLLING';

export interface ConstitutionTemplateRule {
  id: string;
  category: 'D' | 'A' | 'S' | 'Q';
  title: string;
  description: string;
}

export interface ConstitutionTemplatePolicies {
  default_branch: string;
  openapi_ci_validation_mode: OpenApiCiValidationMode;
  webhook_retry_policy: WebhookRetryPolicy;
  block_applying_on_open_questions: boolean;
  verify_test_coverage_before_verifying: boolean;
  min_openspec_coverage_pct: number;
  block_merge_on_open_questions: boolean;
}

export interface ConstitutionTemplateResponse {
  id: string;
  name: string;
  description: string;
  is_default: boolean;
  recommended_repo_types: string[];
  default_rules: ConstitutionTemplateRule[];
  default_policies: ConstitutionTemplatePolicies;
  markdown_template: string;
}

export interface RepositoryUpdatePayload {
  exclude_from_graph?: boolean;
  repo_type?: ProjectRepository['repo_type'];
  stitch_project_id?: string | null;
}

export interface BootstrapRepositoryInput {
  name: string;
  repo_type: ProjectRepository['repo_type'];
  repo_path?: string | null;
  stitch_project_id?: string | null;
  specs_count?: number;
  specs_inventory?: string[];
}

export interface ProjectBootstrapRequest {
  key: string;
  name: string;
  description?: string | null;
  workspace_path?: string | null;
  stitch_project_url?: string | null;
  repositories?: BootstrapRepositoryInput[];
  settings?: ProjectSettingsUpdate | null;
  trigger_watcher_sync?: boolean;
}

export type WatcherSyncStatus =
  | 'SYNCED'
  | 'QUEUED'
  | 'NOT_CONFIGURED'
  | 'WORKSPACE_NOT_FOUND'
  | 'UNREACHABLE'
  | 'SKIPPED';

export interface WatcherSyncStatusResponse {
  status: WatcherSyncStatus;
  watcher_url_configured: boolean;
  project_registered: boolean;
  repositories_synced: number | null;
  message: string;
  checked_at: string;
}

export interface ProjectBootstrapResponse {
  project: Project;
  repositories: ProjectRepository[];
  settings: ProjectSettingsResponse;
  watcher_sync: WatcherSyncStatusResponse;
}

// --- Pipeline Telemetry Metrics (NPF-53.2) ---
export type PipelineTelemetryWindow = '7' | '30' | '90' | 'all';
export type PipelineTelemetryWindowKey = '7d' | '30d' | '90d' | 'all';
export type PipelineTelemetryPhase = 'PLANNING' | 'APPLYING' | 'VERIFYING';
export type PipelineBottleneckSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface PhaseDurationMetric {
  phase: PipelineTelemetryPhase;
  sample_count: number;
  avg_seconds: number | null;
  median_seconds: number | null;
  avg_hours: number | null;
  median_hours: number | null;
  active_count: number;
}

export interface PipelineRetryMetrics {
  review_retries_total: number;
  qa_retries_total: number;
  review_rejected_changes_count: number;
  qa_rejected_changes_count: number;
  review_denominator_changes_count: number;
  qa_denominator_changes_count: number;
  review_rejection_rate_pct: number | null;
  qa_rejection_rate_pct: number | null;
}

export interface PipelineThroughputPeriodItem {
  bucket_start: string;
  label: string;
  archived_changes_count: number;
}

export interface PipelineRepositoryMetricsItem {
  repository_id: string;
  repository_name: string;
  repo_type: string;
  archived_changes_count: number;
  active_changes_count: number;
  blocked_changes_count: number;
  review_retries_total: number;
  qa_retries_total: number;
  avg_applying_hours: number | null;
}

export interface PipelineBottleneckSummary {
  phase: PipelineTelemetryPhase | null;
  repository_id: string | null;
  repository_name: string | null;
  reason: string;
  severity: PipelineBottleneckSeverity;
}

export interface AgentDistributionItem {
  agent_name: string | null;
  model: string | null;
  author_type: string;
  executions_count: number;
  share_pct: number;
}

export interface ModelDistributionItem {
  model: string | null;
  is_attributed: boolean;
  executions_count: number;
  share_pct: number;
}

export interface ActiveAgentCountItem {
  agent_name: string;
  changes_count: number;
}

export interface PipelineTelemetryDataQuality {
  total_phase_transitions_in_window: number;
  total_story_logs_in_window: number;
  story_logs_with_model_count: number;
  story_logs_with_agent_count: number;
  has_sufficient_phase_data: boolean;
  has_model_metadata: boolean;
}

export interface PipelineThroughputMetrics {
  archived_changes_total: number;
  archived_changes_prev_window: number | null;
  trend_pct: number | null;
  trend_direction: 'UP' | 'DOWN' | 'FLAT' | null;
  by_period: PipelineThroughputPeriodItem[];
  by_repository: PipelineRepositoryMetricsItem[];
  bottleneck: PipelineBottleneckSummary | null;
}

export interface PipelineMetricsResponse {
  project_id: string;
  project_key: string;
  window_key: PipelineTelemetryWindowKey;
  window_days: number | null;
  window_start: string | null;
  generated_at: string;
  phase_durations: PhaseDurationMetric[];
  retries: PipelineRetryMetrics;
  throughput: PipelineThroughputMetrics;
  agent_distribution: AgentDistributionItem[];
  model_distribution: ModelDistributionItem[];
  active_agents_snapshot: ActiveAgentCountItem[];
  data_quality: PipelineTelemetryDataQuality;
}
