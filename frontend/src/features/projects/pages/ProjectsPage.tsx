import {
  ArrowRight,
  ExternalLink,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SkeletonList } from '../../../components/ui/Skeleton';
import { ROUTES } from '../../../constants/routes';
import { useWorkspace } from '../../../hooks/useWorkspace';
import type { ProjectResponse } from '../../../types/api';
import { formatUtcDate } from '../../../utils/date';
import { CreateTeamModal } from '../../workspace/components/CreateTeamModal';
import { useDashboardData } from '../../workspace/hooks/useDashboardData';
import { DeleteProjectModal } from '../components/DeleteProjectModal';
import { ProjectFormModal } from '../components/ProjectFormModal';
import styles from './ProjectsPage.module.css';

type CompletionFilter = 'all' | 'active' | 'completed';

export function ProjectsPage() {
  const { teams, teamsLoading, activeTeam } = useWorkspace();
  const {
    projects,
    teamById,
    projectStats,
    loading,
    projectsError,
    partialErrors,
    refresh,
  } = useDashboardData();

  const [searchQuery, setSearchQuery] = useState('');
  const [teamFilter, setTeamFilter] = useState<string>('all');
  const [completionFilter, setCompletionFilter] = useState<CompletionFilter>('all');

  const [createTeamOpen, setCreateTeamOpen] = useState(false);
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectResponse | null>(null);
  const [deletingProject, setDeletingProject] = useState<ProjectResponse | null>(null);

  const filteredProjects = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return projects.filter((project) => {
      if (teamFilter !== 'all' && project.team_id !== Number(teamFilter)) {
        return false;
      }

      if (
        normalizedQuery &&
        !project.name.toLowerCase().includes(normalizedQuery) &&
        !(project.description ?? '').toLowerCase().includes(normalizedQuery)
      ) {
        return false;
      }

      const stats = projectStats[project.id];
      const isCompleted = Boolean(stats && stats.total > 0 && stats.completed === stats.total);

      if (completionFilter === 'completed' && !isCompleted) {
        return false;
      }
      if (completionFilter === 'active' && isCompleted) {
        return false;
      }

      return true;
    });
  }, [projects, teamFilter, searchQuery, completionFilter, projectStats]);

  if (teamsLoading && teams.length === 0) {
    return <SkeletonList rows={4} label="Loading workspace..." />;
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <div className={styles.titleRow}>
            <h1 className={styles.title}>Projects</h1>
            <Badge variant="neutral">
              {filteredProjects.length}
              {filteredProjects.length !== projects.length ? ` of ${projects.length}` : ''}
            </Badge>
          </div>
          <p className={styles.subtitle}>
            Manage projects across your teams, track task completion, and inspect linked
            repositories.
          </p>
        </div>

        {teams.length > 0 && (
          <Button variant="primary" onClick={() => setCreateProjectOpen(true)}>
            <Plus size={14} aria-hidden="true" />
            <span>New project</span>
          </Button>
        )}
      </header>

      {teams.length === 0 ? (
        <EmptyState
          icon={<Users size={20} />}
          title="No workspace team available"
          description="Create a team workspace first, then create projects inside it."
          action={
            <Button variant="primary" onClick={() => setCreateTeamOpen(true)}>
              <Plus size={14} aria-hidden="true" />
              <span>Create team</span>
            </Button>
          }
        />
      ) : (
        <>
          <div className={styles.controlsBar}>
            <div className={styles.filtersLeft}>
              <div className={styles.searchWrap}>
                <Search size={14} className={styles.searchIcon} aria-hidden="true" />
                <input
                  type="search"
                  className={styles.searchInput}
                  placeholder="Search projects..."
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  aria-label="Search projects"
                />
              </div>

              <label>
                <span className="sr-only">Filter projects by team</span>
                <select
                  className={styles.teamSelect}
                  value={teamFilter}
                  onChange={(event) => setTeamFilter(event.target.value)}
                >
                  <option value="all">All teams ({teams.length})</option>
                  {teams.map((team) => (
                    <option key={team.id} value={String(team.id)}>
                      {team.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className={styles.tabGroup} role="tablist" aria-label="Filter projects by completion">
              {(
                [
                  { key: 'all', label: 'All' },
                  { key: 'active', label: 'Active' },
                  { key: 'completed', label: 'Completed' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={completionFilter === tab.key}
                  className={`${styles.tabBtn} ${completionFilter === tab.key ? styles.tabBtnActive : ''}`}
                  onClick={() => setCompletionFilter(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {projectsError && (
            <Alert variant="danger" title="Failed to load projects">
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                <span>{projectsError}</span>
                <Button size="sm" variant="secondary" onClick={refresh}>
                  Retry
                </Button>
              </div>
            </Alert>
          )}

          {partialErrors.length > 0 && (
            <Alert variant="warning" title="Some task summaries could not be loaded">
              {partialErrors.join(' • ')}
            </Alert>
          )}

          {loading && projects.length === 0 ? (
            <SkeletonList rows={4} label="Loading projects..." />
          ) : !projectsError && projects.length === 0 ? (
            <EmptyState
              icon={<FolderKanban size={20} />}
              title="No projects yet"
              description="Create a project to organize team collaboration, tasks, and a GitHub repository."
              action={
                <Button variant="primary" onClick={() => setCreateProjectOpen(true)}>
                  <Plus size={14} aria-hidden="true" />
                  <span>Create first project</span>
                </Button>
              }
            />
          ) : filteredProjects.length === 0 ? (
            <EmptyState
              icon={<FolderKanban size={20} />}
              title="No matching projects"
              description="Try clearing your search query or adjusting the team and completion filters."
              action={
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearchQuery('');
                    setTeamFilter('all');
                    setCompletionFilter('all');
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          ) : (
            <div className={styles.grid}>
              {filteredProjects.map((project) => {
                const team = teamById.get(project.team_id);
                const isOwner = team?.role === 'owner';
                const stats = projectStats[project.id];
                const total = stats?.total ?? 0;
                const completed = stats?.completed ?? 0;
                const percent = stats?.progressPercent;

                return (
                  <article key={project.id} className={styles.card}>
                    <div className={styles.cardTop}>
                      <div className={styles.cardHeader}>
                        <Link
                          to={ROUTES.projectDetail(project.id)}
                          className={styles.projectLink}
                        >
                          {project.name}
                        </Link>
                        <Badge variant="neutral">{team?.name ?? `Team #${project.team_id}`}</Badge>
                      </div>

                      <p className={styles.description}>
                        {project.description || 'No description provided.'}
                      </p>

                      <div className={styles.meta}>
                        <span>Created {formatUtcDate(project.created_at)}</span>
                        {project.github_repo_url && (
                          <a
                            href={project.github_repo_url}
                            target="_blank"
                            rel="noreferrer"
                            className={styles.repoLink}
                          >
                            <span>GitHub repo</span>
                            <ExternalLink size={12} aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className={styles.progressBlock}>
                      {total > 0 && percent !== null ? (
                        <>
                          <div className={styles.progressRow}>
                            <span>
                              {completed}/{total} tasks completed
                            </span>
                            <span>{percent}%</span>
                          </div>
                          <div
                            className={styles.track}
                            role="progressbar"
                            aria-valuenow={percent}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`${project.name} completion`}
                          >
                            <div className={styles.fill} style={{ width: `${percent}%` }} />
                          </div>
                        </>
                      ) : (
                        <div className={styles.progressRow}>
                          <span>0 tasks</span>
                          <span>No tasks yet</span>
                        </div>
                      )}

                      <div className={styles.actions}>
                        {isOwner && (
                          <>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setEditingProject(project)}
                              aria-label={`Edit ${project.name}`}
                            >
                              <Pencil size={13} aria-hidden="true" />
                              <span>Edit</span>
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => setDeletingProject(project)}
                              aria-label={`Delete ${project.name}`}
                            >
                              <Trash2 size={13} aria-hidden="true" />
                              <span>Delete</span>
                            </Button>
                          </>
                        )}
                        <Link to={ROUTES.projectDetail(project.id)}>
                          <Button variant="ghost" size="sm">
                            <span>Open</span>
                            <ArrowRight size={13} aria-hidden="true" />
                          </Button>
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      <CreateTeamModal
        open={createTeamOpen}
        onClose={() => setCreateTeamOpen(false)}
      />

      <ProjectFormModal
        open={createProjectOpen}
        mode="create"
        teamId={
          teamFilter !== 'all'
            ? Number(teamFilter)
            : (activeTeam?.id ?? teams[0]?.id)
        }
        onClose={() => setCreateProjectOpen(false)}
      />

      <ProjectFormModal
        open={Boolean(editingProject)}
        mode="edit"
        project={editingProject}
        onClose={() => setEditingProject(null)}
      />

      <DeleteProjectModal
        open={Boolean(deletingProject)}
        project={deletingProject}
        onClose={() => setDeletingProject(null)}
      />
    </div>
  );
}
