import { CheckSquare } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SkeletonList } from '../../../components/ui/Skeleton';
import { ROUTES } from '../../../constants/routes';
import { useAuth } from '../../../hooks/useAuth';
import { useToast } from '../../../hooks/useToast';
import { useWorkspace } from '../../../hooks/useWorkspace';
import type { TaskPriority, TaskStatus } from '../../../types/api';
import { formatUtcDate } from '../../../utils/date';
import { getErrorMessage } from '../../../utils/errorParser';
import type { TaskWithContext } from '../../workspace/hooks/useDashboardData';
import { taskService } from '../services/taskService';
import styles from './MyTasksSection.module.css';

type StatusFilter = 'all' | TaskStatus;

export interface MyTasksSectionProps {
  tasks: TaskWithContext[];
  loading: boolean;
  error?: string | null;
  limit?: number;
  hideStatusFilter?: boolean;
  onSelectTask?: (task: TaskWithContext) => void;
}

function getStatusVariant(status: TaskStatus): 'neutral' | 'accent' | 'warning' {
  if (status === 'done') return 'accent';
  if (status === 'in_progress') return 'warning';
  return 'neutral';
}

function getPriorityVariant(priority: TaskPriority): 'neutral' | 'accent' | 'warning' {
  if (priority === 'high') return 'warning';
  return 'neutral';
}

export function MyTasksSection({
  tasks,
  loading,
  error,
  limit,
  hideStatusFilter = false,
  onSelectTask,
}: MyTasksSectionProps) {
  const { user } = useAuth();
  const { notifyDataChanged } = useWorkspace();
  const { showToast } = useToast();

  const [filter, setFilter] = useState<StatusFilter>('all');
  const [updatingTaskId, setUpdatingTaskId] = useState<number | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const counts = useMemo(() => {
    return {
      all: tasks.length,
      todo: tasks.filter((t) => t.status === 'todo').length,
      in_progress: tasks.filter((t) => t.status === 'in_progress').length,
      done: tasks.filter((t) => t.status === 'done').length,
    };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const base =
      hideStatusFilter || filter === 'all'
        ? tasks
        : tasks.filter((t) => t.status === filter);
    return typeof limit === 'number' ? base.slice(0, limit) : base;
  }, [tasks, filter, limit, hideStatusFilter]);

  const handleStatusChange = async (task: TaskWithContext, nextStatus: TaskStatus) => {
    if (task.status === nextStatus) return;
    setUpdateError(null);
    setUpdatingTaskId(task.id);

    try {
      await taskService.updateTask(task.project_id, task.id, { status: nextStatus });
      notifyDataChanged();
      showToast({
        variant: 'success',
        title: 'Task updated',
        message: `"${task.title}" moved to ${nextStatus.replace('_', ' ')}.`,
      });
    } catch (err) {
      const msg = getErrorMessage(err);
      setUpdateError(msg);
      showToast({
        variant: 'error',
        title: 'Task update failed',
        message: msg,
      });
    } finally {
      setUpdatingTaskId(null);
    }
  };

  if (loading && tasks.length === 0) {
    return <SkeletonList rows={3} label="Loading assigned tasks..." />;
  }

  return (
    <div className={styles.section}>
      {error && <Alert variant="danger">{error}</Alert>}
      {updateError && <Alert variant="danger">{updateError}</Alert>}

      {!hideStatusFilter && (
        <div className={styles.toolbar}>
          <div className={styles.filterGroup} role="tablist" aria-label="Filter tasks by status">
            {(
              [
                { key: 'all', label: `All (${counts.all})` },
                { key: 'todo', label: `todo (${counts.todo})` },
                { key: 'in_progress', label: `in_progress (${counts.in_progress})` },
                { key: 'done', label: `done (${counts.done})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={filter === tab.key}
                className={`${styles.filterBtn} ${filter === tab.key ? styles.filterBtnActive : ''}`}
                onClick={() => setFilter(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {tasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare size={20} />}
          title="You're all caught up."
          description="No tasks are currently assigned to your account across workspace projects."
        />
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare size={20} />}
          title={`No ${filter} tasks`}
          description="Switch status filters to view other tasks assigned to you."
        />
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Task</th>
                <th>Project</th>
                <th>Status</th>
                <th>Priority</th>
                <th>Due Date</th>
                <th>Assignee</th>
              </tr>
            </thead>
            <tbody>
              {filteredTasks.map((task) => {
                const canUpdate =
                  task.caller_team_role === 'owner' ||
                  (user !== null && task.created_by === user.id);

                return (
                  <tr key={task.id}>
                    <td>
                      {onSelectTask ? (
                        <button
                          type="button"
                          onClick={() => onSelectTask(task)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            textAlign: 'left',
                            fontWeight: 500,
                            color: 'var(--text-primary)',
                          }}
                        >
                          {task.title}
                        </button>
                      ) : (
                        <div className={styles.taskTitle}>{task.title}</div>
                      )}
                      {task.description && (
                        <div className={styles.muted} style={{ marginTop: '2px' }}>
                          {task.description}
                        </div>
                      )}
                    </td>
                    <td>
                      <Link
                        to={ROUTES.projectDetail(task.project_id)}
                        className={styles.taskProject}
                      >
                        {task.project_name}
                      </Link>
                    </td>
                    <td>
                      {canUpdate ? (
                        <label>
                          <span className="sr-only">Update status for {task.title}</span>
                          <select
                            className={styles.statusSelect}
                            value={task.status}
                            disabled={updatingTaskId === task.id}
                            onChange={(event) =>
                              void handleStatusChange(task, event.target.value as TaskStatus)
                            }
                          >
                            <option value="todo">todo</option>
                            <option value="in_progress">in_progress</option>
                            <option value="done">done</option>
                          </select>
                        </label>
                      ) : (
                        <div
                          title="Backend permits only the task creator or team owner to update status."
                        >
                          <Badge variant={getStatusVariant(task.status)}>{task.status}</Badge>
                        </div>
                      )}
                    </td>
                    <td>
                      {task.priority ? (
                        <Badge variant={getPriorityVariant(task.priority)}>{task.priority}</Badge>
                      ) : (
                        <span className={styles.muted}>—</span>
                      )}
                    </td>
                    <td>
                      {task.due_date ? (
                        <span>{formatUtcDate(task.due_date)}</span>
                      ) : (
                        <span className={styles.muted}>—</span>
                      )}
                    </td>
                    <td>
                      {task.assignee ? (
                        <span>{task.assignee.username}</span>
                      ) : (
                        <span className={styles.muted}>Unassigned</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
