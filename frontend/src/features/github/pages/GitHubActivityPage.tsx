import {
  Activity,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { SkeletonList } from '../../../components/ui/Skeleton';
import { ROUTES } from '../../../constants/routes';
import { useWorkspace } from '../../../hooks/useWorkspace';
import type { GitHubRepoTreeResponse, ProjectResponse } from '../../../types/api';
import { formatUtcDateTime } from '../../../utils/date';
import { getErrorMessage } from '../../../utils/errorParser';
import { projectService } from '../../projects/services/projectService';
import { CreateTeamModal } from '../../workspace/components/CreateTeamModal';
import { AiRepoSummaryPanel } from '../components/AiRepoSummaryPanel';
import { CodebaseIntelligencePanel } from '../components/CodebaseIntelligencePanel';
import { CommitTimeline } from '../components/CommitTimeline';
import { PullRequestsAndIssues } from '../components/PullRequestsAndIssues';
import { RepositoryInsightsPanel } from '../components/RepositoryInsightsPanel';
import { useProjectGitHub } from '../hooks/useProjectGitHub';
import { githubService } from '../services/githubService';
import {
  extractRepoOwner,
  hasActualSourcePatch,
  toSafeExternalUrl,
} from '../utils/githubHelpers';
import styles from './GitHubActivityPage.module.css';

const ACTIVITY_LIMIT_OPTIONS = [5, 10, 20, 30] as const;

export function GitHubActivityPage() {
  const { teams, teamsLoading, activeTeamId, dataVersion } = useWorkspace();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'codebase' ? 'codebase' : 'activity';
  const requestedProjectId = Number(searchParams.get('projectId'));

  const [projects, setProjects] = useState<ProjectResponse[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [projectsError, setProjectsError] = useState<string | null>(null);

  const [selectedProjectId, setSelectedProjectId] = useState<number>(0);
  const [activityLimit, setActivityLimit] = useState<number>(10);
  const [commitQuery, setCommitQuery] = useState('');
  const [createTeamOpen, setCreateTeamOpen] = useState(false);

  const [repoTree, setRepoTree] = useState<GitHubRepoTreeResponse | null>(null);
  const [treeLoading, setTreeLoading] = useState(false);
  const [treeError, setTreeError] = useState<string | null>(null);
  const treeSeqRef = useRef(0);
  const loadedTreeProjectRef = useRef<number | null>(null);

  const loadProjects = useCallback(async () => {
    setProjectsLoading(true);
    setProjectsError(null);
    try {
      const list = await projectService.listProjects();
      setProjects(list);
      setSelectedProjectId((prev) => {
        if (
          Number.isInteger(requestedProjectId) &&
          requestedProjectId > 0 &&
          list.some((p) => p.id === requestedProjectId)
        ) {
          return requestedProjectId;
        }
        if (prev && list.some((p) => p.id === prev)) return prev;
        const activeTeamProject = list.find((p) => p.team_id === activeTeamId);
        return activeTeamProject?.id ?? list[0]?.id ?? 0;
      });
    } catch (err) {
      setProjectsError(getErrorMessage(err));
    } finally {
      setProjectsLoading(false);
    }
    // requestedProjectId sync is handled independently below so URL changes never refetch /projects/.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTeamId]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects, dataVersion]);

  useEffect(() => {
    if (
      Number.isInteger(requestedProjectId) &&
      requestedProjectId > 0 &&
      projects.some((p) => p.id === requestedProjectId)
    ) {
      setSelectedProjectId(requestedProjectId);
    }
  }, [requestedProjectId, projects]);

  const handleProjectChange = (nextProjectId: number) => {
    setSelectedProjectId(nextProjectId);
    const next = new URLSearchParams(searchParams);
    if (Number.isInteger(nextProjectId) && nextProjectId > 0) {
      next.set('projectId', String(nextProjectId));
    } else {
      next.delete('projectId');
    }
    setSearchParams(next);
  };

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );

  const hasRepoUrl = Boolean(selectedProject?.github_repo_url?.trim());

  const {
    repo,
    repoLoading,
    repoError,
    activity,
    activityLoading,
    activityError,
    refresh,
    retryRepo,
    retryActivity,
  } = useProjectGitHub(selectedProject?.id ?? null, activityLimit, hasRepoUrl, true);

  const loadTree = useCallback(
    async (forceRefresh = false) => {
      const targetId = selectedProject?.id ?? null;
      if (!targetId || !hasRepoUrl) {
        treeSeqRef.current += 1;
        loadedTreeProjectRef.current = null;
        setRepoTree(null);
        setTreeLoading(false);
        setTreeError(null);
        return;
      }
      const seq = ++treeSeqRef.current;
      setTreeLoading(true);
      setTreeError(null);
      try {
        const result = await githubService.getProjectRepoTree(targetId, forceRefresh);
        if (treeSeqRef.current !== seq) return;
        loadedTreeProjectRef.current = targetId;
        setRepoTree(result);
      } catch (err) {
        if (treeSeqRef.current !== seq) return;
        setTreeError(getErrorMessage(err));
      } finally {
        if (treeSeqRef.current === seq) {
          setTreeLoading(false);
        }
      }
    },
    [selectedProject?.id, hasRepoUrl],
  );

  useEffect(() => {
    const targetId = selectedProject?.id ?? null;
    if (loadedTreeProjectRef.current !== targetId || !hasRepoUrl) {
      treeSeqRef.current += 1;
      loadedTreeProjectRef.current = null;
      setRepoTree(null);
      setTreeError(null);
    }
  }, [selectedProject?.id, hasRepoUrl]);

  useEffect(() => {
    if (
      activeTab === 'codebase' &&
      selectedProject?.id &&
      hasRepoUrl &&
      loadedTreeProjectRef.current !== selectedProject.id
    ) {
      void loadTree(false);
    }
  }, [activeTab, selectedProject?.id, hasRepoUrl, loadTree]);

  const handleTabChange = (nextTab: 'activity' | 'codebase') => {
    const next = new URLSearchParams(searchParams);
    if (nextTab === 'codebase') {
      next.set('tab', 'codebase');
    } else {
      next.delete('tab');
    }
    setSearchParams(next);
  };

  const safeRepoUrl = toSafeExternalUrl(repo?.html_url ?? selectedProject?.github_repo_url);
  const repoOwner = extractRepoOwner(repo?.full_name ?? activity?.repo_name, safeRepoUrl);

  if (teamsLoading && teams.length === 0) {
    return <SkeletonList rows={4} label="Loading GitHub intelligence workspace..." />;
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <div className={styles.titleRow}>
            <GitBranch size={22} aria-hidden="true" />
            <h1 className={styles.title}>GitHub Intelligence</h1>
            <Badge variant="neutral">Public Repositories</Badge>
          </div>
          <p className={styles.subtitle}>
            Inspect linked GitHub repository metadata, commit activity timelines, calculated
            contributor patterns, and AI explanations through SyncMind&apos;s backend proxy.
          </p>
        </div>

        {selectedProject && (
          <Link to={ROUTES.projectDetail(selectedProject.id)}>
            <Button size="sm" variant="secondary">
              <span>View project details</span>
              <ExternalLink size={12} aria-hidden="true" />
            </Button>
          </Link>
        )}
      </header>

      {projectsError && (
        <Alert variant="danger" title="Unable to load projects">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <span>{projectsError}</span>
            <Button size="sm" variant="secondary" onClick={() => void loadProjects()}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {projectsLoading && projects.length === 0 ? (
        <SkeletonList rows={4} label="Loading accessible projects..." />
      ) : teams.length === 0 ? (
        <EmptyState
          icon={<GitBranch size={20} />}
          title="Create a team workspace first"
          description="GitHub repositories are attached to SyncMind projects inside a team workspace."
          action={
            <Button variant="primary" onClick={() => setCreateTeamOpen(true)}>
              <Plus size={14} aria-hidden="true" />
              <span>Create team</span>
            </Button>
          }
        />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<GitBranch size={20} />}
          title="No projects available"
          description="Create a project with a public github.com repository URL to inspect GitHub activity."
          action={
            <Link to={ROUTES.projects}>
              <Button variant="primary">Go to Projects</Button>
            </Link>
          }
        />
      ) : (
        <>
          <Card>
            <div className={styles.controlsBar}>
              <Select
                label="Project"
                name="github_project_id"
                value={selectedProjectId || ''}
                onChange={(event) => handleProjectChange(Number(event.target.value))}
              >
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                    {project.github_repo_url ? '' : ' (no repo URL)'}
                  </option>
                ))}
              </Select>

              <Select
                label="Activity limit"
                name="github_activity_limit"
                value={String(activityLimit)}
                onChange={(event) => setActivityLimit(Number(event.target.value))}
                disabled={!hasRepoUrl}
              >
                {ACTIVITY_LIMIT_OPTIONS.map((count) => (
                  <option key={count} value={count}>
                    Up to {count} items
                  </option>
                ))}
              </Select>

              <Input
                label="Filter commits"
                name="github_commit_search"
                placeholder="Search message, author, or SHA..."
                value={commitQuery}
                onChange={(event) => setCommitQuery(event.target.value)}
                rightAddon={<Search size={14} aria-hidden="true" />}
              />

              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  refresh();
                  if (activeTab === 'codebase') {
                    void loadTree(true);
                  }
                }}
                disabled={projectsLoading || !hasRepoUrl || repoLoading || activityLoading || treeLoading}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>Refresh</span>
              </Button>
            </div>
          </Card>

          <Card>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>
                <GitBranch size={16} aria-hidden="true" />
                <span>Repository Overview</span>
              </h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                <Badge
                  variant={
                    !hasRepoUrl
                      ? 'neutral'
                      : repoLoading
                        ? 'neutral'
                        : repo
                          ? 'accent'
                          : 'warning'
                  }
                >
                  {!hasRepoUrl
                    ? 'Not linked'
                    : repoLoading
                      ? 'Loading...'
                      : repo
                        ? 'Connected'
                        : 'Unavailable'}
                </Badge>
                {repo?.visibility && <Badge variant="neutral">{repo.visibility}</Badge>}
              </div>
            </div>

            {!hasRepoUrl ? (
              <p className={styles.sectionNote}>
                This project does not have a public <code>github.com</code> URL linked yet.
                Owners can attach one from{' '}
                {selectedProject ? (
                  <Link to={ROUTES.projectDetail(selectedProject.id)} className={styles.repoLink}>
                    Project Details
                  </Link>
                ) : (
                  'Project Details'
                )}
                .
              </p>
            ) : repoLoading && !repo ? (
              <SkeletonList rows={2} label="Loading repository metadata..." />
            ) : repoError ? (
              <Alert variant="danger" title="Repository metadata unavailable">
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                  <span>{repoError}</span>
                  <Button type="button" size="sm" variant="secondary" onClick={retryRepo}>
                    <RefreshCw size={12} aria-hidden="true" />
                    <span>Retry</span>
                  </Button>
                </div>
              </Alert>
            ) : repo ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                {repo.description && <p className={styles.sectionNote}>{repo.description}</p>}
                <div className={styles.metaGrid}>
                  <div>
                    <div className={styles.metaLabel}>Repository</div>
                    <div className={styles.metaValue}>{repo.full_name}</div>
                  </div>
                  {repoOwner && (
                    <div>
                      <div className={styles.metaLabel}>Owner</div>
                      <div className={styles.metaValue}>{repoOwner}</div>
                    </div>
                  )}
                  <div>
                    <div className={styles.metaLabel}>Default Branch</div>
                    <div className={styles.metaValue}>
                      <code>{repo.default_branch}</code>
                    </div>
                  </div>
                  <div>
                    <div className={styles.metaLabel}>Stars / Open Issues</div>
                    <div className={styles.metaValue}>
                      {repo.stars_count} stars · {repo.open_issues_count} open issues
                    </div>
                  </div>
                  <div>
                    <div className={styles.metaLabel}>Last Updated</div>
                    <div className={styles.metaValue}>{formatUtcDateTime(repo.updated_at)}</div>
                  </div>
                  {safeRepoUrl && (
                    <div>
                      <div className={styles.metaLabel}>GitHub URL</div>
                      <div className={styles.metaValue}>
                        <a
                          href={safeRepoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.repoLink}
                        >
                          <span>{safeRepoUrl}</span>
                          <ExternalLink size={12} aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </Card>

          <div className={styles.tabBar} role="tablist" aria-label="GitHub Intelligence views">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'activity'}
              className={`${styles.tabBtn} ${activeTab === 'activity' ? styles.tabBtnActive : ''}`}
              onClick={() => handleTabChange('activity')}
            >
              <GitCommitHorizontal size={14} aria-hidden="true" />
              <span>Activity &amp; Commits</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'codebase'}
              className={`${styles.tabBtn} ${activeTab === 'codebase' ? styles.tabBtnActive : ''}`}
              onClick={() => handleTabChange('codebase')}
            >
              <Layers size={14} aria-hidden="true" />
              <span>Codebase Intelligence</span>
            </button>
          </div>

          {activeTab === 'codebase' ? (
            <CodebaseIntelligencePanel
              projectId={selectedProject?.id ?? null}
              projectName={selectedProject?.name ?? 'Selected Project'}
              hasRepoUrl={hasRepoUrl}
              tree={repoTree}
              treeLoading={treeLoading}
              treeError={treeError}
              onRefreshTree={() => void loadTree(true)}
            />
          ) : (
            <div className={styles.layoutGrid}>
              <div className={styles.column}>
                <Card>
                  <div className={styles.sectionHeader}>
                    <h2 className={styles.sectionTitle}>
                      <GitCommitHorizontal size={16} aria-hidden="true" />
                      <span>Commit Activity Timeline</span>
                    </h2>
                    <Badge variant="neutral">
                      {activity ? `${activity.commits.length} returned` : `Limit: ${activityLimit}`}
                    </Badge>
                  </div>
                  <CommitTimeline
                    projectId={selectedProject?.id ?? null}
                    commits={activity?.commits ?? []}
                    repoHtmlUrl={safeRepoUrl}
                    searchQuery={commitQuery}
                    loading={activityLoading}
                    error={activityError}
                    hasRepoUrl={hasRepoUrl}
                    onRetry={retryActivity}
                  />
                </Card>

                <Card>
                  <div className={styles.sectionHeader}>
                    <h2 className={styles.sectionTitle}>
                      <GitPullRequest size={16} aria-hidden="true" />
                      <span>Pull Requests &amp; Issues</span>
                    </h2>
                  </div>
                  <PullRequestsAndIssues
                    pullRequests={activity?.pull_requests ?? []}
                    issues={activity?.issues ?? []}
                    repoHtmlUrl={safeRepoUrl}
                    loading={activityLoading}
                    error={activityError}
                    hasRepoUrl={hasRepoUrl}
                    onRetry={retryActivity}
                  />
                </Card>
              </div>

              <div className={styles.column}>
                <Card>
                  <div className={styles.sectionHeader}>
                    <h2 className={styles.sectionTitle}>
                      <Activity size={16} aria-hidden="true" />
                      <span>Repository Insights</span>
                    </h2>
                    <Badge variant="neutral">Calculated</Badge>
                  </div>
                  <RepositoryInsightsPanel
                    repo={repo}
                    commits={activity?.commits ?? []}
                    activityLimit={activityLimit}
                    loading={activityLoading}
                    error={activityError}
                    hasRepoUrl={hasRepoUrl}
                    onRetry={retryActivity}
                  />
                </Card>

                <Card>
                  <div className={styles.sectionHeader}>
                    <h2 className={styles.sectionTitle}>
                      <Sparkles size={16} aria-hidden="true" />
                      <span>AI Repository Summary</span>
                    </h2>
                    <Badge variant="accent">AI Generated</Badge>
                  </div>
                  <AiRepoSummaryPanel
                    projectId={selectedProject?.id ?? null}
                    projectName={selectedProject?.name ?? 'Selected Project'}
                    hasRepoUrl={hasRepoUrl}
                    commitCount={activity?.commits.length ?? 0}
                    pullRequestCount={activity?.pull_requests.length ?? 0}
                    hasPatchData={Boolean(
                      activity?.commits.some((commit) => hasActualSourcePatch(commit.diff_summary)),
                    )}
                  />
                </Card>
              </div>
            </div>
          )}
        </>
      )}

      <CreateTeamModal open={createTeamOpen} onClose={() => setCreateTeamOpen(false)} />
    </div>
  );
}
