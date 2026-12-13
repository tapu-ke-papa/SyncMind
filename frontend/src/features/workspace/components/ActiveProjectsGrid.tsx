import { ExternalLink, FolderKanban, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Spinner } from '../../../components/ui/Spinner';
import { ROUTES } from '../../../constants/routes';
import type { ProjectResponse, TeamSummaryResponse } from '../../../types/api';
import { formatUtcDate } from '../../../utils/date';
import type { ProjectTaskStats } from '../hooks/useDashboardData';
import styles from './ActiveProjectsGrid.module.css';

export interface ActiveProjectsGridProps {
  projects: ProjectResponse[];
  teamById: Map<number, TeamSummaryResponse>;
  projectStats: Record<number, ProjectTaskStats>;
  loading: boolean;
  onCreateProject?: () => void;
}

export function ActiveProjectsGrid({
  projects,
  teamById,
  projectStats,
  loading,
  onCreateProject,
}: ActiveProjectsGridProps) {
  if (loading && projects.length === 0) {
    return <Spinner label="Loading workspace projects..." />;
  }

  if (projects.length === 0) {
    return (
      <EmptyState
        icon={<FolderKanban size={20} />}
        title="Your workspace has no projects yet."
        description="Create a project to organize tasks, team messages, and GitHub repository tracking."
        action={
          onCreateProject ? (
            <Button variant="primary" onClick={onCreateProject}>
              <Plus size={14} aria-hidden="true" />
              <span>Create project</span>
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className={styles.grid}>
      {projects.map((project) => {
        const team = teamById.get(project.team_id);
        const stats = projectStats[project.id];

        return (
          <article key={project.id} className={styles.card}>
            <div className={styles.top}>
              <div className={styles.headerRow}>
                <Link to={ROUTES.projectDetail(project.id)} className={styles.title}>
                  {project.name}
                </Link>
                {team && <Badge variant="neutral">{team.name}</Badge>}
              </div>

              <p className={styles.description}>
                {project.description || 'No project description provided.'}
              </p>

              <div className={styles.metaRow}>
                <span>Created {formatUtcDate(project.created_at)}</span>
                {project.github_repo_url && (
                  <a
                    href={project.github_repo_url}
                    target="_blank"
                    rel="noreferrer"
                    className={styles.repoLink}
                  >
                    <span>GitHub</span>
                    <ExternalLink size={12} aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>

            <div className={styles.progressBlock}>
              {stats && stats.total > 0 && stats.progressPercent !== null ? (
                <>
                  <div className={styles.progressHeader}>
                    <span>
                      Task progress ({stats.completed}/{stats.total} completed)
                    </span>
                    <span>{stats.progressPercent}%</span>
                  </div>
                  <div
                    className={styles.track}
                    role="progressbar"
                    aria-valuenow={stats.progressPercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${project.name} task completion`}
                  >
                    <div
                      className={styles.fill}
                      style={{ width: `${stats.progressPercent}%` }}
                    />
                  </div>
                </>
              ) : (
                <span className={styles.noTasks}>
                  No tasks yet — add tasks to track completion progress.
                </span>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
