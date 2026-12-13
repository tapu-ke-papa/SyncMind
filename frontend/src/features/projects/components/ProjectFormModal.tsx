import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { Select } from '../../../components/ui/Select';
import { Textarea } from '../../../components/ui/Textarea';
import { useToast } from '../../../hooks/useToast';
import { useWorkspace } from '../../../hooks/useWorkspace';
import type { ProjectResponse } from '../../../types/api';
import { ApiError, getErrorMessage } from '../../../utils/errorParser';
import { validateGitHubRepoUrl, validateProjectName } from '../../../utils/validators';
import { projectService } from '../services/projectService';

export interface ProjectFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  teamId?: number;
  project?: ProjectResponse | null;
  onClose: () => void;
  onSuccess?: (project: ProjectResponse) => void;
}

export function ProjectFormModal({
  open,
  mode,
  teamId,
  project,
  onClose,
  onSuccess,
}: ProjectFormModalProps) {
  const { teams, activeTeamId, handleProjectCreated, handleProjectUpdated } = useWorkspace();
  const { showToast } = useToast();

  const [selectedTeamId, setSelectedTeamId] = useState<number>(
    teamId ?? activeTeamId ?? teams[0]?.id ?? 0,
  );
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [githubRepoUrl, setGithubRepoUrl] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && project) {
      setSelectedTeamId(project.team_id);
      setName(project.name);
      setDescription(project.description ?? '');
      setGithubRepoUrl(project.github_repo_url ?? '');
    } else {
      const initialTeamId =
        teamId ?? activeTeamId ?? teams[0]?.id ?? 0;
      setSelectedTeamId(initialTeamId);
      setName('');
      setDescription('');
      setGithubRepoUrl('');
    }
    setFieldErrors({});
    setFormError(null);
  }, [open, mode, project, teamId, activeTeamId, teams]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const nextErrors: Record<string, string> = {};
    if (mode === 'create' && (!selectedTeamId || selectedTeamId <= 0)) {
      nextErrors.team_id = 'Select a team workspace.';
    }
    const nameErr = validateProjectName(name);
    const githubErr = validateGitHubRepoUrl(githubRepoUrl);

    if (nameErr) nextErrors.name = nameErr;
    if (description.trim().length > 5000) {
      nextErrors.description = 'Description must be at most 5000 characters.';
    }
    if (githubErr) nextErrors.github_repo_url = githubErr;

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    const cleanDescription = description.trim() ? description.trim() : null;
    const cleanGithubUrl = githubRepoUrl.trim() ? githubRepoUrl.trim() : null;

    try {
      let saved: ProjectResponse;
      if (mode === 'edit' && project) {
        saved = await projectService.updateProject(project.id, {
          name: name.trim(),
          description: cleanDescription,
          github_repo_url: cleanGithubUrl,
        });
        handleProjectUpdated(saved);
        showToast({
          variant: 'success',
          title: 'Project updated',
          message: `Saved changes to "${saved.name}".`,
        });
      } else {
        saved = await projectService.createProject({
          team_id: selectedTeamId,
          name: name.trim(),
          description: cleanDescription,
          github_repo_url: cleanGithubUrl,
        });
        handleProjectCreated(saved);
        showToast({
          variant: 'success',
          title: 'Project created',
          message: `"${saved.name}" was added to the workspace.`,
        });
      }

      onSuccess?.(saved);
      onClose();
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
        setFieldErrors(error.fieldErrors);
      }
      const msg = getErrorMessage(error);
      setFormError(msg);
      showToast({
        variant: 'error',
        title: mode === 'edit' ? 'Unable to update project' : 'Unable to create project',
        message: msg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'edit' ? 'Edit Project' : 'Create Project'}
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}
      >
        {formError && <Alert variant="danger">{formError}</Alert>}

        {mode === 'create' && (
          <Select
            label="Team workspace"
            name="team_id"
            value={selectedTeamId || ''}
            onChange={(event) => setSelectedTeamId(Number(event.target.value))}
            error={fieldErrors.team_id}
            disabled={submitting || teams.length === 0}
            required
          >
            {teams.length === 0 ? (
              <option value="">No teams available</option>
            ) : (
              teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.role})
                </option>
              ))
            )}
          </Select>
        )}

        <Input
          label="Project name"
          name="name"
          placeholder="SyncMind"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={fieldErrors.name}
          disabled={submitting}
          required
        />

        <Textarea
          label="Description (optional)"
          name="description"
          placeholder="AI-powered collaborative workspace"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          error={fieldErrors.description}
          disabled={submitting}
          rows={3}
        />

        <Input
          label="GitHub repository URL (optional)"
          type="url"
          name="github_repo_url"
          placeholder="https://github.com/owner/repo"
          hint="Must be a valid github.com repository URL without spaces."
          value={githubRepoUrl}
          onChange={(event) => setGithubRepoUrl(event.target.value)}
          error={fieldErrors.github_repo_url}
          disabled={submitting}
        />

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            disabled={mode === 'create' && teams.length === 0}
          >
            {submitting
              ? mode === 'edit'
                ? 'Saving...'
                : 'Creating...'
              : mode === 'edit'
                ? 'Save changes'
                : 'Create project'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
