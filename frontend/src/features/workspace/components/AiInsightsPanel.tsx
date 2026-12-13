import { Bot, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Select } from '../../../components/ui/Select';
import { Spinner } from '../../../components/ui/Spinner';
import type { AIProgressAnalysisResponse, ProjectResponse } from '../../../types/api';
import { getErrorMessage } from '../../../utils/errorParser';
import { aiService } from '../../ai/services/aiService';
import styles from './AiInsightsPanel.module.css';

export interface AiInsightsPanelProps {
  projects: ProjectResponse[];
}

export function AiInsightsPanel({ projects }: AiInsightsPanelProps) {
  const [selectedProjectId, setSelectedProjectId] = useState<number>(projects[0]?.id ?? 0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [insight, setInsight] = useState<AIProgressAnalysisResponse | null>(null);

  useEffect(() => {
    if (projects.length === 0) {
      setSelectedProjectId(0);
      return;
    }
    if (!projects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  const handleGenerate = async () => {
    if (!selectedProjectId) return;
    setLoading(true);
    setError(null);

    try {
      const response = await aiService.analyzeProjectProgress(selectedProjectId);
      setInsight(response);
    } catch (err) {
      setInsight(null);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  if (projects.length === 0) {
    return (
      <div className={styles.panel}>
        <p className={styles.hint}>
          Create a project first to request AI progress insights from the backend.
        </p>
      </div>
    );
  }

  return (
    <div className={styles.panel}>
      <div className={styles.controls}>
        <div className={styles.selectWrap}>
          <Select
            label="Project for AI Progress Analysis"
            value={selectedProjectId || ''}
            onChange={(event) => {
              setSelectedProjectId(Number(event.target.value));
              setInsight(null);
              setError(null);
            }}
            disabled={loading}
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </Select>
        </div>

        <Button
          variant="primary"
          onClick={() => void handleGenerate()}
          loading={loading}
          disabled={!selectedProjectId}
        >
          <Bot size={14} aria-hidden="true" />
          <span>{loading ? 'Generating insights...' : 'Generate AI Insights'}</span>
        </Button>
      </div>

      {!loading && !insight && !error && (
        <p className={styles.hint}>
          Click &ldquo;Generate AI Insights&rdquo; to invoke{' '}
          <code>POST /projects/{selectedProjectId}/ai/progress</code> on demand.
        </p>
      )}

      {loading && <Spinner label="Analyzing project progress via backend AI proxy..." />}

      {error && (
        <Alert variant="danger" title="AI Insights unavailable">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <span>{error}</span>
            <Button size="sm" variant="secondary" onClick={() => void handleGenerate()}>
              <RefreshCw size={12} aria-hidden="true" />
              <span>Retry</span>
            </Button>
          </div>
        </Alert>
      )}

      {insight && (
        <div className={styles.result}>
          <div className={styles.summaryHeader}>
            <span className={styles.completion}>
              Estimated completion: {Math.round(insight.completion_percentage)}%
            </span>
            <Badge variant="accent">Provider: {insight.provider}</Badge>
          </div>
          <p className={styles.summaryText}>{insight.summary}</p>

          <div className={styles.columns}>
            <div>
              <h3 className={styles.groupTitle}>Completed Highlights</h3>
              <ul className={styles.list}>
                {insight.completed_highlights.length > 0 ? (
                  insight.completed_highlights.map((item, idx) => <li key={idx}>{item}</li>)
                ) : (
                  <li>None reported.</li>
                )}
              </ul>
            </div>

            <div>
              <h3 className={styles.groupTitle}>In Progress</h3>
              <ul className={styles.list}>
                {insight.in_progress_items.length > 0 ? (
                  insight.in_progress_items.map((item, idx) => <li key={idx}>{item}</li>)
                ) : (
                  <li>None reported.</li>
                )}
              </ul>
            </div>

            <div>
              <h3 className={styles.groupTitle}>Blockers &amp; Risks</h3>
              <ul className={styles.list}>
                {insight.blockers_and_risks.length > 0 ? (
                  insight.blockers_and_risks.map((item, idx) => <li key={idx}>{item}</li>)
                ) : (
                  <li>None reported.</li>
                )}
              </ul>
            </div>

            <div>
              <h3 className={styles.groupTitle}>Next Steps</h3>
              <ul className={styles.list}>
                {insight.next_steps.length > 0 ? (
                  insight.next_steps.map((item, idx) => <li key={idx}>{item}</li>)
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
