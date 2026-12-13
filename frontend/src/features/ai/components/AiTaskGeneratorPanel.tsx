import { CheckSquare, Plus, RefreshCw, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { Spinner } from '../../../components/ui/Spinner';
import { useToast } from '../../../hooks/useToast';
import { useWorkspace } from '../../../hooks/useWorkspace';
import type { AISuggestedTaskItem, TaskPriority } from '../../../types/api';
import { getErrorMessage } from '../../../utils/errorParser';
import { validateTaskTitle } from '../../../utils/validators';
import { taskService } from '../../tasks/services/taskService';
import { aiService } from '../services/aiService';
import styles from './AiTaskGeneratorPanel.module.css';

interface ReviewableTask {
  id: string;
  selected: boolean;
  title: string;
  description: string;
  role: string;
  priority: TaskPriority;
  rationale: string;
  created: boolean;
  error: string | null;
}

export interface AiTaskGeneratorPanelProps {
  projectId: number;
  projectName: string;
  onTasksCreated?: () => void;
}

function normalizePriority(raw: string): TaskPriority {
  const lower = raw.trim().toLowerCase();
  if (lower === 'high' || lower === 'low' || lower === 'medium') {
    return lower;
  }
  return 'medium';
}

function toReviewable(item: AISuggestedTaskItem, index: number): ReviewableTask {
  return {
    id: `suggestion-${index}-${item.title}`,
    selected: true,
    title: item.title.trim().slice(0, 200),
    description: item.description.trim(),
    role: item.role,
    priority: normalizePriority(item.priority),
    rationale: item.rationale,
    created: false,
    error: null,
  };
}

export function AiTaskGeneratorPanel({
  projectId,
  projectName,
  onTasksCreated,
}: AiTaskGeneratorPanelProps) {
  const { notifyDataChanged } = useWorkspace();
  const { showToast } = useToast();

  const [focusArea, setFocusArea] = useState('');
  const [maxTasks, setMaxTasks] = useState(4);
  const [provider, setProvider] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<ReviewableTask[]>([]);

  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [createSummaryError, setCreateSummaryError] = useState<string | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    seqRef.current += 1;
    setProvider(null);
    setSuggestions([]);
    setGenerating(false);
    setGenerateError(null);
    setCreating(false);
    setCreateSummaryError(null);
  }, [projectId]);

  const handleGenerate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (generating) return;
    const seq = ++seqRef.current;
    setGenerateError(null);
    setCreateSummaryError(null);
    setGenerating(true);

    try {
      const response = await aiService.generateTasks(projectId, {
        focus_area: focusArea.trim() ? focusArea.trim() : null,
        max_tasks: maxTasks,
        // Never persist tasks directly from the AI proxy; require explicit user confirmation first.
        auto_create: false,
      });
      if (seqRef.current !== seq) return;

      setProvider(response.provider);
      setSuggestions(response.tasks.map((item, index) => toReviewable(item, index)));
    } catch (err) {
      if (seqRef.current !== seq) return;
      const msg = getErrorMessage(err);
      setGenerateError(msg);
      showToast({
        variant: 'error',
        title: 'Task generation failed',
        message: msg,
      });
    } finally {
      if (seqRef.current === seq) {
        setGenerating(false);
      }
    }
  };

  const pendingSelected = suggestions.filter((s) => s.selected && !s.created);

  const handleCreateSelected = async () => {
    if (pendingSelected.length === 0) return;

    for (const item of pendingSelected) {
      const titleError = validateTaskTitle(item.title);
      if (titleError) {
        setCreateSummaryError(`Task "${item.title || 'Untitled'}": ${titleError}`);
        return;
      }
    }

    setCreateSummaryError(null);
    setCreating(true);

    let createdCount = 0;
    let failedCount = 0;
    const updated = [...suggestions];

    for (let idx = 0; idx < updated.length; idx += 1) {
      const item = updated[idx];
      if (!item.selected || item.created) continue;

      try {
        await taskService.createTask(projectId, {
          title: item.title.trim(),
          description: item.description.trim() ? item.description.trim() : null,
          status: 'todo',
          priority: item.priority,
          assigned_to: null,
        });
        updated[idx] = { ...item, created: true, selected: false, error: null };
        createdCount += 1;
      } catch (err) {
        failedCount += 1;
        updated[idx] = { ...item, error: getErrorMessage(err) };
      }
    }

    setSuggestions(updated);
    setCreating(false);

    if (createdCount > 0) {
      notifyDataChanged();
      onTasksCreated?.();
      showToast({
        variant: failedCount > 0 ? 'warning' : 'success',
        title: failedCount > 0 ? 'Partial task creation' : 'Tasks created',
        message:
          failedCount > 0
            ? `Created ${createdCount} task(s) in ${projectName}; ${failedCount} failed.`
            : `Created ${createdCount} confirmed task(s) in ${projectName}.`,
      });
    } else if (failedCount > 0) {
      const msg = `Failed to create ${failedCount} selected task(s). Inspect item errors below.`;
      setCreateSummaryError(msg);
      showToast({
        variant: 'error',
        title: 'Task creation failed',
        message: msg,
      });
    }
  };

  return (
    <div className={styles.container}>
      <form className={styles.formRow} onSubmit={handleGenerate} noValidate>
        <Input
          label="Focus area (optional)"
          name="focus_area"
          placeholder="e.g. API validation, dashboard tests, error states"
          value={focusArea}
          onChange={(event) => setFocusArea(event.target.value)}
          maxLength={200}
          disabled={generating || creating}
        />

        <Select
          label="Max suggestions"
          name="max_tasks"
          value={String(maxTasks)}
          onChange={(event) => setMaxTasks(Number(event.target.value))}
          disabled={generating || creating}
        >
          <option value="3">3 tasks</option>
          <option value="4">4 tasks</option>
          <option value="6">6 tasks</option>
          <option value="10">10 tasks</option>
        </Select>

        <Button type="submit" variant="primary" loading={generating} disabled={creating}>
          <Sparkles size={14} aria-hidden="true" />
          <span>{generating ? 'Generating...' : 'Generate task suggestions'}</span>
        </Button>
      </form>

      {generating && <Spinner label="Generating task suggestions via backend AI..." />}

      {generateError && (
        <Alert variant="danger" title="Unable to generate task suggestions">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <span>{generateError}</span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={generating}
              onClick={() => {
                const fakeEvent = { preventDefault: () => undefined } as FormEvent<HTMLFormElement>;
                void handleGenerate(fakeEvent);
              }}
            >
              <RefreshCw size={12} aria-hidden="true" />
              <span>Retry</span>
            </Button>
          </div>
        </Alert>
      )}

      {!generating && suggestions.length === 0 && !generateError && (
        <EmptyState
          icon={<CheckSquare size={20} />}
          title="No AI task suggestions generated yet"
          description={`Request suggestions for ${projectName}. Nothing is added to your task list until you review and confirm creation.`}
        />
      )}

      {suggestions.length > 0 && (
        <>
          <div className={styles.reviewHeader}>
            <div className={styles.reviewMeta}>
              <strong>Review Suggestions ({suggestions.length})</strong>
              {provider && (
                <Badge variant={provider === 'mock' ? 'warning' : 'neutral'}>
                  {provider === 'mock' ? 'Development Mock' : `Provider: ${provider}`}
                </Badge>
              )}
            </div>

            <div className={styles.reviewActions}>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={creating}
                disabled={pendingSelected.length === 0 || generating}
                onClick={() => void handleCreateSelected()}
              >
                <Plus size={13} aria-hidden="true" />
                <span>
                  {creating
                    ? 'Creating tasks...'
                    : `Create selected tasks (${pendingSelected.length})`}
                </span>
              </Button>
            </div>
          </div>

          {createSummaryError && <Alert variant="danger">{createSummaryError}</Alert>}

          <div className={styles.suggestionList}>
            {suggestions.map((item, idx) => (
              <article
                key={item.id}
                className={`${styles.suggestionCard} ${item.selected ? styles.suggestionCardSelected : ''}`}
              >
                <div className={styles.cardTop}>
                  <label className={styles.checkLabel}>
                    <input
                      type="checkbox"
                      className={styles.checkbox}
                      checked={item.selected}
                      disabled={item.created || creating}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setSuggestions((prev) =>
                          prev.map((entry, i) =>
                            i === idx ? { ...entry, selected: checked } : entry,
                          ),
                        );
                      }}
                    />
                    <span className={styles.suggestionTitle}>{item.title}</span>
                  </label>

                  <div className={styles.badges}>
                    <Badge variant="neutral">{item.role}</Badge>
                    {item.created && <Badge variant="accent">Created</Badge>}
                  </div>
                </div>

                {item.description && (
                  <p className={styles.suggestionDesc}>{item.description}</p>
                )}

                {item.rationale && (
                  <p className={styles.rationale}>Rationale: {item.rationale}</p>
                )}

                {item.error && <Alert variant="danger">{item.error}</Alert>}

                <div className={styles.priorityRow}>
                  <label style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                    Priority:{' '}
                    <select
                      className={styles.prioritySelect}
                      value={item.priority}
                      disabled={item.created || creating}
                      onChange={(event) => {
                        const nextPriority = event.target.value as TaskPriority;
                        setSuggestions((prev) =>
                          prev.map((entry, i) =>
                            i === idx ? { ...entry, priority: nextPriority } : entry,
                          ),
                        );
                      }}
                      aria-label={`Priority for ${item.title}`}
                    >
                      <option value="low">low</option>
                      <option value="medium">medium</option>
                      <option value="high">high</option>
                    </select>
                  </label>

                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    Status on create: todo
                  </span>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
