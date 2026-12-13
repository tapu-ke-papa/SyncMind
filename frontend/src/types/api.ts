// Exact snake_case TypeScript DTOs matching backend/app/schemas/*.py

export interface UserRegisterRequest {
  username: string;
  email: string;
  password: string;
}

export interface UserLoginRequest {
  email: string;
  password: string;
}

export interface UserResponse {
  id: number;
  username: string;
  email: string;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
}

export interface TeamCreateRequest {
  name: string;
  description?: string | null;
}

export interface TeamMemberAddRequest {
  email: string;
}

export interface TeamMemberResponse {
  user_id: number;
  username: string;
  email: string;
  role: string;
  joined_at: string;
}

export interface TeamSummaryResponse {
  id: number;
  name: string;
  description: string | null;
  role: string;
  created_at: string;
}

export interface TeamDetailResponse extends TeamSummaryResponse {
  members: TeamMemberResponse[];
}

export interface ProjectCreateRequest {
  team_id: number;
  name: string;
  description?: string | null;
  github_repo_url?: string | null;
}

export interface ProjectUpdateRequest {
  name?: string;
  description?: string | null;
  github_repo_url?: string | null;
}

export interface ProjectTeamInfo {
  id: number;
  name: string;
  description: string | null;
  created_at: string;
}

export interface ProjectResponse {
  id: number;
  team_id: number;
  name: string;
  description: string | null;
  github_repo_url: string | null;
  created_at: string;
}

export interface ProjectDetailResponse extends ProjectResponse {
  team: ProjectTeamInfo;
}

export interface FastAPIValidationIssue {
  loc?: Array<string | number>;
  msg?: string;
  type?: string;
}

export interface FastAPIErrorBody {
  detail?: string | FastAPIValidationIssue[];
}

export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';

export interface TaskAssigneeResponse {
  id: number;
  username: string;
  email: string;
}

export interface TaskCreateRequest {
  title: string;
  description?: string | null;
  assigned_to?: number | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  due_date?: string | null;
}

export interface TaskUpdateRequest {
  title?: string;
  description?: string | null;
  assigned_to?: number | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  due_date?: string | null;
}

export interface TaskResponse {
  id: number;
  project_id: number;
  created_by: number | null;
  assigned_to: number | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: string | null;
  created_at: string;
  assignee: TaskAssigneeResponse | null;
}

export interface MessageAuthorResponse {
  id: number;
  username: string;
  email: string;
}

export interface MessageResponse {
  id: number;
  project_id: number;
  user_id: number;
  content: string;
  created_at: string;
  user: MessageAuthorResponse;
}

export interface GitHubRepositoryResponse {
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  default_branch: string;
  visibility: string;
  stars_count: number;
  open_issues_count: number;
  updated_at: string;
}

export interface GitHubCommitSummary {
  sha: string;
  message: string;
  author: string;
  timestamp: string | null;
  files_changed: string[];
  diff_summary: string;
}

export interface GitHubPullRequestSummary {
  number: number;
  title: string;
  author: string;
  state: 'open' | 'closed' | 'merged';
  description: string;
  files_changed: string[];
  diff_summary: string;
}

export interface GitHubIssueSummary {
  number: number;
  title: string;
  state: 'open' | 'closed';
  labels: string[];
  body: string;
}

export interface GitHubActivityResponse {
  repo_name: string;
  commits: GitHubCommitSummary[];
  pull_requests: GitHubPullRequestSummary[];
  issues: GitHubIssueSummary[];
}

export interface GitHubRepoTreeEntry {
  path: string;
  size: number;
  is_sensitive: boolean;
}

export interface GitHubLanguageStat {
  extension: string;
  count: number;
}

export interface GitHubRepoHealthIndicators {
  has_readme: boolean;
  has_tests: boolean;
  has_ci_config: boolean;
  has_manifest: boolean;
  has_env_example: boolean;
  sensitive_paths_detected: string[];
  total_files_scanned: number;
}

export interface GitHubRepoTreeResponse {
  repo_name: string;
  branch: string;
  head_sha: string;
  truncated: boolean;
  total_files: number;
  returned_files: number;
  top_directories: string[];
  languages: GitHubLanguageStat[];
  manifests: string[];
  entries: GitHubRepoTreeEntry[];
  health_indicators: GitHubRepoHealthIndicators;
  cached: boolean;
}

