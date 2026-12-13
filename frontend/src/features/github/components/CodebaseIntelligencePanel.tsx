import {
  CheckCircle2,
  FolderTree,
  GitFork,
  Layers,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SkeletonList } from '../../../components/ui/Skeleton';
import { useToast } from '../../../hooks/useToast';
import type {
  AIRepositoryAnalysisResponse,
  AIRepositoryFinding,
  GitHubRepoTreeResponse,
} from '../../../types/api';
import { getErrorMessage } from '../../../utils/errorParser';
import { aiService } from '../../ai/services/aiService';
import styles from './CodebaseIntelligencePanel.module.css';
import { RepoTreeBrowser } from './RepoTreeBrowser';

export interface CodebaseIntelligencePanelProps {
  projectId: number | null;
  projectName: string;
  hasRepoUrl: boolean;
  tree: GitHubRepoTreeResponse | null;
  treeLoading: boolean;
  treeError: string | null;
  onRefreshTree: () => void;
}

function severityVariant(severity: string): 'warning' | 'neutral' {
  const lower = severity.toLowerCase();
  if (lower === 'high' || lower === 'medium') return 'warning';
  return 'neutral';
}

function renderFindingCard(finding: AIRepositoryFinding, index: number) {
  const location =
    finding.file_path && finding.line_number
      ? `${finding.file_path}:${finding.line_number}`
      : finding.file_path ?? null;

  return (
    <div key={`${finding.title}-${index}`} className={styles.findingCard}>
      <div className={styles.findingHeader}>
        <span className={styles.findingTitle}>{finding.title}</span>
        <div className={styles.badgeWrap}>
          <Badge variant={finding.source === 'deterministic' ? 'neutral' : 'accent'}>
            {finding.source === 'deterministic' ? 'Deterministic Check' : 'AI Assessment'}
          </Badge>
          <Badge variant={severityVariant(finding.severity)}>{finding.severity}</Badge>
        </div>
      </div>

      {location && <div className={styles.findingMeta}>{location}</div>}
      <p className={styles.findingDetail}>{finding.detail}</p>
      {finding.recommendation && (
        <p className={styles.findingDetail}>
          <strong>Recommendation:</strong> {finding.recommendation}
        </p>
      )}
    </div>
  );
}

