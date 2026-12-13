import {
  ArrowLeft,
  Columns3,
  ExternalLink,
  FolderX,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Spinner } from '../../../components/ui/Spinner';
import { ROUTES } from '../../../constants/routes';
import { useWorkspace } from '../../../hooks/useWorkspace';
import type { ProjectDetailResponse, TaskResponse, TaskStatus } from '../../../types/api';
import { formatUtcDateTime } from '../../../utils/date';
import { ApiError, getErrorMessage } from '../../../utils/errorParser';
import { CreateTaskModal } from '../../tasks/components/CreateTaskModal';
import { MyTasksSection } from '../../tasks/components/MyTasksSection';
import { TaskBoard } from '../../tasks/components/TaskBoard';
import { TaskDetailModal } from '../../tasks/components/TaskDetailModal';
import { taskService } from '../../tasks/services/taskService';
import type { TaskWithContext } from '../../workspace/hooks/useDashboardData';
import { teamService } from '../../workspace/services/teamService';
import { ProjectAiWorkbench } from '../../ai/components/ProjectAiWorkbench';
import { DeleteProjectModal } from '../components/DeleteProjectModal';
import { ProjectFormModal } from '../components/ProjectFormModal';
import { ProjectGitHubSection } from '../components/ProjectGitHubSection';
import { projectService } from '../services/projectService';
import styles from './ProjectDetailPage.module.css';

type StatusFilter = 'all' | TaskStatus;
type ViewMode = 'list' | 'board';

