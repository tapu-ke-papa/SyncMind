import { Trash2 } from 'lucide-react';
import { Avatar } from '../../../components/ui/Avatar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import type { TeamMemberResponse } from '../../../types/api';
import { formatUtcDate } from '../../../utils/date';
import styles from './MemberRoster.module.css';

export interface MemberRosterProps {
  members: TeamMemberResponse[];
  currentUserId: number;
  isOwner: boolean;
  removingUserId: number | null;
  onRemoveMember: (member: TeamMemberResponse) => void;
}

export function MemberRoster({
  members,
  currentUserId,
  isOwner,
  removingUserId,
  onRemoveMember,
}: MemberRosterProps) {
  const ownerCount = members.filter((m) => m.role === 'owner').length;

  return (
    <div className={styles.list}>
      {members.map((member) => {
        const isSelf = member.user_id === currentUserId;
        const isSoleOwner = isSelf && member.role === 'owner' && ownerCount <= 1;

        return (
          <div key={member.user_id} className={styles.row}>
            <div className={styles.identity}>
              <Avatar name={member.username} accent={member.role === 'owner'} />
              <div className={styles.text}>
                <div className={styles.nameRow}>
                  <span className={styles.username}>{member.username}</span>
                  <Badge variant={member.role === 'owner' ? 'accent' : 'neutral'}>
                    {member.role}
                  </Badge>
                  {isSelf && <Badge variant="neutral">you</Badge>}
                </div>
                <span className={styles.email}>{member.email}</span>
              </div>
            </div>

            <div className={styles.meta}>
              <span className={styles.joined}>Joined {formatUtcDate(member.joined_at)}</span>
              {isOwner && !isSoleOwner && (
                <Button
                  variant="danger"
                  size="sm"
                  loading={removingUserId === member.user_id}
                  onClick={() => onRemoveMember(member)}
                  aria-label={`Remove ${member.username} from team`}
                >
                  <Trash2 size={13} aria-hidden="true" />
                  <span>Remove</span>
                </Button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
