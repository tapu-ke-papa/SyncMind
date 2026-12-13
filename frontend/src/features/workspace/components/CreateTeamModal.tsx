import { useState, type FormEvent } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { Textarea } from '../../../components/ui/Textarea';
import { useToast } from '../../../hooks/useToast';
import { useWorkspace } from '../../../hooks/useWorkspace';
import { ApiError, getErrorMessage } from '../../../utils/errorParser';
import { validateTeamName } from '../../../utils/validators';
import { teamService } from '../services/teamService';

export interface CreateTeamModalProps {
  open: boolean;
  onClose: () => void;
}

export function CreateTeamModal({ open, onClose }: CreateTeamModalProps) {
  const { handleTeamCreated } = useWorkspace();
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const resetAndClose = () => {
    setName('');
    setDescription('');
    setFieldErrors({});
    setFormError(null);
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const nameErr = validateTeamName(name);
    if (nameErr) {
      setFieldErrors({ name: nameErr });
      return;
    }
    if (description.trim().length > 2000) {
      setFieldErrors({ description: 'Description must be at most 2000 characters.' });
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const created = await teamService.createTeam({
        name: name.trim(),
        description: description.trim() ? description.trim() : null,
      });
      handleTeamCreated(created);
      showToast({
        variant: 'success',
        title: 'Team created',
        message: `Workspace "${created.name}" is ready.`,
      });
      resetAndClose();
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
        setFieldErrors(error.fieldErrors);
      }
      const msg = getErrorMessage(error);
      setFormError(msg);
      showToast({
        variant: 'error',
        title: 'Unable to create team',
        message: msg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={resetAndClose} title="Create Workspace Team">
      <form
        onSubmit={handleSubmit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}
      >
        {formError && <Alert variant="danger">{formError}</Alert>}

        <Input
          label="Team name"
          name="name"
          placeholder="SyncMind Development"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={fieldErrors.name}
          disabled={submitting}
          required
        />

        <Textarea
          label="Description (optional)"
          name="description"
          placeholder="Collaborative AI workspace"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          error={fieldErrors.description}
          disabled={submitting}
          rows={3}
        />

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
          <Button variant="secondary" onClick={resetAndClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={submitting}>
            {submitting ? 'Creating...' : 'Create team'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
