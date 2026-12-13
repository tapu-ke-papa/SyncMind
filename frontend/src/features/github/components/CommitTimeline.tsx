import {
  ExternalLink,
  FileCode2,
  GitCommitHorizontal,
  RefreshCw,
  Sparkles,
  User,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SkeletonList } from '../../../components/ui/Skeleton';
import { Spinner } from '../../../components/ui/Spinner';
import { useToast } from '../../../hooks/useToast';
import type {
  AICodeChangeExplanationResponse,
  GitHubCommitSummary,
} from '../../../types/api';
import { formatUtcDateTime } from '../../../utils/date';
import { getErrorMessage } from '../../../utils/errorParser';
import { aiService } from '../../ai/services/aiService';
import {
  buildGitHubCommitUrl,
  hasActualSourcePatch,
  sortCommitsNewestFirst,
} from '../utils/githubHelpers';
import styles from './CommitTimeline.module.css';

interface CommitExplainState {
  loading: boolean;
  error: string | null;
  basis: 'metadata_only' | 'diff_and_metadata';
  result: AICodeChangeExplanationResponse | null;
}

export interface CommitTimelineProps {
  projectId?: number | null;
  commits: GitHubCommitSummary[];
  repoHtmlUrl: string | null;
  searchQuery: string;
  loading: boolean;
  error: string | null;
  hasRepoUrl: boolean;
  onRetry: () => void;
}

