import type { DashboardMetrics } from '../hooks/useDashboardData';
import styles from './MetricsBar.module.css';

export interface MetricsBarProps {
  metrics: DashboardMetrics;
  loading: boolean;
}

export function MetricsBar({ metrics, loading }: MetricsBarProps) {
  const display = (value: number) => (loading ? '—' : String(value));

  return (
    <div className={styles.grid} aria-label="Workspace metrics">
      <div className={styles.metricCard}>
        <span className={styles.label}>Total Teams</span>
        <span className={styles.value}>{metrics.totalTeams}</span>
      </div>
      <div className={styles.metricCard}>
        <span className={styles.label}>Total Projects</span>
        <span className={styles.value}>{display(metrics.totalProjects)}</span>
      </div>
      <div className={styles.metricCard}>
        <span className={styles.label}>Total Tasks</span>
        <span className={styles.value}>{display(metrics.totalTasks)}</span>
      </div>
      <div className={styles.metricCard}>
        <span className={styles.label}>Completed Tasks</span>
        <span className={`${styles.value} ${styles.accentValue}`}>
          {display(metrics.completedTasks)}
        </span>
      </div>
      <div className={styles.metricCard}>
        <span className={styles.label}>In Progress</span>
        <span className={styles.value}>{display(metrics.inProgressTasks)}</span>
      </div>
    </div>
  );
}
