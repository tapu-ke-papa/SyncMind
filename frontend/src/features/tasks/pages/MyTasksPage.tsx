import { Columns3, List, Plus, RefreshCw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { useDashboardData, type TaskWithContext } from '../../workspace/hooks/useDashboardData';
import { CreateTaskModal } from '../components/CreateTaskModal';
import { MyTasksSection } from '../components/MyTasksSection';
import { TaskBoard } from '../components/TaskBoard';
import { TaskDetailModal } from '../components/TaskDetailModal';
import styles from './MyTasksPage.module.css';

type ScopeMode = 'mine' | 'all';
type ViewMode = 'list' | 'board';

export function MyTasksPage() {
  const {
    projects,
    allTasks,
    myTasks,
    loading,
    projectsError,
    partialErrors,
    refresh,
  } = useDashboardData();

  const [scope, setScope] = useState<ScopeMode>('mine');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TaskWithContext | null>(null);

  const visibleTasks = useMemo(() => {
    const base = scope === 'mine' ? myTasks : allTasks;
    const normalized = searchQuery.trim().toLowerCase();
    if (!normalized) return base;
    return base.filter(
      (task) =>
        task.title.toLowerCase().includes(normalized) ||
        (task.description ?? '').toLowerCase().includes(normalized) ||
        task.project_name.toLowerCase().includes(normalized),
    );
  }, [scope, myTasks, allTasks, searchQuery]);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Tasks</h1>
          <p className={styles.subtitle}>
            Track assigned tasks and workspace work items across List and Kanban Board views.
            Status changes follow backend owner/creator permissions.
          </p>
        </div>

        <div className={styles.headerActions}>
          <Button variant="secondary" onClick={refresh} disabled={loading}>
            <RefreshCw size={14} aria-hidden="true" />
            <span>Refresh</span>
          </Button>
          <Button
            variant="primary"
            onClick={() => setCreateTaskOpen(true)}
            disabled={projects.length === 0}
          >
            <Plus size={14} aria-hidden="true" />
            <span>Create task</span>
          </Button>
        </div>
      </header>

      <div className={styles.controlsBar}>
        <div className={styles.controlsLeft}>
          <div className={styles.searchWrap}>
            <Search size={14} className={styles.searchIcon} aria-hidden="true" />
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Search tasks or projects..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              aria-label="Search tasks"
            />
          </div>

          <div className={styles.tabGroup} role="tablist" aria-label="Task scope">
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'mine'}
              className={`${styles.tabBtn} ${scope === 'mine' ? styles.tabBtnActive : ''}`}
              onClick={() => setScope('mine')}
            >
              Assigned to me ({myTasks.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'all'}
              className={`${styles.tabBtn} ${scope === 'all' ? styles.tabBtnActive : ''}`}
              onClick={() => setScope('all')}
            >
              All workspace tasks ({allTasks.length})
            </button>
          </div>
        </div>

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

      {projectsError && <Alert variant="danger">{projectsError}</Alert>}
      {partialErrors.length > 0 && (
        <Alert variant="warning" title="Some project task lists could not be loaded">
          {partialErrors.join(' • ')}
        </Alert>
      )}

      {viewMode === 'board' ? (
        <TaskBoard
          tasks={visibleTasks}
          onSelectTask={(task) => setSelectedTask(task)}
        />
      ) : (
        <MyTasksSection
          tasks={visibleTasks}
          loading={loading}
          onSelectTask={(task) => setSelectedTask(task)}
        />
      )}

      <CreateTaskModal
        open={createTaskOpen}
        projects={projects}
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
