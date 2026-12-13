import { ExternalLink, GitBranch, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SkeletonList } from '../../../components/ui/Skeleton';
import { ROUTES } from '../../../constants/routes';
import { formatUtcDateTime } from '../../../utils/date';
import { useProjectGitHub } from '../../github/hooks/useProjectGitHub';
import { extractRepoOwner, toSafeExternalUrl } from '../../github/utils/githubHelpers';
import styles from './ProjectGitHubSection.module.css';

export interface ProjectGitHubSectionProps {
  projectId: number;
  githubRepoUrl: string | null;
  isOwner: boolean;
  onEditRepository?: () => void;
}

export function ProjectGitHubSection({
  projectId,
  githubRepoUrl,
  isOwner,
  onEditRepository,
}: ProjectGitHubSectionProps) {
  const hasRepoUrl = Boolean(githubRepoUrl && githubRepoUrl.trim());
  const { repo, repoLoading, repoError, retryRepo } = useProjectGitHub(
    projectId,
    10,
    hasRepoUrl,
    false,
  );

  const safeRepoUrl = toSafeExternalUrl(repo?.html_url ?? githubRepoUrl);
  const owner = extractRepoOwner(repo?.full_name, safeRepoUrl);

  const statusBadge = !hasRepoUrl
    ? { label: 'Not linked', variant: 'neutral' as const }
    : repoLoading
      ? { label: 'Checking...', variant: 'neutral' as const }
      : repo
        ? { label: 'Connected', variant: 'accent' as const }
        : { label: 'Unavailable', variant: 'warning' as const };

  return (
    <Card>
      <section className={styles.section} aria-labelledby="project-github-heading">
        <div className={styles.header}>
          <div className={styles.titleGroup}>
            <GitBranch size={16} aria-hidden="true" />
            <h2 id="project-github-heading" className={styles.title}>
              GitHub Repository
            </h2>
            <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
            {repo?.visibility && <Badge variant="neutral">{repo.visibility}</Badge>}
          </div>

          <div className={styles.actions}>
            {hasRepoUrl && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={repoLoading}
                onClick={retryRepo}
              >
                <RefreshCw size={12} aria-hidden="true" />
                <span>Refresh</span>
              </Button>
            )}
            <Link to={`${ROUTES.github}?projectId=${projectId}`}>
              <Button type="button" size="sm" variant="ghost">
                <span>GitHub Intelligence</span>
              </Button>
            </Link>
            {hasRepoUrl && (
              <Link to={`${ROUTES.github}?projectId=${projectId}&tab=codebase`}>
                <Button type="button" size="sm" variant="ghost">
                  <span>Codebase Intelligence</span>
                </Button>
              </Link>
            )}
            {safeRepoUrl && (
              <a
                href={safeRepoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.externalLink}
              >
                <span>Open repository</span>
                <ExternalLink size={12} aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        {!hasRepoUrl ? (
          <EmptyState
            icon={<GitBranch size={20} />}
            title="No GitHub repository linked"
            description="Attach a public github.com repository URL to inspect repository metadata, commits, and pull requests. Private repositories requiring OAuth tokens are not supported."
            action={
              isOwner && onEditRepository ? (
                <Button type="button" size="sm" variant="secondary" onClick={onEditRepository}>
                  Attach repository URL
                </Button>
              ) : undefined
            }
          />
        ) : repoLoading && !repo ? (
          <SkeletonList rows={2} label="Loading GitHub repository metadata..." />
        ) : repoError ? (
          <Alert variant="danger" title="GitHub repository metadata unavailable">
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
              <span>{repoError}</span>
              <Button type="button" size="sm" variant="secondary" onClick={retryRepo}>
                <RefreshCw size={12} aria-hidden="true" />
                <span>Retry</span>
              </Button>
            </div>
          </Alert>
        ) : repo ? (
          <>
            {repo.description && <p className={styles.description}>{repo.description}</p>}
            <div className={styles.metaGrid}>
              <div>
                <div className={styles.metaLabel}>Repository</div>
                <div className={styles.metaValue}>{repo.full_name}</div>
              </div>
              {owner && (
                <div>
                  <div className={styles.metaLabel}>Owner</div>
                  <div className={styles.metaValue}>{owner}</div>
                </div>
              )}
              <div>
                <div className={styles.metaLabel}>Default Branch</div>
                <div className={styles.metaValue}>
                  <code>{repo.default_branch}</code>
                </div>
              </div>
              <div>
                <div className={styles.metaLabel}>Visibility</div>
                <div className={styles.metaValue}>{repo.visibility}</div>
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
            </div>
          </>
        ) : null}
      </section>
    </Card>
  );
}
