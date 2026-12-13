import { CircleDot, ExternalLink, GitPullRequest, RefreshCw } from 'lucide-react';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SkeletonList } from '../../../components/ui/Skeleton';
import type { GitHubIssueSummary, GitHubPullRequestSummary } from '../../../types/api';
import { buildGitHubIssueUrl, buildGitHubPullUrl } from '../utils/githubHelpers';
import styles from './PullRequestsAndIssues.module.css';

export interface PullRequestsAndIssuesProps {
  pullRequests: GitHubPullRequestSummary[];
  issues: GitHubIssueSummary[];
  repoHtmlUrl: string | null;
  loading: boolean;
  error: string | null;
  hasRepoUrl: boolean;
  onRetry: () => void;
}

function getPrBadgeVariant(state: GitHubPullRequestSummary['state']): 'accent' | 'warning' | 'neutral' {
  if (state === 'open') return 'accent';
  if (state === 'merged') return 'neutral';
  return 'warning';
}

export function PullRequestsAndIssues({
  pullRequests,
  issues,
  repoHtmlUrl,
  loading,
  error,
  hasRepoUrl,
  onRetry,
}: PullRequestsAndIssuesProps) {
  if (!hasRepoUrl) {
    return (
      <EmptyState
        icon={<GitPullRequest size={20} />}
        title="No repository configured"
        description="Attach a public GitHub repository URL to inspect recent pull requests and issues."
      />
    );
  }

  if (loading && pullRequests.length === 0 && issues.length === 0) {
    return <SkeletonList rows={3} label="Loading pull requests and issues..." />;
  }

  if (error) {
    return (
      <Alert variant="danger" title="Unable to load pull requests and issues">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
          <span>{error}</span>
          <Button type="button" size="sm" variant="secondary" onClick={onRetry}>
            <RefreshCw size={12} aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      </Alert>
    );
  }

  return (
    <div className={styles.stack}>
      <section className={styles.sectionBlock} aria-labelledby="github-prs-heading">
        <div className={styles.subHeader}>
          <h3 id="github-prs-heading" className={styles.subTitle}>
            <GitPullRequest size={14} aria-hidden="true" />
            <span>Pull Requests ({pullRequests.length})</span>
          </h3>
        </div>

        {pullRequests.length === 0 ? (
          <EmptyState
            icon={<GitPullRequest size={18} />}
            title="No pull requests returned"
            description="No pull requests were returned by the backend for this repository."
          />
        ) : (
          <div className={styles.list}>
            {pullRequests.map((pr) => {
              const prUrl = buildGitHubPullUrl(repoHtmlUrl, pr.number);
              return (
                <article key={`pr-${pr.number}`} className={styles.item}>
                  <div className={styles.itemTop}>
                    <span className={styles.itemTitle}>
                      #{pr.number} {pr.title}
                    </span>
                    <div className={styles.badges}>
                      <Badge variant={getPrBadgeVariant(pr.state)}>{pr.state}</Badge>
                    </div>
                  </div>
                  <div className={styles.itemMeta}>
                    <span>Author: {pr.author}</span>
                    {prUrl && (
                      <a
                        href={prUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.externalLink}
                      >
                        <span>Open PR #{pr.number}</span>
                        <ExternalLink size={11} aria-hidden="true" />
                      </a>
                    )}
                  </div>
                  {pr.description && <p className={styles.itemBody}>{pr.description}</p>}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className={styles.sectionBlock} aria-labelledby="github-issues-heading">
        <div className={styles.subHeader}>
          <h3 id="github-issues-heading" className={styles.subTitle}>
            <CircleDot size={14} aria-hidden="true" />
            <span>Issues ({issues.length})</span>
          </h3>
          <span className={styles.schemaNote}>
            Issue author is not included in the backend issue schema.
          </span>
        </div>

        {issues.length === 0 ? (
          <EmptyState
            icon={<CircleDot size={18} />}
            title="No issues returned"
            description="No repository issues were returned by the backend for this project."
          />
        ) : (
          <div className={styles.list}>
            {issues.map((issue) => {
              const issueUrl = buildGitHubIssueUrl(repoHtmlUrl, issue.number);
              return (
                <article key={`issue-${issue.number}`} className={styles.item}>
                  <div className={styles.itemTop}>
                    <span className={styles.itemTitle}>
                      #{issue.number} {issue.title}
                    </span>
                    <div className={styles.badges}>
                      <Badge variant={issue.state === 'open' ? 'accent' : 'neutral'}>
                        {issue.state}
                      </Badge>
                      {issue.labels.map((label) => (
                        <Badge key={label} variant="neutral">
                          {label}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  {issueUrl && (
                    <div className={styles.itemMeta}>
                      <a
                        href={issueUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.externalLink}
                      >
                        <span>Open issue #{issue.number}</span>
                        <ExternalLink size={11} aria-hidden="true" />
                      </a>
                    </div>
                  )}
                  {issue.body && <p className={styles.itemBody}>{issue.body}</p>}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
