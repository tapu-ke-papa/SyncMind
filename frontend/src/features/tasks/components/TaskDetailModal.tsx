import { Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { Select } from '../../../components/ui/Select';
import { Textarea } from '../../../components/ui/Textarea';
import fieldStyles from '../../../components/ui/FormField.module.css';
import { useAuth } from '../../../hooks/useAuth';
import { useToast } from '../../../hooks/useToast';
import { useWorkspace } from '../../../hooks/useWorkspace';
import type {
  TaskPriority,
  TaskStatus,
  TeamMemberResponse,
} from '../../../types/api';
import { formatUtcDateTime } from '../../../utils/date';
import { ApiError, getErrorMessage } from '../../../utils/errorParser';
import { validateTaskTitle } from '../../../utils/validators';
import type { TaskWithContext } from '../../workspace/hooks/useDashboardData';
import { teamService } from '../../workspace/services/teamService';
import { taskService } from '../services/taskService';

export interface TaskDetailModalProps {
  open: boolean;
  task: TaskWithContext | null;
  onClose: () => void;
  onUpdated?: () => void;
}

function toLocalInputValue(isoString: string | null): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const offsetMs = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

export function TaskDetailModal({
  open,
  task,
  onClose,
  onUpdated,
}: TaskDetailModalProps) {
  const { user } = useAuth();
  const { notifyDataChanged } = useWorkspace();
  const { showToast } = useToast();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [assignedTo, setAssignedTo] = useState('');
  const [dueDate, setDueDate] = useState('');

  const [members, setMembers] = useState<TeamMemberResponse[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canModify = Boolean(
    task &&
      (task.caller_team_role === 'owner' ||
        (user !== null && task.created_by === user.id)),
  );

  useEffect(() => {
    if (!open || !task) return;
    setTitle(task.title);
    setDescription(task.description ?? '');
    setStatus(task.status);
    setPriority(task.priority);
    setAssignedTo(task.assigned_to ? String(task.assigned_to) : '');
    setDueDate(toLocalInputValue(task.due_date));
    setFieldErrors({});
    setFormError(null);

    if (!canModify) {
      setMembers([]);
      return;
    }

    let cancelled = false;
    setMembersLoading(true);
    teamService
      .getTeamDetail(task.team_id)
      .then((detail) => {
        if (!cancelled) setMembers(detail.members);
      })
      .catch(() => {
        if (!cancelled) setMembers([]);
      })
      .finally(() => {
        if (!cancelled) setMembersLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, task, canModify]);

  if (!task) {
    return null;
  }

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canModify) return;
    setFormError(null);

    const nextErrors: Record<string, string> = {};
    const titleErr = validateTaskTitle(title);
    if (titleErr) nextErrors.title = titleErr;
    if (description.trim().length > 5000) {
      nextErrors.description = 'Description must be at most 5000 characters.';
    }

    let isoDueDate: string | null = null;
    if (dueDate.trim()) {
      const parsed = new Date(dueDate);
      if (Number.isNaN(parsed.getTime())) {
        nextErrors.due_date = 'Enter a valid date and time.';
      } else {
        isoDueDate = parsed.toISOString();
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSaving(true);

    try {
      await taskService.updateTask(task.project_id, task.id, {
        title: title.trim(),
        description: description.trim() ? description.trim() : null,
        status,
        priority,
        assigned_to: assignedTo ? Number(assignedTo) : null,
        due_date: isoDueDate,
      });
      notifyDataChanged();
      showToast({
        variant: 'success',
        title: 'Task updated',
        message: `Saved "${title.trim()}".`,
      });
      onUpdated?.();
      onClose();
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
        setFieldErrors(error.fieldErrors);
      }
      const msg = getErrorMessage(error);
      setFormError(msg);
      showToast({
        variant: 'error',
        title: 'Unable to update task',
        message: msg,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!canModify) return;
    setFormError(null);
    setDeleting(true);
    try {
      await taskService.deleteTask(task.project_id, task.id);
      notifyDataChanged();
      showToast({
        variant: 'success',
        title: 'Task deleted',
        message: `Removed "${task.title}".`,
      });
      onUpdated?.();
      onClose();
    } catch (error) {
      const msg = getErrorMessage(error);
      setFormError(msg);
      showToast({
        variant: 'error',
        title: 'Unable to delete task',
        message: msg,
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Task #${task.id}`}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          <Badge variant="neutral">{task.project_name}</Badge>
          <Badge variant="neutral">{task.team_name}</Badge>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
            Created {formatUtcDateTime(task.created_at)}
          </span>
        </div>

        {formError && <Alert variant="danger">{formError}</Alert>}

        {!canModify ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            <Alert variant="info">
              Read-only view: the backend allows only the task creator or team owner to modify
              or delete this task.
            </Alert>
            <div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Title</div>
              <div style={{ fontSize: 'var(--text-md)', fontWeight: 600, marginTop: '2px' }}>
                {task.title}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                Description
              </div>
              <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', marginTop: '2px' }}>
                {task.description || 'No description provided.'}
              </div>
            </div>
            <div className={fieldStyles.twoColGrid}>
              <div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Status</div>
                <div style={{ marginTop: '4px' }}>
                  <Badge variant="neutral">{task.status}</Badge>
                </div>
              </div>
              <div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                  Priority
                </div>
                <div style={{ marginTop: '4px' }}>
                  <Badge variant="neutral">{task.priority}</Badge>
                </div>
              </div>
              <div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                  Assignee
                </div>
                <div style={{ fontSize: 'var(--text-sm)', marginTop: '2px' }}>
                  {task.assignee ? task.assignee.username : 'Unassigned'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                  Due Date
                </div>
                <div style={{ fontSize: 'var(--text-sm)', marginTop: '2px' }}>
                  {task.due_date ? formatUtcDateTime(task.due_date) : '—'}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSave}
            noValidate
            style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}
          >
            <Input
              label="Title"
              name="title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              error={fieldErrors.title}
              disabled={saving || deleting}
              required
            />

            <Textarea
              label="Description"
              name="description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              error={fieldErrors.description}
              disabled={saving || deleting}
              rows={3}
            />

            <div className={fieldStyles.twoColGrid}>
              <Select
                label="Status"
                name="status"
                value={status}
                onChange={(event) => setStatus(event.target.value as TaskStatus)}
                disabled={saving || deleting}
              >
                <option value="todo">todo</option>
                <option value="in_progress">in_progress</option>
                <option value="done">done</option>
              </Select>

              <Select
                label="Priority"
                name="priority"
                value={priority}
                onChange={(event) => setPriority(event.target.value as TaskPriority)}
                disabled={saving || deleting}
              >
                <option value="low">low</option>
                <option value="medium">medium</option>
                <option value="high">high</option>
              </Select>
            </div>

            <div className={fieldStyles.twoColGrid}>
              <Select
                label="Assignee"
                name="assigned_to"
                value={assignedTo}
                onChange={(event) => setAssignedTo(event.target.value)}
                disabled={saving || deleting || membersLoading}
              >
                <option value="">Unassigned</option>
                {members.map((member) => (
                  <option key={member.user_id} value={member.user_id}>
                    {member.username} ({member.role})
                  </option>
                ))}
              </Select>

              <Input
                label="Due date"
                type="datetime-local"
                name="due_date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
                error={fieldErrors.due_date}
                disabled={saving || deleting}
              />
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 'var(--space-3)',
                flexWrap: 'wrap',
              }}
            >
              <Button
                variant="danger"
                size="sm"
                loading={deleting}
                disabled={saving}
                onClick={() => void handleDelete()}
              >
                <Trash2 size={13} aria-hidden="true" />
                <span>{deleting ? 'Deleting...' : 'Delete task'}</span>
              </Button>

              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                <Button variant="secondary" onClick={onClose} disabled={saving || deleting}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" loading={saving} disabled={deleting}>
                  {saving ? 'Saving...' : 'Save changes'}
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
