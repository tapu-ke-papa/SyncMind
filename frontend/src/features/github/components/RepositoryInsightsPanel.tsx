import { Activity, RefreshCw, Users } from 'lucide-react';
import { useMemo } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SkeletonList } from '../../../components/ui/Skeleton';
import type { GitHubCommitSummary, GitHubRepositoryResponse } from '../../../types/api';
import { formatUtcDateTime } from '../../../utils/date';
import { calculateRepositoryInsights } from '../utils/githubInsights';
import styles from './RepositoryInsightsPanel.module.css';

export interface RepositoryInsightsPanelProps {
  repo: GitHubRepositoryResponse | null;
  commits: GitHubCommitSummary[];
  activityLimit: number;
  loading: boolean;
  error: string | null;
  hasRepoUrl: boolean;
  onRetry: () => void;
}

export function RepositoryInsightsPanel({
  repo,
  commits,
  activityLimit,
  loading,
  error,
  hasRepoUrl,
  onRetry,
}: RepositoryInsightsPanelProps) {
  const insights = useMemo(() => calculateRepositoryInsights(commits), [commits]);

  if (!hasRepoUrl) {
    return (
      <EmptyState
        icon={<Activity size={20} />}
        title="No repository connected"
        description="Attach a public GitHub repository URL to inspect contributor participation and commit patterns."
      />
    );
  }

  if (loading && commits.length === 0) {
    return <SkeletonList rows={3} label="Calculating repository activity insights..." />;
  }

  if (error) {
    return (
      <Alert variant="danger" title="Repository insights unavailable">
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

  if (insights.totalReturned === 0) {
    return (
      <EmptyState
        icon={<Activity size={20} />}
        title="Insufficient commit data"
        description="No recent commits were returned for this repository, so contributor or pattern insights cannot be derived."
      />
    );
  }

  return (
    <div className={styles.panel}>
      <div className={styles.scopeBanner}>
        <strong>Calculated from returned data</strong> (sample size: {insights.totalReturned}{' '}
        commit{insights.totalReturned === 1 ? '' : 's'}, limit {activityLimit}
        {repo ? ` on ${repo.full_name}` : ''}). Patch coverage: {insights.commitsWithPatchCount}/
        {insights.totalReturned} commit(s) include source diffs. Does not represent lifetime
        repository totals.
      </div>

      <div className={styles.summaryGrid}>
        <div className={styles.statCard}>
          <div className={styles.statLabel}>Commits in Sample</div>
          <div className={styles.statValue}>{insights.totalReturned}</div>
          <div className={styles.statMeta}>
            {insights.windowSpanHours !== null
              ? `Observed span: ${insights.windowSpanHours}h`
              : insights.latestTimestamp
                ? `Latest: ${formatUtcDateTime(insights.latestTimestamp)}`
                : 'No timestamps returned'}
          </div>
        </div>

        <div className={styles.statCard}>
          <div className={styles.statLabel}>Authors in Sample</div>
          <div className={styles.statValue}>{insights.contributors.length}</div>
          <div className={styles.statMeta}>
            Latest commit:{' '}
            {insights.latestCommit ? insights.latestCommit.author : 'Unavailable'}
          </div>
        </div>
      </div>

      <div className={styles.subSection}>
        <h3 className={styles.subTitle}>
          <Users size={12} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 4 }} />
          Visible Contributors (Returned Sample)
        </h3>
        <div className={styles.contributorList}>
          {insights.contributors.map((contributor) => (
            <div key={contributor.author} className={styles.contributorRow}>
              <div className={styles.contributorTop}>
                <span className={styles.authorName}>{contributor.author}</span>
                <Badge variant="neutral">
                  {contributor.commitCount} commit{contributor.commitCount === 1 ? '' : 's'} (
                  {contributor.sharePercent}% of sample)
                </Badge>
              </div>
              <div className={styles.commitPreview}>{contributor.latestMessage}</div>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.subSection}>
        <h3 className={styles.subTitle}>Activity Pattern (Observed UTC Days)</h3>
        {insights.stampedCommitsCount < 2 ? (
          <p className={styles.statMeta}>
            Insufficient timestamped data: at least 2 commits with timestamps are required to display
            daily frequency.
          </p>
        ) : (
          <div className={styles.dayList}>
            {insights.dailyBuckets.map((bucket) => (
              <div key={bucket.dateKey} className={styles.dayRow}>
                <code>{bucket.dateKey}</code>
                <span>
                  {bucket.count} commit{bucket.count === 1 ? '' : 's'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
