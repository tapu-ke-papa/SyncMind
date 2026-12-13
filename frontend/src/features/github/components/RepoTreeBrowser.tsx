import { Eye, FileCode2, FolderTree, RefreshCw, Search, ShieldAlert, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { SkeletonList } from '../../../components/ui/Skeleton';
import { Spinner } from '../../../components/ui/Spinner';
import type { GitHubRepoFileResponse, GitHubRepoTreeResponse } from '../../../types/api';
import { getErrorMessage } from '../../../utils/errorParser';
import { githubService } from '../services/githubService';
import styles from './RepoTreeBrowser.module.css';

export interface RepoTreeBrowserProps {
  projectId: number | null;
  tree: GitHubRepoTreeResponse | null;
  loading: boolean;
  error: string | null;
  focusPaths: string[];
  onToggleFocusPath: (path: string) => void;
  onRetry: () => void;
}

export function RepoTreeBrowser({
  projectId,
  tree,
  loading,
  error,
  focusPaths,
  onToggleFocusPath,
  onRetry,
}: RepoTreeBrowserProps) {
  const [pathFilter, setPathFilter] = useState('');
  const [inspectedFile, setInspectedFile] = useState<GitHubRepoFileResponse | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileSeqRef = useRef(0);

  useEffect(() => {
    fileSeqRef.current += 1;
    setInspectedFile(null);
    setFileLoading(false);
    setFileError(null);
    setPathFilter('');
  }, [projectId]);

  const filteredEntries = useMemo(() => {
    const entries = tree?.entries ?? [];
    const normalized = pathFilter.trim().toLowerCase();
    if (!normalized) return entries;
    return entries.filter((entry) => entry.path.toLowerCase().includes(normalized));
  }, [tree, pathFilter]);

  const handleInspectFile = async (path: string) => {
    if (!projectId) return;
    const seq = ++fileSeqRef.current;
    setFileLoading(true);
    setFileError(null);

    try {
      const response = await githubService.getProjectRepoFile(projectId, path);
      if (fileSeqRef.current !== seq) return;
      setInspectedFile(response);
    } catch (err) {
      if (fileSeqRef.current !== seq) return;
      setFileError(getErrorMessage(err));
    } finally {
      if (fileSeqRef.current === seq) {
        setFileLoading(false);
      }
    }
  };

  if (loading && !tree) {
    return <SkeletonList rows={3} label="Loading repository directory structure..." />;
  }

  if (error) {
    return (
      <Alert variant="danger" title="Repository structure unavailable">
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

  if (!tree || tree.total_files === 0) {
    return (
      <EmptyState
        icon={<FolderTree size={20} />}
        title="No repository files found"
        description="This repository tree is currently empty or contains no non-ignored files."
      />
    );
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.metaRow}>
        <span>
          Branch: <code>{tree.branch}</code>
        </span>
        {tree.head_sha && (
          <span>
            HEAD: <code>{tree.head_sha.slice(0, 7)}</code>
          </span>
        )}
        <span>
          Showing {tree.returned_files} of {tree.total_files} non-ignored files
        </span>
        {tree.cached && <Badge variant="neutral">Cached for HEAD SHA</Badge>}
        {tree.truncated && <Badge variant="warning">Tree truncated</Badge>}
      </div>

      <div className={styles.summaryBar} aria-label="Detected repository languages and manifests">
        {tree.languages.slice(0, 6).map((lang) => (
          <Badge key={lang.extension} variant="neutral">
            {lang.extension}: {lang.count}
          </Badge>
        ))}
        {tree.manifests.slice(0, 4).map((manifest) => (
          <Badge key={manifest} variant="accent">
            Manifest: {manifest}
          </Badge>
        ))}
      </div>

      <div className={styles.filterRow}>
        <div className={styles.searchInputWrap}>
          <Input
            label="Filter repository files"
            name="repo_tree_filter"
            placeholder="Filter by file path or extension..."
            value={pathFilter}
            onChange={(event) => setPathFilter(event.target.value)}
            rightAddon={<Search size={14} aria-hidden="true" />}
          />
        </div>
      </div>

      <ul className={styles.treeList} aria-label="Repository file tree">
        {filteredEntries.length === 0 ? (
          <li className={styles.emptyFilterRow}>
            <span>No repository files match &ldquo;{pathFilter.trim()}&rdquo;.</span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setPathFilter('')}
            >
              Clear filter
            </Button>
          </li>
        ) : (
          filteredEntries.map((entry) => {
            const isFocused = focusPaths.includes(entry.path);
            const isInspected = inspectedFile?.path === entry.path;
            return (
              <li
                key={entry.path}
                className={`${styles.treeRow} ${isInspected ? styles.treeRowActive : ''}`}
                aria-current={isInspected ? 'true' : undefined}
              >
                <div className={styles.fileMain}>
                  <label className={styles.fileCheck}>
                    <input
                      type="checkbox"
                      checked={isFocused}
                      disabled={entry.is_sensitive || (!isFocused && focusPaths.length >= 10)}
                      onChange={() => onToggleFocusPath(entry.path)}
                      aria-label={`Select ${entry.path} as AI focus path`}
                    />
                    <span className={styles.filePath}>{entry.path}</span>
                  </label>
                  {entry.is_sensitive && (
                    <Badge variant="warning">
                      <ShieldAlert size={11} aria-hidden="true" /> Sensitive path
                    </Badge>
                  )}
                </div>

                <div className={styles.fileActions}>
                  <span className={styles.fileSize}>{entry.size} B</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => void handleInspectFile(entry.path)}
                    aria-label={`Inspect ${entry.path}`}
                  >
                    <Eye size={12} aria-hidden="true" />
                    <span>Inspect</span>
                  </Button>
                </div>
              </li>
            );
          })
        )}
      </ul>

      {fileLoading && <Spinner size="sm" label="Fetching sanitized file content..." />}

      {fileError && (
        <Alert variant="danger" title="Unable to inspect file">
          {fileError}
        </Alert>
      )}

      {inspectedFile && (
        <div className={styles.previewBox} aria-label={`File preview for ${inspectedFile.path}`}>
          <div className={styles.previewHeader}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
              <FileCode2 size={14} aria-hidden="true" />
              <code>{inspectedFile.path}</code>
              {inspectedFile.redacted && <Badge variant="warning">Redacted</Badge>}
              {inspectedFile.truncated && <Badge variant="neutral">Truncated</Badge>}
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setInspectedFile(null)}
              aria-label="Close file preview"
            >
              <X size={12} aria-hidden="true" />
              <span>Close</span>
            </Button>
          </div>
          {inspectedFile.redacted && (
            <div className={styles.redactionNote}>
              <ShieldAlert size={13} aria-hidden="true" />
              <span>
                Sensitive path or credential literals scrubbed server-side before returning preview.
              </span>
            </div>
          )}
          <pre className={styles.previewPre}>{inspectedFile.content}</pre>
        </div>
      )}
    </div>
  );
}
