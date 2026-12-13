import { LogOut, Plus, Users } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SkeletonList } from '../../../components/ui/Skeleton';
import { useAuth } from '../../../hooks/useAuth';
import { useToast } from '../../../hooks/useToast';
import { useWorkspace } from '../../../hooks/useWorkspace';
import type { TeamMemberResponse } from '../../../types/api';
import { formatUtcDate, formatUtcDateTime } from '../../../utils/date';
import { getErrorMessage } from '../../../utils/errorParser';
import { AddMemberForm } from '../components/AddMemberForm';
import { CreateTeamModal } from '../components/CreateTeamModal';
import { MemberRoster } from '../components/MemberRoster';
import { teamService } from '../services/teamService';
import styles from './TeamSettingsPage.module.css';

export function TeamSettingsPage() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const {
    teams,
    teamsLoading,
    teamsError,
    activeTeam,
    activeTeamDetail,
    teamDetailLoading,
    teamDetailError,
    selectTeam,
    refreshTeams,
    refreshActiveTeamDetail,
  } = useWorkspace();

  const [createTeamOpen, setCreateTeamOpen] = useState(false);
  const [removingUserId, setRemovingUserId] = useState<number | null>(null);
  const [memberActionError, setMemberActionError] = useState<string | null>(null);

  const isOwner = activeTeamDetail?.role === 'owner';

  const handleRemoveMember = async (member: TeamMemberResponse) => {
    if (!activeTeamDetail) return;
    setMemberActionError(null);
    setRemovingUserId(member.user_id);

    try {
      await teamService.removeTeamMember(activeTeamDetail.id, member.user_id);
      showToast({
        variant: 'success',
        title: 'Member removed',
        message: `Removed ${member.username} from ${activeTeamDetail.name}.`,
      });
      await refreshActiveTeamDetail();
    } catch (error) {
      const msg = getErrorMessage(error);
      setMemberActionError(msg);
      showToast({ variant: 'error', title: 'Could not remove member', message: msg });
    } finally {
      setRemovingUserId(null);
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Account &amp; Workspace Settings</h1>
          <p className={styles.subtitle}>
            Inspect your authenticated account, team memberships, and active workspace roster.
          </p>
        </div>
        <Button variant="secondary" onClick={() => setCreateTeamOpen(true)}>
          <Plus size={14} aria-hidden="true" />
          <span>New team</span>
        </Button>
      </header>

      <section aria-labelledby="profile-heading">
        <h2 id="profile-heading" className={styles.sectionTitle}>
          Account Profile
        </h2>
        <Card>
          <div className={styles.profileGrid}>
            <div>
              <div className={styles.metaLabel}>Username</div>
              <div className={styles.metaValue}>{user?.username ?? '—'}</div>
            </div>
            <div>
              <div className={styles.metaLabel}>Email</div>
              <div className={styles.metaValue}>{user?.email ?? '—'}</div>
            </div>
            <div>
              <div className={styles.metaLabel}>User ID</div>
              <div className={styles.metaValue}>{user ? `#${user.id}` : '—'}</div>
            </div>
            <div>
              <div className={styles.metaLabel}>Account Created</div>
              <div className={styles.metaValue}>
                {user ? formatUtcDateTime(user.created_at) : '—'}
              </div>
            </div>
          </div>

          <div className={styles.accountNote}>
            <span>
              Profile editing is read-only because the backend currently exposes{' '}
              <code>GET /auth/me</code> without a profile update endpoint.
            </span>
            <Button variant="secondary" size="sm" onClick={logout}>
              <LogOut size={13} aria-hidden="true" />
              <span>Sign out (local session)</span>
            </Button>
          </div>
        </Card>
      </section>

      <section aria-labelledby="memberships-heading">
        <h2 id="memberships-heading" className={styles.sectionTitle}>
          Your Team Memberships ({teams.length})
        </h2>

        {teamsError && (
          <Alert variant="danger" title="Unable to load team memberships">
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
              <span>{teamsError}</span>
              <Button size="sm" variant="secondary" onClick={() => void refreshTeams()}>
                Retry
              </Button>
            </div>
          </Alert>
        )}

        {teamsLoading && teams.length === 0 ? (
          <SkeletonList rows={2} />
        ) : teams.length === 0 ? (
          <EmptyState
            icon={<Users size={20} />}
            title="No team memberships yet"
            description="Create a team workspace to collaborate and manage team members."
            action={
              <Button variant="primary" onClick={() => setCreateTeamOpen(true)}>
                <Plus size={14} aria-hidden="true" />
                <span>Create team</span>
              </Button>
            }
          />
        ) : (
          <div className={styles.membershipList}>
            {teams.map((team) => (
              <div key={team.id} className={styles.membershipRow}>
                <div className={styles.membershipInfo}>
                  <div className={styles.membershipTitleRow}>
                    <span style={{ fontWeight: 500, fontSize: 'var(--text-sm)' }}>
                      {team.name}
                    </span>
                    <Badge variant={team.role === 'owner' ? 'accent' : 'neutral'}>
                      {team.role}
                    </Badge>
                    {team.id === activeTeam?.id && <Badge variant="neutral">active</Badge>}
                  </div>
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    {team.description ? `${team.description} · ` : ''}
                    Created {formatUtcDate(team.created_at)}
                  </span>
                </div>

                {team.id !== activeTeam?.id && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => selectTeam(team.id)}
                  >
                    Manage team
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {teams.length > 0 && (
        <section aria-labelledby="team-details-heading">
          <h2 id="team-details-heading" className={styles.sectionTitle}>
            Active Team Details
          </h2>

          {teamDetailLoading && !activeTeamDetail ? (
            <SkeletonList rows={3} />
          ) : teamDetailError ? (
            <Alert variant="danger" title="Unable to load team details">
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                <span>{teamDetailError}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void refreshActiveTeamDetail()}
                >
                  Retry
                </Button>
              </div>
            </Alert>
          ) : activeTeamDetail ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <Card>
                <div className={styles.profileGrid}>
                  <div>
                    <div className={styles.metaLabel}>Team Name</div>
                    <div className={styles.metaValue}>{activeTeamDetail.name}</div>
                  </div>
                  <div>
                    <div className={styles.metaLabel}>Your Role</div>
                    <div style={{ marginTop: '4px' }}>
                      <Badge variant={isOwner ? 'accent' : 'neutral'}>
                        {activeTeamDetail.role}
                      </Badge>
                    </div>
                  </div>
                  <div>
                    <div className={styles.metaLabel}>Created</div>
                    <div className={styles.metaValue}>
                      {formatUtcDateTime(activeTeamDetail.created_at)}
                    </div>
                  </div>
                  <div>
                    <div className={styles.metaLabel}>Description</div>
                    <div className={styles.metaValue}>
                      {activeTeamDetail.description || 'No description provided.'}
                    </div>
                  </div>
                </div>
              </Card>

              {isOwner && (
                <Card>
                  <h3 className={styles.sectionTitle}>Invite Teammate</h3>
                  <AddMemberForm
                    teamId={activeTeamDetail.id}
                    onMemberAdded={() => {
                      void refreshActiveTeamDetail();
                    }}
                  />
                </Card>
              )}

              {memberActionError && <Alert variant="danger">{memberActionError}</Alert>}

              <div>
                <h3 className={styles.sectionTitle}>
                  Members ({activeTeamDetail.members.length})
                </h3>
                {user && (
                  <MemberRoster
                    members={activeTeamDetail.members}
                    currentUserId={user.id}
                    isOwner={isOwner}
                    removingUserId={removingUserId}
                    onRemoveMember={handleRemoveMember}
                  />
                )}
              </div>
            </div>
          ) : activeTeam ? (
            <SkeletonList rows={3} />
          ) : null}
        </section>
      )}

      <CreateTeamModal
        open={createTeamOpen}
        onClose={() => setCreateTeamOpen(false)}
      />
    </div>
  );
}
