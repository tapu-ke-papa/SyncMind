import { Activity } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Spinner } from '../../../components/ui/Spinner';
import { ROUTES } from '../../../constants/routes';
import { formatUtcDateTime } from '../../../utils/date';
import type { ActivityFeedItem } from '../hooks/useDashboardData';
import styles from './RecentActivityFeed.module.css';

export interface RecentActivityFeedProps {
  activities: ActivityFeedItem[];
  loading: boolean;
}

function getSourceLabel(source: ActivityFeedItem['source']): string {
  switch (source) {
    case 'message':
      return 'Message';
    case 'github_commit':
      return 'Commit';
    case 'github_pr':
      return 'Pull Request';
  }
}

export function RecentActivityFeed({ activities, loading }: RecentActivityFeedProps) {
  if (loading && activities.length === 0) {
    return <Spinner label="Loading recent activity..." />;
  }

  if (activities.length === 0) {
    return (
      <EmptyState
        icon={<Activity size={20} />}
        title="No recent activity yet"
        description="Project messages and GitHub repository activity will appear here once posted."
      />
    );
  }

  return (
    <div className={styles.list}>
      {activities.map((item) => (
        <div key={item.id} className={styles.item}>
          <div className={styles.topRow}>
            <div className={styles.metaLeft}>
              <Badge variant="neutral">{getSourceLabel(item.source)}</Badge>
              {item.actor && <span className={styles.actor}>{item.actor}</span>}
              <Link to={ROUTES.projectDetail(item.project_id)} className={styles.projectLink}>
                {item.project_name}
              </Link>
            </div>
            <span className={styles.time}>
              {item.timestamp ? formatUtcDateTime(item.timestamp) : 'Timestamp unavailable'}
            </span>
          </div>
          <p className={styles.description}>{item.description}</p>
        </div>
      ))}
    </div>
  );
}
