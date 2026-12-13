import { useState } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import { useToast } from '../../../hooks/useToast';
import { useWorkspace } from '../../../hooks/useWorkspace';
import type { ProjectResponse } from '../../../types/api';
import { getErrorMessage } from '../../../utils/errorParser';
import { projectService } from '../services/projectService';

export interface DeleteProjectModalProps {
  open: boolean;
  project: ProjectResponse | null;
  onClose: () => void;
  onDeleted?: (projectId: number) => void;
}

export function DeleteProjectModal({
  open,
  project,
  onClose,
  onDeleted,
}: DeleteProjectModalProps) {
  const { handleProjectDeleted } = useWorkspace();
  const { showToast } = useToast();
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirm = async () => {
    if (!project) return;
    setError(null);
    setDeleting(true);

    try {
      await projectService.deleteProject(project.id);
      handleProjectDeleted(project.id);
      showToast({
        variant: 'success',
        title: 'Project deleted',
        message: `"${project.name}" was deleted.`,
      });
      onDeleted?.(project.id);
      onClose();
    } catch (err) {
      const msg = getErrorMessage(err);
      setError(msg);
      showToast({
        variant: 'error',
        title: 'Unable to delete project',
        message: msg,
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Delete Project">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        {error && <Alert variant="danger">{error}</Alert>}

        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
          Are you sure you want to permanently delete{' '}
          <strong style={{ color: 'var(--text-primary)' }}>{project?.name}</strong>? This
          action removes the project and its associated records on the server.
        </p>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
          <Button variant="secondary" onClick={onClose} disabled={deleting}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void handleConfirm()} loading={deleting}>
            {deleting ? 'Deleting...' : 'Delete project'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