export function CodebaseIntelligencePanel({
  projectId,
  projectName,
  hasRepoUrl,
  tree,
  treeLoading,
  treeError,
  onRefreshTree,
}: CodebaseIntelligencePanelProps) {
  const { showToast } = useToast();
  const [focusPaths, setFocusPaths] = useState<string[]>([]);
  const [analysis, setAnalysis] = useState<AIRepositoryAnalysisResponse | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    seqRef.current += 1;
    setFocusPaths([]);
    setAnalysis(null);
    setAnalyzing(false);
    setAnalysisError(null);
  }, [projectId]);

  const handleToggleFocusPath = (path: string) => {
    setFocusPaths((prev) =>
      prev.includes(path)
        ? prev.filter((item) => item !== path)
        : prev.length >= 10
          ? prev
          : [...prev, path],
    );
  };

  const handleAnalyze = async (refreshCache = false) => {
    if (!projectId || !hasRepoUrl || analyzing) return;
    const seq = ++seqRef.current;
    setAnalyzing(true);
    setAnalysisError(null);

    try {
      const response = await aiService.analyzeRepository(projectId, {
        focus_paths: focusPaths,
        include_file_contents: true,
        refresh_cache: refreshCache,
      });
      if (seqRef.current !== seq) return;
      setAnalysis(response);
      if (refreshCache) {
        onRefreshTree();
      }
    } catch (err) {
      if (seqRef.current !== seq) return;
      const msg = getErrorMessage(err);
      setAnalysisError(msg);
      showToast({
        variant: 'error',
        title: 'Repository intelligence analysis failed',
        message: msg,
      });
    } finally {
      if (seqRef.current === seq) {
        setAnalyzing(false);
      }
    }
  };

  if (!hasRepoUrl || !projectId) {
    return (
      <EmptyState
        icon={<FolderTree size={20} />}
        title="No repository linked for codebase analysis"
        description="Attach a public GitHub repository URL to inspect its structure, health indicators, and architecture."
      />
    );
  }

  const healthSource = analysis?.health_indicators ?? tree?.health_indicators ?? null;
  const sensitiveCount = analysis
    ? analysis.health_indicators.sensitive_paths_count
    : tree?.health_indicators.sensitive_paths_detected.length ?? 0;

  return (
    <div className={styles.wrapper}>
      <Card>
        <div className={styles.actionHeader} style={{ marginBottom: 'var(--space-3)' }}>
          <h2 className={styles.subHeading}>
            <ShieldCheck size={16} aria-hidden="true" />
            <span>Deterministic Repository Health Indicators</span>
          </h2>
          <Badge variant="neutral">Verifiable Checks · No Arbitrary Score</Badge>
        </div>

        {!healthSource ? (
          treeError ? (
            <Alert variant="warning" title="Health indicators unavailable">
              Deterministic structure checks require a reachable repository tree from the backend.
            </Alert>
          ) : (
            <p className={styles.bodyText}>
              Loading deterministic structure indicators from GitHub tree...
            </p>
          )
        ) : (
          <div className={styles.healthGrid}>
            <div className={styles.healthItem}>
              <span className={styles.healthLabel}>README Docs</span>
              <Badge variant={healthSource.has_readme ? 'accent' : 'warning'}>
                {healthSource.has_readme ? 'Present' : 'Missing'}
              </Badge>
            </div>
            <div className={styles.healthItem}>
              <span className={styles.healthLabel}>Automated Tests</span>
              <Badge variant={healthSource.has_tests ? 'accent' : 'warning'}>
                {healthSource.has_tests ? 'Detected' : 'Not detected'}
              </Badge>
            </div>
            <div className={styles.healthItem}>
              <span className={styles.healthLabel}>CI Workflow</span>
              <Badge variant={healthSource.has_ci_config ? 'accent' : 'neutral'}>
                {healthSource.has_ci_config ? 'Configured' : 'None found'}
              </Badge>
            </div>
            <div className={styles.healthItem}>
              <span className={styles.healthLabel}>Manifest / Deps</span>
              <Badge variant={healthSource.has_manifest ? 'accent' : 'warning'}>
                {healthSource.has_manifest ? 'Present' : 'Missing'}
              </Badge>
            </div>
            <div className={styles.healthItem}>
              <span className={styles.healthLabel}>.env Example</span>
              <Badge variant={healthSource.has_env_example ? 'accent' : 'neutral'}>
                {healthSource.has_env_example ? 'Present' : 'Not found'}
              </Badge>
            </div>
            <div className={styles.healthItem}>
              <span className={styles.healthLabel}>Sensitive Paths in Tree</span>
              <Badge variant={sensitiveCount > 0 ? 'warning' : 'accent'}>
                {sensitiveCount} flagged
              </Badge>
            </div>
          </div>
        )}
      </Card>

      <Card>
        <div className={styles.actionHeader} style={{ marginBottom: 'var(--space-3)' }}>
          <h2 className={styles.subHeading}>
            <FolderTree size={16} aria-hidden="true" />
            <span>Repository Structure &amp; File Inspector</span>
          </h2>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={onRefreshTree}
            disabled={treeLoading}
          >
            <RefreshCw size={12} aria-hidden="true" />
            <span>Refresh Tree</span>
          </Button>
        </div>

        <RepoTreeBrowser
          projectId={projectId}
          tree={tree}
          loading={treeLoading}
          error={treeError}
          focusPaths={focusPaths}
          onToggleFocusPath={handleToggleFocusPath}
          onRetry={onRefreshTree}
        />
      </Card>

      <Card>
        <div className={styles.actionHeader} style={{ marginBottom: 'var(--space-3)' }}>
          <div>
            <h2 className={styles.subHeading}>
              <Sparkles size={16} aria-hidden="true" />
              <span>AI Codebase Architecture, Dependencies &amp; Risk Analysis</span>
            </h2>
            <p className={styles.bodyText} style={{ fontSize: 'var(--text-xs)', marginTop: '4px' }}>
              User-triggered via <code>POST /projects/{projectId}/ai/repository/analyze</code>.
              Prioritizes selected focus files plus key manifests/entry points within strict token
              and GitHub rate-limit budgets.
            </p>
          </div>

          <div className={styles.actionButtons}>
            {analysis && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={analyzing}
                onClick={() => void handleAnalyze(true)}
              >
                <RefreshCw size={12} aria-hidden="true" />
                <span>Refresh &amp; Re-analyze</span>
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="primary"
              loading={analyzing}
              disabled={analyzing}
              onClick={() => void handleAnalyze(false)}
            >
              <Sparkles size={13} aria-hidden="true" />
              <span>{analyzing ? 'Analyzing codebase...' : 'Analyze Codebase with AI'}</span>
            </Button>
          </div>
        </div>

        {focusPaths.length > 0 && (
          <div className={styles.focusChips} style={{ marginBottom: 'var(--space-3)' }}>
            <span className={styles.healthLabel} style={{ fontSize: 'var(--text-xs)' }}>
              Focus paths ({focusPaths.length}/10):
            </span>
            {focusPaths.map((path) => (
              <button
                key={path}
                type="button"
                className={styles.focusChipBtn}
                onClick={() => handleToggleFocusPath(path)}
                aria-label={`Remove focus path ${path}`}
              >
                <span>{path}</span>
                <X size={11} aria-hidden="true" />
              </button>
            ))}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setFocusPaths([])}
            >
              Clear all
            </Button>
          </div>
        )}

        {analyzing && (
          <SkeletonList
            rows={3}
            label={`Analyzing prioritized source files for ${projectName}...`}
          />
        )}

        {analysisError && (
          <Alert variant="danger" title="AI codebase analysis failed">
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
              <span>{analysisError}</span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => void handleAnalyze(false)}
              >
                <RefreshCw size={12} aria-hidden="true" />
                <span>Retry</span>
              </Button>
            </div>
          </Alert>
        )}

        {!analyzing && !analysis && !analysisError && (
          <EmptyState
            icon={<Layers size={20} />}
            title="Codebase analysis not yet run"
            description="Optionally check priority files above, then click Analyze Codebase with AI to inspect architecture, module relationships, quality, and security."
          />
        )}

        {analysis && (
          <div className={styles.wrapper} aria-label="Repository codebase analysis report">
            <div className={styles.coverageBanner}>
              <div className={styles.badgeWrap} style={{ marginBottom: 'var(--space-2)' }}>
                <Badge variant={analysis.provider === 'mock' ? 'warning' : 'accent'}>
                  {analysis.provider === 'mock'
                    ? 'AI Generated (Development Mock)'
                    : `AI Generated · ${analysis.provider}`}
                </Badge>
                <Badge variant="neutral">
                  Analyzed {analysis.analysis_scope.analyzed_files_count} of{' '}
                  {analysis.analysis_scope.total_tree_files} files
                </Badge>
                <Badge variant="neutral">
                  {analysis.branch}@{analysis.head_sha.slice(0, 7) || 'HEAD'}
                </Badge>
                {analysis.analysis_scope.cached && <Badge variant="neutral">HEAD Cache Hit</Badge>}
                {analysis.analysis_scope.truncated && (
                  <Badge variant="warning">Sample/File Budget Applied</Badge>
                )}
                <Badge
                  variant={
                    analysis.health_indicators.static_secret_hits > 0 ? 'warning' : 'accent'
                  }
                >
                  Static Secret Hits: {analysis.health_indicators.static_secret_hits}
                </Badge>
              </div>
              <div>
                Sampled files:{' '}
                {analysis.analysis_scope.sampled_files.length > 0
                  ? analysis.analysis_scope.sampled_files.join(', ')
                  : 'Tree metadata only'}
              </div>
            </div>

            <div className={styles.sectionBlock}>
              <h3 className={styles.subHeading}>
                <Layers size={14} aria-hidden="true" />
                <span>Architecture Overview</span>
              </h3>
              <p className={styles.bodyText}>{analysis.architecture_summary}</p>
              {analysis.detected_stack.length > 0 && (
                <div className={styles.badgeWrap} aria-label="Detected stack">
                  {analysis.detected_stack.map((item) => (
                    <Badge key={item} variant="accent">
                      {item}
                    </Badge>
                  ))}
                </div>
              )}
              {analysis.component_responsibilities.length > 0 && (
                <ul className={styles.bulletList}>
                  {analysis.component_responsibilities.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className={styles.reportColumns}>
              <div className={styles.sectionBlock}>
                <h3 className={styles.subHeading}>
                  <GitFork size={14} aria-hidden="true" />
                  <span>Module Relationships (Static Extraction)</span>
                </h3>
                {analysis.module_relationships.length === 0 ? (
                  <p className={styles.findingDetail}>
                    No import edges detected in the sampled source files.
                  </p>
                ) : (
                  <div className={styles.findingsList}>
                    {analysis.module_relationships.map((edge) => (
                      <div key={edge.source} className={styles.edgeRow}>
                        <code>{edge.source}</code> → {edge.targets.join(', ')}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className={styles.sectionBlock}>
                <h3 className={styles.subHeading}>
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <span>External Dependencies (Manifests)</span>
                </h3>
                {analysis.external_dependencies.length === 0 ? (
                  <p className={styles.findingDetail}>
                    No external dependency manifests parsed in sampled files.
                  </p>
                ) : (
                  <div className={styles.badgeWrap}>
                    {analysis.external_dependencies.map((dep) => (
                      <Badge key={dep} variant="neutral">
                        {dep}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className={styles.reportColumns}>
              <div className={styles.sectionBlock}>
                <h3 className={styles.subHeading}>
                  <Wrench size={14} aria-hidden="true" />
                  <span>Code Quality &amp; Maintainability Insights</span>
                </h3>
                {analysis.code_quality_insights.length === 0 ? (
                  <p className={styles.findingDetail}>
                    No maintainability issues reported for the sampled files.
                  </p>
                ) : (
                  <div className={styles.findingsList}>
                    {analysis.code_quality_insights.map(renderFindingCard)}
                  </div>
                )}
              </div>

              <div className={styles.sectionBlock}>
                <h3 className={styles.subHeading}>
                  <ShieldAlert size={14} aria-hidden="true" />
                  <span>Security Review (Static + Sampled AI)</span>
                </h3>
                {analysis.security_findings.length === 0 ? (
                  <p className={styles.findingDetail}>
                    No static or sampled security issues flagged in inspected files (not a full SAST
                    scan).
                  </p>
                ) : (
                  <div className={styles.findingsList}>
                    {analysis.security_findings.map(renderFindingCard)}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
