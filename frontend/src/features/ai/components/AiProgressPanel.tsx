import { Bot, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Spinner } from '../../../components/ui/Spinner';
import { useToast } from '../../../hooks/useToast';
import type { AIProgressAnalysisResponse } from '../../../types/api';
import { getErrorMessage } from '../../../utils/errorParser';
import { aiService } from '../services/aiService';
import styles from './AiProgressPanel.module.css';

export interface AiProgressPanelProps {
  projectId: number;
  projectName: string;
}

export function AiProgressPanel({ projectId, projectName }: AiProgressPanelProps) {
  const { showToast } = useToast();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<AIProgressAnalysisResponse | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    seqRef.current += 1;
    setLoading(false);
    setError(null);
    setReport(null);
  }, [projectId]);

  const handleAnalyze = async () => {
    if (loading) return;
    const seq = ++seqRef.current;
    setLoading(true);
    setError(null);

    try {
      const response = await aiService.analyzeProjectProgress(projectId);
      if (seqRef.current !== seq) return;
      setReport(response);
    } catch (err) {
      if (seqRef.current !== seq) return;
      const msg = getErrorMessage(err);
      setError(msg);
      showToast({
        variant: 'error',
        title: 'AI progress analysis failed',
        message: msg,
      });
    } finally {
      if (seqRef.current === seq) {
        setLoading(false);
      }
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.headerRow}>
        <p className={styles.hint}>
          On-demand intelligence via <code>POST /projects/{projectId}/ai/progress</code>. Never
          auto-triggered on render.
        </p>

        <Button
          type="button"
          variant="primary"
          loading={loading}
          onClick={() => void handleAnalyze()}
        >
          {report ? <RefreshCw size={14} aria-hidden="true" /> : <Bot size={14} aria-hidden="true" />}
          <span>
            {loading ? 'Analyzing progress...' : report ? 'Regenerate analysis' : 'Analyze project progress'}
          </span>
        </Button>
      </div>

      {loading && <Spinner label="Analyzing project progress via backend AI proxy..." />}

      {error && (
        <Alert variant="danger" title="Progress analysis unavailable">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <span>{error}</span>
            <Button size="sm" variant="secondary" onClick={() => void handleAnalyze()}>
              <RefreshCw size={12} aria-hidden="true" />
              <span>Retry</span>
            </Button>
          </div>
        </Alert>
      )}

      {!loading && !error && !report && (
        <EmptyState
          icon={<Bot size={20} />}
          title="No progress report generated yet"
          description={`Run AI progress analysis for ${projectName} to inspect completion highlights, remaining work, blockers, and next steps.`}
        />
      )}

      {report && (
        <div className={styles.report}>
          <div className={styles.reportTop}>
            <span className={styles.completion}>
              AI Completion Estimate: {Math.round(report.completion_percentage)}%
            </span>
            <Badge variant={report.provider === 'mock' ? 'warning' : 'accent'}>
              {report.provider === 'mock' ? 'Development Mock' : `Provider: ${report.provider}`}
            </Badge>
          </div>

          <div
            className={styles.track}
            role="progressbar"
            aria-valuenow={Math.round(report.completion_percentage)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="AI estimated completion"
          >
            <div
              className={styles.fill}
              style={{ width: `${Math.min(100, Math.max(0, Math.round(report.completion_percentage)))}%` }}
            />
          </div>

          <p className={styles.summaryText}>{report.summary}</p>

          <div className={styles.columns}>
            <div>
              <h3 className={styles.groupTitle}>Completed Work</h3>
              <ul className={styles.list}>
                {report.completed_highlights.length > 0 ? (
                  report.completed_highlights.map((item, idx) => <li key={idx}>{item}</li>)
                ) : (
                  <li>None reported.</li>
                )}
              </ul>
            </div>

            <div>
              <h3 className={styles.groupTitle}>Remaining / In Progress Work</h3>
              <ul className={styles.list}>
                {report.in_progress_items.length > 0 ? (
                  report.in_progress_items.map((item, idx) => <li key={idx}>{item}</li>)
                ) : (
                  <li>None reported.</li>
                )}
              </ul>
            </div>

            <div>
              <h3 className={styles.groupTitle}>Potential Blockers &amp; Risks</h3>
              <ul className={styles.list}>
                {report.blockers_and_risks.length > 0 ? (
                  report.blockers_and_risks.map((item, idx) => <li key={idx}>{item}</li>)
                ) : (
                  <li>No blockers reported.</li>
                )}
              </ul>
            </div>

            <div>
              <h3 className={styles.groupTitle}>Suggested Next Steps</h3>
              <ul className={styles.list}>
                {report.next_steps.length > 0 ? (
                  report.next_steps.map((item, idx) => <li key={idx}>{item}</li>)
                ) : (
                  <li>None reported.</li>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