export interface GitHubRepoFileResponse {
  repo_name: string;
  branch: string;
  path: string;
  size: number;
  truncated: boolean;
  redacted: boolean;
  content: string;
}

export type AIServiceStatus = 'healthy' | 'unconfigured' | 'unavailable';

export interface AIHealthResponse {
  status: AIServiceStatus;
  configured: boolean;
  reachable: boolean;
  detail: string;
  upstream_status_code: number | null;
  upstream_payload: Record<string, unknown> | unknown[] | null;
}

export interface AIProgressAnalysisResponse {
  project_id: string;
  completion_percentage: number;
  summary: string;
  completed_highlights: string[];
  in_progress_items: string[];
  blockers_and_risks: string[];
  next_steps: string[];
  provider: string;
}

export type AIUserRole =
  | 'Frontend'
  | 'Backend'
  | 'AI/ML'
  | 'Database'
  | 'Integration/Testing'
  | 'General';

export interface AIChatRequest {
  question: string;
  channel_id?: string;
  save_to_memory?: boolean;
  include_repo_context?: boolean;
  focus_paths?: string[];
}

export interface AIChatResponse {
  answer: string;
  project_id: string;
  channel_id: string;
  provider: string;
  citations: unknown[];
  suggested_followups: string[];
}

export interface AISyncContextRequest {
  channel_id?: string;
  include_github_activity?: boolean;
}

export interface AISyncContextResponse {
  project_id: string;
  project_name: string;
  synced: boolean;
}

export interface AISummarizeRequest {
  channel_id?: string;
}

export interface AIDiscussionSummaryResponse {
  summary: string;
  key_decisions: string[];
  open_questions: string[];
  action_items: string[];
  provider: string;
}

export interface AIGenerateTasksRequest {
  focus_area?: string | null;
  max_tasks?: number;
  auto_create?: boolean;
}

export interface AISuggestedTaskItem {
  title: string;
  description: string;
  role: AIUserRole;
  priority: string;
  rationale: string;
}

export interface AITaskSuggestionResponse {
  project_id: string;
  tasks: AISuggestedTaskItem[];
  created_task_ids: number[];
  provider: string;
}

export interface AIMissingComponentItem {
  component: string;
  category: AIUserRole;
  severity: string;
  reason: string;
  recommended_action: string;
}

export interface AIMissingComponentsResponse {
  project_id: string;
  summary: string;
  missing_components: AIMissingComponentItem[];
  provider: string;
}

export interface AIExplainCodeChangesRequest {
  raw_diff?: string;
  include_github_activity?: boolean;
  commit_sha?: string;
}

export interface AICodeChangeExplanationResponse {
  summary: string;
  impact_by_role: Record<string, string>;
  improvement_suggestions: string[];
  potential_bugs_or_risks: string[];
  provider: string;
}

export interface AIRepoModuleEdge {
  source: string;
  targets: string[];
  relationship: string;
}

export interface AIRepositoryAnalyzeRequest {
  focus_paths?: string[];
  include_file_contents?: boolean;
  refresh_cache?: boolean;
}

export interface AIRepositoryFinding {
  title: string;
  severity: string;
  category: string;
  file_path: string | null;
  line_number: number | null;
  detail: string;
  recommendation: string;
  source: 'deterministic' | 'ai';
}

export interface AIRepositoryAnalysisScope {
  total_tree_files: number;
  analyzed_files_count: number;
  sampled_files: string[];
  truncated: boolean;
  cached: boolean;
}

export interface AIRepositoryHealthIndicators {
  has_readme: boolean;
  has_tests: boolean;
  has_ci_config: boolean;
  has_manifest: boolean;
  has_env_example: boolean;
  sensitive_paths_count: number;
  static_secret_hits: number;
}

export interface AIRepositoryAnalysisResponse {
  project_id: string;
  repo_name: string;
  branch: string;
  head_sha: string;
  analysis_scope: AIRepositoryAnalysisScope;
  architecture_summary: string;
  detected_stack: string[];
  component_responsibilities: string[];
  module_relationships: AIRepoModuleEdge[];
  external_dependencies: string[];
  code_quality_insights: AIRepositoryFinding[];
  security_findings: AIRepositoryFinding[];
  health_indicators: AIRepositoryHealthIndicators;
  provider: string;
}
