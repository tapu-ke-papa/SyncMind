import { UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { useToast } from '../../../hooks/useToast';
import type { TeamMemberResponse } from '../../../types/api';
import { ApiError, getErrorMessage } from '../../../utils/errorParser';
import { validateEmail } from '../../../utils/validators';
import { teamService } from '../services/teamService';

export interface AddMemberFormProps {
  teamId: number;
  onMemberAdded: (member: TeamMemberResponse) => void;
}

export function AddMemberForm({ teamId, onMemberAdded }: AddMemberFormProps) {
  const { showToast } = useToast();
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    setSuccessNotice(null);

    const emailErr = validateEmail(email);
    if (emailErr) {
      setFieldError(emailErr);
      return;
    }

    setFieldError(null);
    setSubmitting(true);

    try {
      const added = await teamService.addTeamMember(teamId, {
        email: email.trim().toLowerCase(),
      });
      setEmail('');
      const notice = `Added ${added.username} (${added.email}) as ${added.role}.`;
      setSuccessNotice(notice);
      showToast({
        variant: 'success',
        title: 'Member added',
        message: notice,
      });
      onMemberAdded(added);
    } catch (error) {
      if (error instanceof ApiError && error.fieldErrors.email) {
        setFieldError(error.fieldErrors.email);
      }
      const msg = getErrorMessage(error);
      setSubmitError(msg);
      showToast({
        variant: 'error',
        title: 'Unable to add member',
        message: msg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
    >
      {submitError && <Alert variant="danger">{submitError}</Alert>}
      {successNotice && <Alert variant="success">{successNotice}</Alert>}

      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 'var(--space-3)',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ flex: '1 1 260px' }}>
          <Input
            label="Add existing user by email"
            type="email"
            name="member_email"
            placeholder="member@example.com"
            hint="The user must already have a registered SyncMind account."
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={fieldError}
            disabled={submitting}
            required
          />
        </div>
        <div style={{ paddingTop: '22px' }}>
          <Button type="submit" variant="primary" loading={submitting}>
            <UserPlus size={14} aria-hidden="true" />
            <span>{submitting ? 'Adding...' : 'Add member'}</span>
          </Button>
        </div>
      </div>
    </form>
  );
}