export function CommitTimeline({
  projectId = null,
  commits,
  repoHtmlUrl,
  searchQuery,
  loading,
  error,
  hasRepoUrl,
  onRetry,
}: CommitTimelineProps) {
  const { showToast } = useToast();
  const [explainByKey, setExplainByKey] = useState<Record<string, CommitExplainState>>({});
  const [expandedDiffs, setExpandedDiffs] = useState<Record<string, boolean>>({});
  const inFlightKeysRef = useRef<Set<string>>(new Set());
  const activeProjectRef = useRef<number | null>(projectId);

  useEffect(() => {
    activeProjectRef.current = projectId;
  }, [projectId]);

  const orderedCommits = useMemo(() => sortCommitsNewestFirst(commits), [commits]);

  const filteredCommits = useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();
    if (!normalized) return orderedCommits;

    return orderedCommits.filter(
      (commit) =>
        commit.message.toLowerCase().includes(normalized) ||
        commit.author.toLowerCase().includes(normalized) ||
        commit.sha.toLowerCase().includes(normalized),
    );
  }, [orderedCommits, searchQuery]);

  const handleToggleDiff = (key: string) => {
    setExpandedDiffs((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleExplainCommit = async (commit: GitHubCommitSummary) => {
    if (!projectId) return;
    const targetProjectId = projectId;
    const key = `${targetProjectId}:${commit.sha}`;

    if (inFlightKeysRef.current.has(key)) {
      return;
    }

    const cleanDiff = commit.diff_summary.trim();
    const hasPatch = hasActualSourcePatch(cleanDiff);
    const basis: CommitExplainState['basis'] = hasPatch ? 'diff_and_metadata' : 'metadata_only';
    const hasEnrichedDetails = Boolean(cleanDiff) || commit.files_changed.length > 0;
    const rawDiffPayload = cleanDiff
      ? cleanDiff.slice(0, 50000)
      : hasEnrichedDetails
        ? [
            `Commit SHA: ${commit.sha}`,
            `Author: ${commit.author}`,
            `Timestamp: ${commit.timestamp ?? 'unknown'}`,
            `Commit Message:\n${commit.message}`,
          ]
            .join('\n')
            .slice(0, 50000)
        : undefined;

    inFlightKeysRef.current.add(key);
    setExplainByKey((prev) => ({
      ...prev,
      [key]: {
        loading: true,
        error: null,
        basis,
        result: prev[key]?.result ?? null,
      },
    }));

    try {
      const response = await aiService.explainGitHubChanges(targetProjectId, {
        ...(rawDiffPayload !== undefined ? { raw_diff: rawDiffPayload } : {}),
        commit_sha: commit.sha,
        include_github_activity: true,
      });
      if (activeProjectRef.current !== targetProjectId) return;
      setExplainByKey((prev) => ({
        ...prev,
        [key]: {
          loading: false,
          error: null,
          basis,
          result: response,
        },
      }));
    } catch (err) {
      if (activeProjectRef.current !== targetProjectId) return;
      const msg = getErrorMessage(err);
      setExplainByKey((prev) => ({
        ...prev,
        [key]: {
          loading: false,
          error: msg,
          basis,
          result: prev[key]?.result ?? null,
        },
      }));
      showToast({
        variant: 'error',
        title: 'AI commit explanation failed',
        message: msg,
      });
    } finally {
      inFlightKeysRef.current.delete(key);
    }
  };

  if (!hasRepoUrl) {
    return (
      <EmptyState
        icon={<GitCommitHorizontal size={20} />}
        title="No repository configured"
        description="Link a public GitHub repository URL to this project to inspect commit history."
      />
    );
  }

  if (loading && commits.length === 0) {
    return <SkeletonList rows={3} label="Loading commit timeline..." />;
  }

  if (error) {
    return (
      <Alert variant="danger" title="Unable to load commit activity">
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

  if (commits.length === 0) {
    return (
      <EmptyState
        icon={<GitCommitHorizontal size={20} />}
        title="No commits found"
        description="No recent commits were returned for the selected repository."
      />
    );
  }

  if (filteredCommits.length === 0) {
    return (
      <EmptyState
        icon={<GitCommitHorizontal size={20} />}
        title="No matching commits"
        description="No returned commits match your current search filter."
      />
    );
  }

  return (
    <ol className={styles.timeline} aria-label="Commit activity timeline">
      {filteredCommits.map((commit, index) => {
        const shortSha = commit.sha ? commit.sha.slice(0, 7) : 'unknown';
        const commitUrl = buildGitHubCommitUrl(repoHtmlUrl, commit.sha);
        const headline = commit.message.split('\n')[0] || 'Commit message unavailable';
        const key = `${projectId ?? 'none'}:${commit.sha}`;
        const explainState = explainByKey[key];
        const hasPatch = hasActualSourcePatch(commit.diff_summary);
        const hasDiffSummary = Boolean(commit.diff_summary.trim());
        const isDiffExpanded = Boolean(expandedDiffs[key]);

        return (
          <li key={commit.sha || `commit-${index}`} className={styles.item}>
            <div className={styles.marker} aria-hidden="true">
              <GitCommitHorizontal size={16} />
            </div>

            <div className={styles.body}>
              <div className={styles.topRow}>
                <p className={styles.message}>{headline}</p>

                {commitUrl ? (
                  <a
                    href={commitUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.shaLink}
                    aria-label={`Open commit ${shortSha} on GitHub`}
                  >
                    <span>{shortSha}</span>
                    <ExternalLink size={11} aria-hidden="true" />
                  </a>
                ) : (
                  <code className={styles.shaCode}>{shortSha}</code>
                )}
              </div>

              <div className={styles.metaRow}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <User size={12} aria-hidden="true" />
                  <span>{commit.author || 'Unknown author'}</span>
                </span>
                <span>
                  {commit.timestamp
                    ? formatUtcDateTime(commit.timestamp)
                    : 'Timestamp unavailable'}
                </span>
                <Badge variant={hasPatch ? 'accent' : 'neutral'}>
                  {hasPatch ? 'Patch available' : 'Metadata only'}
                </Badge>
              </div>

              {commit.files_changed.length > 0 && (
                <div className={styles.filesRow} aria-label="Changed files">
                  {commit.files_changed.slice(0, 6).map((file) => (
                    <Badge key={file} variant="neutral">
                      {file}
                    </Badge>
                  ))}
                  {commit.files_changed.length > 6 && (
                    <Badge variant="neutral">+{commit.files_changed.length - 6} more</Badge>
                  )}
                </div>
              )}

              {(projectId !== null || hasDiffSummary) && (
                <div className={styles.actionRow}>
                  {hasDiffSummary && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-expanded={isDiffExpanded}
                      onClick={() => handleToggleDiff(key)}
                      aria-label={`${isDiffExpanded ? 'Hide' : 'View'} diff summary for commit ${shortSha}`}
                    >
                      <FileCode2 size={12} aria-hidden="true" />
                      <span>{isDiffExpanded ? 'Hide diff summary' : 'View diff summary'}</span>
                    </Button>
                  )}

                  {projectId !== null && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={Boolean(explainState?.loading)}
                      disabled={Boolean(explainState?.loading)}
                      onClick={() => void handleExplainCommit(commit)}
                      aria-label={`Explain commit ${shortSha} with AI`}
                    >
                      <Sparkles size={12} aria-hidden="true" />
                      <span>
                        {explainState?.loading
                          ? 'Explaining...'
                          : explainState?.result
                            ? 'Refresh AI explanation'
                            : 'Explain with AI'}
                      </span>
                    </Button>
                  )}
                </div>
              )}

              {isDiffExpanded && hasDiffSummary && (
                <pre
                  className={styles.diffPreview}
                  aria-label={`Diff summary for commit ${shortSha}`}
                >
                  {commit.diff_summary}
                </pre>
              )}

              {explainState?.loading && !explainState.result && (
                <Spinner size="sm" label={`Explaining commit ${shortSha} with AI...`} />
              )}

              {explainState?.error && (
                <Alert variant="danger" title="Commit AI explanation unavailable">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                    <span>{explainState.error}</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={explainState.loading}
                      onClick={() => void handleExplainCommit(commit)}
                    >
                      <RefreshCw size={12} aria-hidden="true" />
                      <span>Retry explanation</span>
                    </Button>
                  </div>
                </Alert>
              )}

              {explainState?.result && (
                <div
                  className={styles.explainBox}
                  aria-label={`AI explanation for commit ${shortSha}`}
                >
                  <div className={styles.explainBadges}>
                    <Badge variant={explainState.result.provider === 'mock' ? 'warning' : 'accent'}>
                      {explainState.result.provider === 'mock'
                        ? 'AI Generated (Development Mock)'
                        : `AI Generated · ${explainState.result.provider}`}
                    </Badge>
                    <Badge variant="neutral">
                      {explainState.basis === 'diff_and_metadata'
                        ? 'Includes returned diff summary'
                        : 'Commit metadata only (no source diff)'}
                    </Badge>
                  </div>

                  <p className={styles.explainSummary}>{explainState.result.summary}</p>

                  {Object.keys(explainState.result.impact_by_role).length > 0 && (
                    <div>
                      <div className={styles.explainSectionTitle}>
                        Potentially Affected Areas
                      </div>
                      {Object.entries(explainState.result.impact_by_role).map(([role, text]) => (
                        <div key={role} className={styles.explainRoleRow}>
                          <strong>{role}: </strong>
                          <span>{text}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {explainState.result.improvement_suggestions.length > 0 && (
                    <div>
                      <div className={styles.explainSectionTitle}>
                        Developer Review Focus
                      </div>
                      <ul className={styles.explainList}>
                        {explainState.result.improvement_suggestions.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {explainState.result.potential_bugs_or_risks.length > 0 && (
                    <div>
                      <div className={styles.explainSectionTitle}>
                        Potential Implications &amp; Caveats
                      </div>
                      <ul className={styles.explainList}>
                        {explainState.result.potential_bugs_or_risks.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
