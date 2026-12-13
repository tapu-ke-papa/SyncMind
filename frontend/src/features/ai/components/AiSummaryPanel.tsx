import { FileText, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { Spinner } from '../../../components/ui/Spinner';
import { useToast } from '../../../hooks/useToast';
import type { AIDiscussionSummaryResponse } from '../../../types/api';
import { getErrorMessage } from '../../../utils/errorParser';
import { aiService } from '../services/aiService';
import styles from './AiSummaryPanel.module.css';

export interface AiSummaryPanelProps {
  projectId: number;
  projectName: string;
}

export function AiSummaryPanel({ projectId, projectName }: AiSummaryPanelProps) {
  const { showToast } = useToast();

  const [channelId, setChannelId] = useState('general');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summaryData, setSummaryData] = useState<AIDiscussionSummaryResponse | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    seqRef.current += 1;
    setLoading(false);
    setError(null);
    setSummaryData(null);
  }, [projectId]);

  const runSummarize = async () => {
    if (loading) return;
    const cleanChannel = channelId.trim() || 'general';
    const seq = ++seqRef.current;
    setLoading(true);
    setError(null);

    try {
      const response = await aiService.summarizeDiscussions(projectId, {
        channel_id: cleanChannel,
      });
      if (seqRef.current !== seq) return;
      setSummaryData(response);
    } catch (err) {
      if (seqRef.current !== seq) return;
      const msg = getErrorMessage(err);
      setError(msg);
      showToast({
        variant: 'error',
        title: 'Discussion summary failed',
        message: msg,
      });
    } finally {
      if (seqRef.current === seq) {
        setLoading(false);
      }
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void runSummarize();
  };

  return (
    <div className={styles.container}>
      <form className={styles.controlsRow} onSubmit={handleSubmit} noValidate>
        <Input
          label="Discussion channel label"
          name="channel_id"
          placeholder="general"
          maxLength={100}
          value={channelId}
          onChange={(event) => setChannelId(event.target.value)}
          disabled={loading}
          hint="Backend indexes recent project messages under this channel identifier."
        />

        <Button type="submit" variant="primary" loading={loading}>
          {summaryData ? <RefreshCw size={14} aria-hidden="true" /> : <FileText size={14} aria-hidden="true" />}
          <span>
            {loading
              ? 'Summarizing...'
              : summaryData
                ? 'Regenerate summary'
                : 'Generate summary'}
          </span>
        </Button>
      </form>

      {loading && <Spinner label="Summarizing project discussions via backend AI..." />}

      {error && (
        <Alert variant="danger" title="Unable to generate project summary">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <span>{error}</span>
            <Button size="sm" variant="secondary" onClick={() => void runSummarize()}>
              <RefreshCw size={12} aria-hidden="true" />
              <span>Retry</span>
            </Button>
          </div>
        </Alert>
      )}

      {!loading && !error && !summaryData && (
        <EmptyState
          icon={<FileText size={20} />}
          title="No discussion summary generated yet"
          description={`Summarize team messages and key decisions for ${projectName} via POST /projects/${projectId}/ai/summarize.`}
        />
      )}

      {summaryData && (
        <div className={styles.card}>
          <div className={styles.cardTop}>
            <strong style={{ fontSize: 'var(--text-sm)' }}>Discussion Summary</strong>
            <Badge variant={summaryData.provider === 'mock' ? 'warning' : 'accent'}>
              {summaryData.provider === 'mock'
                ? 'Development Mock'
                : `Provider: ${summaryData.provider}`}
            </Badge>
          </div>

          <p className={styles.summaryText}>{summaryData.summary}</p>

          <div className={styles.columns}>
            <div>
              <h3 className={styles.groupTitle}>Key Decisions</h3>
              <ul className={styles.list}>
                {summaryData.key_decisions.length > 0 ? (
                  summaryData.key_decisions.map((item, idx) => <li key={idx}>{item}</li>)
                ) : (
                  <li>None reported.</li>
                )}
              </ul>
            </div>

            <div>
              <h3 className={styles.groupTitle}>Open Questions</h3>
              <ul className={styles.list}>
                {summaryData.open_questions.length > 0 ? (
                  summaryData.open_questions.map((item, idx) => <li key={idx}>{item}</li>)
                ) : (
                  <li>None reported.</li>
                )}
              </ul>
            </div>

            <div>
              <h3 className={styles.groupTitle}>Action Items</h3>
              <ul className={styles.list}>
                {summaryData.action_items.length > 0 ? (
                  summaryData.action_items.map((item, idx) => <li key={idx}>{item}</li>)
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
