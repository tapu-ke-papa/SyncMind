import { useState, type DragEvent } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { useAuth } from '../../../hooks/useAuth';
import { useToast } from '../../../hooks/useToast';
import { useWorkspace } from '../../../hooks/useWorkspace';
import type { TaskStatus } from '../../../types/api';
import { formatUtcDate } from '../../../utils/date';
import { getErrorMessage } from '../../../utils/errorParser';
import type { TaskWithContext } from '../../workspace/hooks/useDashboardData';
import { taskService } from '../services/taskService';
import styles from './TaskBoard.module.css';

const COLUMNS: Array<{ status: TaskStatus; label: string }> = [
  { status: 'todo', label: 'To Do' },
  { status: 'in_progress', label: 'In Progress' },
  { status: 'done', label: 'Done' },
];

export interface TaskBoardProps {
  tasks: TaskWithContext[];
  showProjectBadge?: boolean;
  onSelectTask?: (task: TaskWithContext) => void;
  onTaskUpdated?: () => void;
}

export function TaskBoard({
  tasks,
  showProjectBadge = true,
  onSelectTask,
  onTaskUpdated,
}: TaskBoardProps) {
  const { user } = useAuth();
  const { notifyDataChanged } = useWorkspace();
  const { showToast } = useToast();

  const [draggedTaskId, setDraggedTaskId] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<TaskStatus | null>(null);
  const [updatingTaskId, setUpdatingTaskId] = useState<number | null>(null);
  const [boardError, setBoardError] = useState<string | null>(null);

  const canUpdateTask = (task: TaskWithContext): boolean =>
    task.caller_team_role === 'owner' ||
    (user !== null && task.created_by === user.id);

  const moveTask = async (task: TaskWithContext, nextStatus: TaskStatus) => {
    if (task.status === nextStatus) return;

    if (!canUpdateTask(task)) {
      const msg = 'Only the task creator or team owner can update this task status.';
      setBoardError(msg);
      showToast({
        variant: 'warning',
        title: 'Permission required',
        message: msg,
      });
      return;
    }

    setBoardError(null);
    setUpdatingTaskId(task.id);
    try {
      await taskService.updateTask(task.project_id, task.id, { status: nextStatus });
      notifyDataChanged();
      onTaskUpdated?.();
      showToast({
        variant: 'success',
        title: 'Task updated',
        message: `"${task.title}" moved to ${nextStatus.replace('_', ' ')}.`,
      });
    } catch (err) {
      const msg = getErrorMessage(err);
      setBoardError(msg);
      showToast({
        variant: 'error',
        title: 'Unable to move task',
        message: msg,
      });
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>, columnStatus: TaskStatus) => {
    event.preventDefault();
    setDropTarget(null);
    const idRaw = event.dataTransfer.getData('text/plain') || String(draggedTaskId ?? '');
    const numericId = Number(idRaw);
    setDraggedTaskId(null);
    const task = tasks.find((t) => t.id === numericId);
    if (!task) return;
    void moveTask(task, columnStatus);
  };

  return (
    <div className={styles.wrapper}>
      {boardError && <Alert variant="danger">{boardError}</Alert>}

      <div className={styles.board} role="region" aria-label="Task Kanban board">
        {COLUMNS.map((column) => {
          const columnTasks = tasks.filter((t) => t.status === column.status);
          const isDropActive = dropTarget === column.status;

          return (
            <div
              key={column.status}
              className={`${styles.column} ${isDropActive ? styles.columnDropActive : ''}`}
              onDragOver={(event) => {
                event.preventDefault();
                if (dropTarget !== column.status) {
                  setDropTarget(column.status);
                }
              }}
              onDragLeave={() => {
                if (dropTarget === column.status) {
                  setDropTarget(null);
                }
              }}
              onDrop={(event) => handleDrop(event, column.status)}
              aria-label={`${column.label} column`}
            >
              <div className={styles.columnHeader}>
                <h3 className={styles.columnTitle}>{column.label}</h3>
                <Badge variant={column.status === 'done' ? 'accent' : 'neutral'}>
                  {columnTasks.length}
                </Badge>
              </div>

              <div className={styles.cards}>
                {columnTasks.length === 0 ? (
                  <div className={styles.emptyColumn}>No tasks in {column.label}</div>
                ) : (
                  columnTasks.map((task) => {
                    const editable = canUpdateTask(task);
                    return (
                      <article
                        key={task.id}
                        className={`${styles.card} ${editable ? styles.cardDraggable : ''}`}
                        draggable={editable}
                        onDragStart={(event) => {
                          if (!editable) {
                            event.preventDefault();
                            return;
                          }
                          setDraggedTaskId(task.id);
                          event.dataTransfer.setData('text/plain', String(task.id));
                          event.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggedTaskId(null);
                          setDropTarget(null);
                        }}
                      >
                        <button
                          type="button"
                          className={styles.cardTitleBtn}
                          onClick={() => onSelectTask?.(task)}
                        >
                          {task.title}
                        </button>

                        {task.description && (
                          <p className={styles.cardDesc}>{task.description}</p>
                        )}

                        <div className={styles.cardMeta}>
                          <div className={styles.badges}>
                            {showProjectBadge && (
                              <Badge variant="neutral">{task.project_name}</Badge>
                            )}
                            {task.priority && (
                              <Badge
                                variant={task.priority === 'high' ? 'warning' : 'neutral'}
                              >
                                {task.priority}
                              </Badge>
                            )}
                          </div>
                        </div>

                        <div className={styles.footerRow}>
                          <span>
                            {task.assignee ? task.assignee.username : 'Unassigned'}
                            {task.due_date ? ` · Due ${formatUtcDate(task.due_date)}` : ''}
                          </span>

                          {editable ? (
                            <label>
                              <span className="sr-only">Move {task.title} status</span>
                              <select
                                className={styles.statusSelect}
                                value={task.status}
                                disabled={updatingTaskId === task.id}
                                onChange={(event) =>
                                  void moveTask(task, event.target.value as TaskStatus)
                                }
                              >
                                <option value="todo">todo</option>
                                <option value="in_progress">in_progress</option>
                                <option value="done">done</option>
                              </select>
                            </label>
                          ) : (
                            <span
                              title="Only task creator or team owner can update status."
                              style={{ fontSize: '0.6875rem' }}
                            >
                              Read-only
                            </span>
                          )}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
