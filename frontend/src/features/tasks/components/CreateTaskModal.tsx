import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { Select } from '../../../components/ui/Select';
import { Textarea } from '../../../components/ui/Textarea';
import fieldStyles from '../../../components/ui/FormField.module.css';
import { useToast } from '../../../hooks/useToast';
import { useWorkspace } from '../../../hooks/useWorkspace';
import type {
  ProjectResponse,
  TaskPriority,
  TaskResponse,
  TaskStatus,
  TeamMemberResponse,
} from '../../../types/api';
import { ApiError, getErrorMessage } from '../../../utils/errorParser';
import { validateTaskTitle } from '../../../utils/validators';
import { teamService } from '../../workspace/services/teamService';
import { taskService } from '../services/taskService';

export interface CreateTaskModalProps {
  open: boolean;
  projects: ProjectResponse[];
  defaultProjectId?: number | null;
  onClose: () => void;
  onCreated?: (task: TaskResponse) => void;
}

export function CreateTaskModal({
  open,
  projects,
  defaultProjectId,
  onClose,
  onCreated,
}: CreateTaskModalProps) {
  const { notifyDataChanged } = useWorkspace();
  const { showToast } = useToast();

  const [projectId, setProjectId] = useState<number>(defaultProjectId ?? projects[0]?.id ?? 0);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [assignedTo, setAssignedTo] = useState<string>('');
  const [dueDate, setDueDate] = useState('');

  const [members, setMembers] = useState<TeamMemberResponse[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === projectId) ?? null,
    [projects, projectId],
  );

  useEffect(() => {
    if (!open) return;
    const initialId =
      defaultProjectId && projects.some((p) => p.id === defaultProjectId)
        ? defaultProjectId
        : (projects[0]?.id ?? 0);
    setProjectId(initialId);
    setTitle('');
    setDescription('');
    setStatus('todo');
    setPriority('medium');
    setAssignedTo('');
    setDueDate('');
    setFieldErrors({});
    setFormError(null);
  }, [open, defaultProjectId, projects]);

  useEffect(() => {
    if (!open || !selectedProject) {
      setMembers([]);
      return;
    }

    let cancelled = false;
    setMembersLoading(true);

    teamService
      .getTeamDetail(selectedProject.team_id)
      .then((detail) => {
        if (!cancelled) {
          setMembers(detail.members);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMembers([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setMembersLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, selectedProject]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const nextErrors: Record<string, string> = {};
    if (!projectId) {
      nextErrors.project_id = 'Select a project.';
    }
    const titleErr = validateTaskTitle(title);
    if (titleErr) {
      nextErrors.title = titleErr;
    }
    if (description.trim().length > 5000) {
      nextErrors.description = 'Description must be at most 5000 characters.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    let isoDueDate: string | null = null;
    if (dueDate.trim()) {
      const parsed = new Date(dueDate);
      if (Number.isNaN(parsed.getTime())) {
        setFieldErrors({ due_date: 'Enter a valid date and time.' });
        return;
      }
      isoDueDate = parsed.toISOString();
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const created = await taskService.createTask(projectId, {
        title: title.trim(),
        description: description.trim() ? description.trim() : null,
        assigned_to: assignedTo ? Number(assignedTo) : null,
        status,
        priority,
        due_date: isoDueDate,
      });
      notifyDataChanged();
      showToast({
        variant: 'success',
        title: 'Task created',
        message: `Added "${created.title}".`,
      });
      onCreated?.(created);
      onClose();
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
        setFieldErrors(error.fieldErrors);
      }
      const msg = getErrorMessage(error);
      setFormError(msg);
      showToast({
        variant: 'error',
        title: 'Unable to create task',
        message: msg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Create Task">
      <form
        onSubmit={handleSubmit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}
      >
        {formError && <Alert variant="danger">{formError}</Alert>}

        <Select
          label="Project"
          name="project_id"
          value={projectId || ''}
          onChange={(event) => {
            setProjectId(Number(event.target.value));
            setAssignedTo('');
          }}
          error={fieldErrors.project_id}
          disabled={submitting || projects.length === 0}
          required
        >
          {projects.length === 0 ? (
            <option value="">No projects available</option>
          ) : (
            projects.map((proj) => (
              <option key={proj.id} value={proj.id}>
                {proj.name}
              </option>
            ))
          )}
        </Select>

        <Input
          label="Task title"
          name="title"
          placeholder="Implement workspace dashboard metrics"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          error={fieldErrors.title}
          disabled={submitting}
          required
        />

        <Textarea
          label="Description (optional)"
          name="description"
          placeholder="Technical acceptance criteria and context..."
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          error={fieldErrors.description}
          disabled={submitting}
          rows={3}
        />

        <div className={fieldStyles.twoColGrid}>
          <Select
            label="Status"
            name="status"
            value={status}
            onChange={(event) => setStatus(event.target.value as TaskStatus)}
            disabled={submitting}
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
            disabled={submitting}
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
            disabled={submitting || membersLoading}
            hint={membersLoading ? 'Loading team members...' : undefined}
          >
            <option value="">Unassigned</option>
            {members.map((member) => (
              <option key={member.user_id} value={member.user_id}>
                {member.username} ({member.role})
              </option>
            ))}
          </Select>

          <Input
            label="Due date (optional)"
            type="datetime-local"
            name="due_date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            error={fieldErrors.due_date}
            disabled={submitting}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={submitting} disabled={projects.length === 0}>
            {submitting ? 'Creating...' : 'Create task'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
