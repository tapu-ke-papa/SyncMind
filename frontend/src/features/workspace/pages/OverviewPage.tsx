import {
  ArrowRight,
  CheckSquare,
  FolderKanban,
  Plus,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SkeletonList } from '../../../components/ui/Skeleton';
import { ROUTES } from '../../../constants/routes';
import { useAuth } from '../../../hooks/useAuth';
import { useWorkspace } from '../../../hooks/useWorkspace';
import { ProjectFormModal } from '../../projects/components/ProjectFormModal';
import { CreateTaskModal } from '../../tasks/components/CreateTaskModal';
import { MyTasksSection } from '../../tasks/components/MyTasksSection';
import { ActiveProjectsGrid } from '../components/ActiveProjectsGrid';
import { AiInsightsPanel } from '../components/AiInsightsPanel';
import { CreateTeamModal } from '../components/CreateTeamModal';
import { GitHubSummaryPanel } from '../components/GitHubSummaryPanel';
import { MetricsBar } from '../components/MetricsBar';
import { RecentActivityFeed } from '../components/RecentActivityFeed';
import { useDashboardData } from '../hooks/useDashboardData';
import styles from './OverviewPage.module.css';

export function OverviewPage() {
  const { user } = useAuth();
  const {
    teams,
    teamsLoading,
    teamsError,
    activeTeam,
    refreshTeams,
  } = useWorkspace();

  const {
    projects,
    teamById,
    myTasks,
    projectStats,
    metrics,
    activities,
    githubSummaries,
    loading,
    projectsError,
    partialErrors,
    refresh,
  } = useDashboardData();

  const [createTeamOpen, setCreateTeamOpen] = useState(false);
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);

  if (teamsLoading && teams.length === 0) {
    return <SkeletonList rows={4} label="Loading workspaces..." />;
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <h1 className={styles.title}>
            Welcome back, {user?.username ?? 'Developer'}
          </h1>
          <p className={styles.subtitle}>
            {activeTeam
              ? `Active workspace: ${activeTeam.name} (${activeTeam.role}) · ${teams.length} team${teams.length === 1 ? '' : 's'} total.`
              : 'Select or create a workspace team to organize projects and engineering tasks.'}
          </p>
        </div>

        <div className={styles.actions}>
          <Button variant="secondary" onClick={refresh} disabled={loading}>
            <RefreshCw size={14} aria-hidden="true" />
            <span>Refresh</span>
          </Button>
          <Button variant="secondary" onClick={() => setCreateTeamOpen(true)}>
            <Plus size={14} aria-hidden="true" />
            <span>Create Team</span>
          </Button>
          {activeTeam && (
            <Button variant="primary" onClick={() => setCreateProjectOpen(true)}>
              <Plus size={14} aria-hidden="true" />
              <span>Create Project</span>
            </Button>
          )}
        </div>
      </header>

      {teamsError && (
        <Alert variant="danger" title="Unable to connect to SyncMind. Please try again.">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <span>{teamsError}</span>
            <Button size="sm" variant="secondary" onClick={() => void refreshTeams()}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {!teamsLoading && !teamsError && teams.length === 0 ? (
        <EmptyState
          icon={<Users size={20} />}
          title="Create your first team to start collaborating."
          description="SyncMind organizes projects, engineering tasks, and AI workflows inside team workspaces."
          action={
            <Button variant="primary" onClick={() => setCreateTeamOpen(true)}>
              <Plus size={14} aria-hidden="true" />
              <span>Create Team</span>
            </Button>
          }
        />
      ) : (
        <>
          <div className={styles.quickActions} role="region" aria-label="Quick actions">
            <span className={styles.quickLabel}>Quick actions</span>
            <Button size="sm" variant="secondary" onClick={() => setCreateTeamOpen(true)}>
              <Plus size={13} aria-hidden="true" />
              <span>Create Team</span>
            </Button>
            {activeTeam && (
              <Button size="sm" variant="secondary" onClick={() => setCreateProjectOpen(true)}>
                <FolderKanban size={13} aria-hidden="true" />
                <span>Create Project</span>
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setCreateTaskOpen(true)}
              disabled={projects.length === 0}
            >
              <CheckSquare size={13} aria-hidden="true" />
              <span>Create Task</span>
            </Button>
            <Link to={ROUTES.projects}>
              <Button size="sm" variant="ghost">
                <span>View Projects</span>
                <ArrowRight size={13} aria-hidden="true" />
              </Button>
            </Link>
          </div>

          <MetricsBar metrics={metrics} loading={loading && projects.length === 0} />

          {projectsError && (
            <Alert variant="danger" title="Unable to connect to SyncMind. Please try again.">
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                <span>{projectsError}</span>
                <Button size="sm" variant="secondary" onClick={refresh}>
                  Retry
                </Button>
              </div>
            </Alert>
          )}

          {partialErrors.length > 0 && (
            <Alert variant="warning" title="Some workspace feeds had partial errors">
              {partialErrors.join(' • ')}
            </Alert>
          )}

          <section className={styles.section} aria-labelledby="dashboard-my-tasks-heading">
            <div className={styles.sectionHeader}>
              <h2 id="dashboard-my-tasks-heading" className={styles.sectionTitle}>
                My Tasks ({myTasks.length})
              </h2>
              <Link to={ROUTES.tasks}>
                <Button variant="ghost" size="sm">
                  <span>All My Tasks</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Button>
              </Link>
            </div>
            <MyTasksSection tasks={myTasks} loading={loading} limit={8} />
          </section>

          <section className={styles.section} aria-labelledby="dashboard-projects-heading">
            <div className={styles.sectionHeader}>
              <h2 id="dashboard-projects-heading" className={styles.sectionTitle}>
                Active Projects ({projects.length})
              </h2>
              <Link to={ROUTES.projects}>
                <Button variant="ghost" size="sm">
                  <span>Manage projects</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Button>
              </Link>
            </div>
            <ActiveProjectsGrid
              projects={projects}
              teamById={teamById}
              projectStats={projectStats}
              loading={loading}
              onCreateProject={activeTeam ? () => setCreateProjectOpen(true) : undefined}
            />
          </section>

          <div className={styles.twoColumn}>
            <section className={styles.section} aria-labelledby="dashboard-activity-heading">
              <div className={styles.sectionHeader}>
                <h2 id="dashboard-activity-heading" className={styles.sectionTitle}>
                  Recent Team Activity
                </h2>
              </div>
              <RecentActivityFeed activities={activities} loading={loading} />
            </section>

            <section className={styles.section} aria-labelledby="dashboard-github-heading">
              <div className={styles.sectionHeader}>
                <h2 id="dashboard-github-heading" className={styles.sectionTitle}>
                  GitHub Summary
                </h2>
              </div>
              <GitHubSummaryPanel summaries={githubSummaries} loading={loading} />
            </section>
          </div>

          <section className={styles.section} aria-labelledby="dashboard-ai-heading">
            <div className={styles.sectionHeader}>
              <h2 id="dashboard-ai-heading" className={styles.sectionTitle}>
                AI Insights
              </h2>
            </div>
            <AiInsightsPanel projects={projects} />
          </section>
        </>
      )}

      <CreateTeamModal
        open={createTeamOpen}
        onClose={() => setCreateTeamOpen(false)}
      />

      {activeTeam && (
        <ProjectFormModal
          open={createProjectOpen}
          mode="create"
          teamId={activeTeam.id}
          onClose={() => setCreateProjectOpen(false)}
        />
      )}

      <CreateTaskModal
        open={createTaskOpen}
        projects={projects}
        onClose={() => setCreateTaskOpen(false)}
      />
    </div>
  );
}
