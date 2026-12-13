import { ExternalLink, GitBranch } from 'lucide-react';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Spinner } from '../../../components/ui/Spinner';
import { formatUtcDate } from '../../../utils/date';
import type { ProjectGitHubSummary } from '../hooks/useDashboardData';
import styles from './GitHubSummaryPanel.module.css';

export interface GitHubSummaryPanelProps {
  summaries: ProjectGitHubSummary[];
  loading: boolean;
}

export function GitHubSummaryPanel({ summaries, loading }: GitHubSummaryPanelProps) {
  if (loading && summaries.length === 0) {
    return <Spinner label="Loading GitHub repository summaries..." />;
  }

  if (summaries.length === 0) {
    return (
      <EmptyState
        icon={<GitBranch size={20} />}
        title="No GitHub repositories linked"
        description="Add a public github.com repository URL when creating or editing a project to inspect repository metadata."
      />
    );
  }

  return (
    <div className={styles.list}>
      {summaries.map(({ project, repo, repoError, activity, activityError }) => (
        <div key={project.id} className={styles.card}>
          <div className={styles.header}>
            <div>
              <div className={styles.repoTitle}>
                <GitBranch size={14} aria-hidden="true" />
                <span>{repo ? repo.full_name : project.name}</span>
                {repo && <Badge variant="neutral">{repo.visibility}</Badge>}
              </div>
            </div>
            <a
              href={repo ? repo.html_url : project.github_repo_url ?? '#'}
              target="_blank"
              rel="noreferrer"
              className={styles.repoLink}
            >
              <span>Open repository</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>

          {repoError ? (
            <Alert variant="warning">
              GitHub metadata unavailable for {project.name}: {repoError}
            </Alert>
          ) : repo ? (
            <>
              {repo.description && <p className={styles.description}>{repo.description}</p>}
              <div className={styles.stats}>
                <span>Project: {project.name}</span>
                <span>Branch: {repo.default_branch}</span>
                <span>Stars: {repo.stars_count}</span>
                <span>Open issues: {repo.open_issues_count}</span>
                <span>Updated: {formatUtcDate(repo.updated_at)}</span>
              </div>
            </>
          ) : null}

          {activity && (
            <div className={styles.activitySection}>
              <span className={styles.activityNote}>
                Recent commits ({activity.commits.length}) · PRs ({activity.pull_requests.length}) · Issues ({activity.issues.length})
              </span>
              {activity.commits.slice(0, 3).map((commit) => (
                <div key={commit.sha} className={styles.activityItem}>
                  <code>{commit.sha.slice(0, 7)}</code> — {commit.message} ({commit.author})
                </div>
              ))}
            </div>
          )}

          {!activity && activityError && (
            <div className={styles.activityNote}>
              Repository activity unavailable: {activityError}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