export function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { teams, dataVersion } = useWorkspace();

  const numericId = Number(projectId);
  const isValidId = Number.isInteger(numericId) && numericId > 0;

  const [project, setProject] = useState<ProjectDetailResponse | null>(null);
  const [callerRole, setCallerRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [rawTasks, setRawTasks] = useState<TaskResponse[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [tasksError, setTasksError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TaskWithContext | null>(null);

  const loadProjectAndTasks = useCallback(async () => {
    if (!isValidId) {
      setNotFound(true);
      setError('Invalid project ID.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setNotFound(false);

    try {
      const detail = await projectService.getProjectDetail(numericId);
      setProject(detail);

      const knownTeam = teams.find((t) => t.id === detail.team_id);
      if (knownTeam) {
        setCallerRole(knownTeam.role);
      } else {
        try {
          const teamDetail = await teamService.getTeamDetail(detail.team_id);
          setCallerRole(teamDetail.role);
        } catch {
          setCallerRole(null);
        }
      }

      setTasksLoading(true);
      setTasksError(null);
      try {
        const taskList = await taskService.listProjectTasks(numericId);
        setRawTasks(taskList);
      } catch (taskErr) {
        setRawTasks([]);
        setTasksError(getErrorMessage(taskErr));
      } finally {
        setTasksLoading(false);
      }
    } catch (err) {
      setProject(null);
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      }
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [isValidId, numericId, teams]);

  useEffect(() => {
    void loadProjectAndTasks();
  }, [loadProjectAndTasks, dataVersion]);

  const tasksWithContext = useMemo<TaskWithContext[]>(() => {
    if (!project) return [];
    return rawTasks.map((t) => ({
      ...t,
      project_name: project.name,
      team_id: project.team_id,
      team_name: project.team.name,
      caller_team_role: callerRole,
    }));
  }, [rawTasks, project, callerRole]);

  const summary = useMemo(() => {
    const total = rawTasks.length;
    const todo = rawTasks.filter((t) => t.status === 'todo').length;
    const inProgress = rawTasks.filter((t) => t.status === 'in_progress').length;
    const done = rawTasks.filter((t) => t.status === 'done').length;
    const percent = total > 0 ? Math.round((done / total) * 100) : null;
    return { total, todo, inProgress, done, percent };
  }, [rawTasks]);

  const filteredTasks = useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();
    return tasksWithContext.filter((task) => {
      if (statusFilter !== 'all' && task.status !== statusFilter) {
        return false;
      }
      if (
        normalized &&
        !task.title.toLowerCase().includes(normalized) &&
        !(task.description ?? '').toLowerCase().includes(normalized)
      ) {
        return false;
      }
      return true;
    });
  }, [tasksWithContext, statusFilter, searchQuery]);

  if (loading && !project) {
    return <Spinner size="lg" label="Loading project details..." />;
  }

  if (notFound) {
    return (
      <div className={styles.page}>
        <Link to={ROUTES.projects} className={styles.breadcrumb}>
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Back to Projects</span>
        </Link>
        <EmptyState
          icon={<FolderX size={20} />}
          title="Project not found"
          description={error || 'This project does not exist or you do not have access to it.'}
          action={
            <Link to={ROUTES.projects}>
              <Button variant="primary">Return to Projects</Button>
            </Link>
          }
        />
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className={styles.page}>
        <Link to={ROUTES.projects} className={styles.breadcrumb}>
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Back to Projects</span>
        </Link>
        <Alert variant="danger" title="Unable to load project">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <span>{error || 'Project could not be loaded.'}</span>
            {isValidId && (
              <Button size="sm" variant="secondary" onClick={() => void loadProjectAndTasks()}>
                Retry
              </Button>
            )}
          </div>
        </Alert>
      </div>
    );
  }

  const isOwner = callerRole === 'owner';

  return (
    <div className={styles.page}>
      <Link to={ROUTES.projects} className={styles.breadcrumb}>
        <ArrowLeft size={14} aria-hidden="true" />
        <span>Back to Projects</span>
      </Link>

      <header className={styles.header}>
        <div>
          <div className={styles.titleRow}>
            <h1 className={styles.title}>{project.name}</h1>
            <Badge variant="neutral">Project #{project.id}</Badge>
            {callerRole && (
              <Badge variant={isOwner ? 'accent' : 'neutral'}>{callerRole}</Badge>
            )}
          </div>
          <p className={styles.subtitle}>
            {project.description || 'No project description provided.'}
          </p>
        </div>

        <div className={styles.actions}>
          <Button variant="primary" onClick={() => setCreateTaskOpen(true)}>
            <Plus size={14} aria-hidden="true" />
            <span>Create task</span>
          </Button>
          {isOwner && (
            <>
              <Button variant="secondary" onClick={() => setEditOpen(true)}>
                <Pencil size={14} aria-hidden="true" />
                <span>Edit project</span>
              </Button>
              <Button variant="danger" onClick={() => setDeleteOpen(true)}>
                <Trash2 size={14} aria-hidden="true" />
                <span>Delete</span>
              </Button>
            </>
          )}
        </div>
      </header>

      <Card>
        <div className={styles.metaGrid}>
          <div>
            <div className={styles.metaLabel}>Team Workspace</div>
            <div className={styles.metaValue}>
              {project.team.name} (Team #{project.team_id})
            </div>
          </div>
          <div>
            <div className={styles.metaLabel}>Created At</div>
            <div className={styles.metaValue}>{formatUtcDateTime(project.created_at)}</div>
          </div>
          <div>
            <div className={styles.metaLabel}>Linked GitHub Repository</div>
            <div className={styles.metaValue}>
              {project.github_repo_url ? (
                <a
                  href={project.github_repo_url}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.repoLink}
                >
                  <span>{project.github_repo_url}</span>
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
              ) : (
                'Not linked'
              )}
            </div>
          </div>
        </div>
      </Card>

      <ProjectGitHubSection
        projectId={project.id}
        githubRepoUrl={project.github_repo_url}
        isOwner={isOwner}
        onEditRepository={() => setEditOpen(true)}
      />

      <Card>
        <div className={styles.summaryGrid}>
          <div className={styles.statBox}>
            <div className={styles.metaLabel}>Total Tasks</div>
            <div className={styles.statNum}>{summary.total}</div>
          </div>
          <div className={styles.statBox}>
            <div className={styles.metaLabel}>To Do</div>
            <div className={styles.statNum}>{summary.todo}</div>
          </div>
          <div className={styles.statBox}>
            <div className={styles.metaLabel}>In Progress</div>
            <div className={styles.statNum}>{summary.inProgress}</div>
          </div>
          <div className={styles.statBox}>
            <div className={styles.metaLabel}>Done</div>
            <div className={styles.statNum}>{summary.done}</div>
          </div>
        </div>

        {summary.total > 0 && summary.percent !== null ? (
          <div>
            <div className={styles.progressHeader}>
              <span>
                Task completion ({summary.done} of {summary.total} done)
              </span>
              <span>{summary.percent}%</span>
            </div>
            <div
              className={styles.track}
              role="progressbar"
              aria-valuenow={summary.percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Project task completion"
            >
              <div className={styles.fill} style={{ width: `${summary.percent}%` }} />
            </div>
          </div>
        ) : (
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
            No tasks created in this project yet.
          </p>
        )}
      </Card>

      <section className={styles.tasksSection} aria-labelledby="project-tasks-heading">
        <div className={styles.controlsBar}>
          <h2 id="project-tasks-heading" style={{ fontSize: 'var(--text-md)', fontWeight: 600 }}>
            Tasks ({filteredTasks.length})
          </h2>

          <div className={styles.tabGroup} role="tablist" aria-label="Task view mode">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list'}
              className={`${styles.tabBtn} ${viewMode === 'list' ? styles.tabBtnActive : ''}`}
              onClick={() => setViewMode('list')}
            >
              <List size={13} aria-hidden="true" />
              <span>List</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'board'}
              className={`${styles.tabBtn} ${viewMode === 'board' ? styles.tabBtnActive : ''}`}
              onClick={() => setViewMode('board')}
            >
              <Columns3 size={13} aria-hidden="true" />
              <span>Board</span>
            </button>
          </div>
        </div>

        <div className={styles.controlsBar}>
          <div className={styles.controlsLeft}>
            <div className={styles.searchWrap}>
              <Search size={14} className={styles.searchIcon} aria-hidden="true" />
              <input
                type="search"
                className={styles.searchInput}
                placeholder="Search project tasks..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                aria-label="Search project tasks"
              />
            </div>

            {viewMode === 'list' && (
              <div className={styles.tabGroup} role="tablist" aria-label="Filter tasks by status">
                {(
                  [
                    { key: 'all', label: `All (${summary.total})` },
                    { key: 'todo', label: `todo (${summary.todo})` },
                    { key: 'in_progress', label: `in_progress (${summary.inProgress})` },
                    { key: 'done', label: `done (${summary.done})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === tab.key}
                    className={`${styles.tabBtn} ${statusFilter === tab.key ? styles.tabBtnActive : ''}`}
                    onClick={() => setStatusFilter(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {tasksError && (
          <Alert variant="danger" title="Failed to load project tasks">
            {tasksError}
          </Alert>
        )}

        {viewMode === 'board' ? (
          <TaskBoard
            tasks={filteredTasks}
            showProjectBadge={false}
            onSelectTask={(task) => setSelectedTask(task)}
          />
        ) : (
          <MyTasksSection
            tasks={filteredTasks}
            loading={tasksLoading}
            hideStatusFilter
            onSelectTask={(task) => setSelectedTask(task)}
          />
        )}
      </section>

      <ProjectAiWorkbench
        projectId={project.id}
        projectName={project.name}
        onTasksCreated={() => void loadProjectAndTasks()}
      />

      <ProjectFormModal
        open={editOpen}
        mode="edit"
        project={project}
        onClose={() => setEditOpen(false)}
        onSuccess={(updated) => {
          setProject((prev) => (prev ? { ...prev, ...updated } : null));
        }}
      />

      <DeleteProjectModal
        open={deleteOpen}
        project={project}
        onClose={() => setDeleteOpen(false)}
        onDeleted={() => navigate(ROUTES.projects, { replace: true })}
      />

      <CreateTaskModal
        open={createTaskOpen}
        projects={[project]}
        defaultProjectId={project.id}
        onClose={() => setCreateTaskOpen(false)}
      />

      <TaskDetailModal
        open={Boolean(selectedTask)}
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
      />
    </div>
  );
}
