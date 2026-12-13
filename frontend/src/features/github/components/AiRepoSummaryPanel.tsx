import { RefreshCw, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SkeletonList } from '../../../components/ui/Skeleton';
import { useToast } from '../../../hooks/useToast';
import type { AICodeChangeExplanationResponse } from '../../../types/api';
import { getErrorMessage } from '../../../utils/errorParser';
import { aiService } from '../../ai/services/aiService';
import styles from './AiRepoSummaryPanel.module.css';

export interface AiRepoSummaryPanelProps {
  projectId: number | null;
  projectName: string;
  hasRepoUrl: boolean;
  commitCount: number;
  pullRequestCount: number;
  hasPatchData?: boolean;
}

export function AiRepoSummaryPanel({
  projectId,
  projectName,
  hasRepoUrl,
  commitCount,
  pullRequestCount,
  hasPatchData = false,
}: AiRepoSummaryPanelProps) {
  const { showToast } = useToast();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<AICodeChangeExplanationResponse | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    seqRef.current += 1;
    setLoading(false);
    setError(null);
    setSummary(null);
  }, [projectId]);

  const handleGenerate = async () => {
    if (!projectId || !hasRepoUrl || loading) return;

    const seq = ++seqRef.current;
    setLoading(true);
    setError(null);

    try {
      const result = await aiService.explainGitHubChanges(projectId, {
        raw_diff: '',
        include_github_activity: true,
      });
      if (seqRef.current !== seq) return;
      setSummary(result);
    } catch (err) {
      if (seqRef.current !== seq) return;
      const msg = getErrorMessage(err);
      setError(msg);
      showToast({
        variant: 'error',
        title: 'AI repository summary failed',
        message: msg,
      });
    } finally {
      if (seqRef.current === seq) {
        setLoading(false);
      }
    }
  };

  if (!hasRepoUrl || !projectId) {
    return (
      <EmptyState
        icon={<Sparkles size={20} />}
        title="No repository available to summarize"
        description="Link a public GitHub repository to generate an AI summary of returned commits and pull requests."
      />
    );
  }

  return (
    <div className={styles.panel}>
      <div className={styles.headerActions}>
        <p className={styles.basisNote}>
          Uses <code>POST /projects/{projectId}/ai/github/explain</code> with recent{' '}
          {hasPatchData
            ? 'commit patches, changed files, and PR activity'
            : 'commit & PR metadata (no source patches returned)'}
          . User-triggered only.
        </p>

        <Button
          type="button"
          variant="primary"
          size="sm"
          loading={loading}
          disabled={loading}
          onClick={() => void handleGenerate()}
        >
          {summary ? (
            <RefreshCw size={13} aria-hidden="true" />
          ) : (
            <Sparkles size={13} aria-hidden="true" />
          )}
          <span>
            {loading
              ? 'Generating summary...'
              : summary
                ? 'Regenerate Summary'
                : 'Generate Repository Summary'}
          </span>
        </Button>
      </div>

      {loading && <SkeletonList rows={2} label="Generating AI repository summary..." />}

      {error && (
        <Alert variant="danger" title="Unable to generate repository summary">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <span>{error}</span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={loading}
              onClick={() => void handleGenerate()}
            >
              <RefreshCw size={12} aria-hidden="true" />
              <span>Retry</span>
            </Button>
          </div>
        </Alert>
      )}

      {!loading && !error && !summary && (
        <EmptyState
          icon={<Sparkles size={20} />}
          title="No AI repository summary generated"
          description={
            commitCount === 0 && pullRequestCount === 0
              ? `No recent commits or PRs were returned for ${projectName}. You can still trigger an explanation check if metadata updates.`
              : `Click "Generate Repository Summary" to summarize ${commitCount} commit(s) and ${pullRequestCount} pull request(s) for ${projectName}.`
          }
        />
      )}

      {summary && (
        <div className={styles.resultCard} aria-label="AI generated repository summary">
          <div className={styles.badgeRow}>
            <Badge variant={summary.provider === 'mock' ? 'warning' : 'accent'}>
              {summary.provider === 'mock'
                ? 'AI Generated (Development Mock)'
                : `AI Generated · ${summary.provider}`}
            </Badge>
            <Badge variant="neutral">
              {hasPatchData
                ? 'Includes returned source patches'
                : 'Metadata & activity context only'}
            </Badge>
          </div>

          <p className={styles.summaryText}>{summary.summary}</p>

          {Object.keys(summary.impact_by_role).length > 0 && (
            <div>
              <h3 className={styles.subTitle}>Role &amp; Area Overview</h3>
              <div className={styles.roleList}>
                {Object.entries(summary.impact_by_role).map(([role, text]) => (
                  <div key={role} className={styles.roleRow}>
                    <span className={styles.roleKey}>{role}: </span>
                    <span>{text}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {summary.improvement_suggestions.length > 0 && (
            <div>
              <h3 className={styles.subTitle}>Suggested Attention Areas</h3>
              <ul className={styles.bulletList}>
                {summary.improvement_suggestions.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {summary.potential_bugs_or_risks.length > 0 && (
            <div>
              <h3 className={styles.subTitle}>Caveats &amp; Risks</h3>
              <ul className={styles.bulletList}>
                {summary.potential_bugs_or_risks.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
