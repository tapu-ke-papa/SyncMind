import { Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { projectService } from '../../features/projects/services/projectService';
import { taskService } from '../../features/tasks/services/taskService';
import { useWorkspace } from '../../hooks/useWorkspace';
import type { ProjectResponse, TaskResponse } from '../../types/api';
import { mapWithConcurrency } from '../../utils/concurrency';
import { getErrorMessage } from '../../utils/errorParser';
import { Spinner } from '../ui/Spinner';
import styles from './CommandPalette.module.css';

type ResultCategory = 'Teams' | 'Projects' | 'Tasks' | 'Navigation';

interface CommandItem {
  id: string;
  title: string;
  subtitle: string;
  category: ResultCategory;
  badge: string;
  onSelect: () => void;
}

interface IndexedTask extends TaskResponse {
  project_name: string;
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpenCreateTeam: () => void;
}

const CATEGORY_ORDER: ResultCategory[] = ['Teams', 'Projects', 'Tasks', 'Navigation'];

export function CommandPalette({
  open,
  onClose,
  onOpenCreateTeam,
}: CommandPaletteProps) {
  const navigate = useNavigate();
  const { teams, projects: workspaceProjects, selectTeam } = useWorkspace();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [allProjects, setAllProjects] = useState<ProjectResponse[]>(workspaceProjects);
  const [allTasks, setAllTasks] = useState<IndexedTask[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;

    setQuery('');
    setActiveIndex(0);
    setAllProjects(workspaceProjects);

    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 0);
    let cancelled = false;

    async function loadSearchIndex() {
      setLoading(true);
      setLoadError(null);
      try {
        const fetchedProjects = await projectService.listProjects();
        if (cancelled) return;
        setAllProjects(fetchedProjects);

        const taskResults = await mapWithConcurrency(fetchedProjects, 4, (project) =>
          taskService.listProjectTasks(project.id),
        );
        if (cancelled) return;

        const indexedTasks: IndexedTask[] = [];
        fetchedProjects.forEach((project, idx) => {
          const res = taskResults[idx];
          if (res.status === 'fulfilled') {
            for (const task of res.value) {
              indexedTasks.push({
                ...task,
                project_name: project.name,
              });
            }
          }
        });
        setAllTasks(indexedTasks);
      } catch (err) {
        if (!cancelled) {
          setLoadError(getErrorMessage(err));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadSearchIndex();

    return () => {
      cancelled = true;
      window.clearTimeout(focusTimer);
    };
  }, [open, workspaceProjects]);

  const flatItems = useMemo<CommandItem[]>(() => {
    const teamItems: CommandItem[] = teams.map((team) => ({
      id: `team-${team.id}`,
      title: team.name,
      subtitle: team.description
        ? `${team.description} · Role: ${team.role}`
        : `Workspace role: ${team.role}`,
      category: 'Teams',
      badge: team.role,
      onSelect: () => {
        selectTeam(team.id);
        navigate(ROUTES.overview);
      },
    }));

    const teamMap = new Map(teams.map((t) => [t.id, t.name]));
    const projectItems: CommandItem[] = allProjects.map((project) => {
      const teamName = teamMap.get(project.team_id);
      return {
        id: `project-${project.id}`,
        title: project.name,
        subtitle:
          project.description ||
          (teamName ? `Team: ${teamName}` : `Project #${project.id}`),
        category: 'Projects',
        badge: teamName ?? 'Project',
        onSelect: () => navigate(ROUTES.projectDetail(project.id)),
      };
    });

    const taskItems: CommandItem[] = allTasks.map((task) => ({
      id: `task-${task.id}`,
      title: task.title,
      subtitle: task.description
        ? `${task.project_name} · ${task.description}`
        : `${task.project_name}${task.assignee ? ` · ${task.assignee.username}` : ''}`,
      category: 'Tasks',
      badge: task.status,
      onSelect: () => navigate(ROUTES.projectDetail(task.project_id)),
    }));

    const navItems: CommandItem[] = [
      {
        id: 'nav-overview',
        title: 'Overview',
        subtitle: 'Engineering workspace overview',
        category: 'Navigation',
        badge: 'Route',
        onSelect: () => navigate(ROUTES.overview),
      },
      {
        id: 'nav-tasks',
        title: 'My Tasks',
        subtitle: 'Task list and Kanban board across projects',
        category: 'Navigation',
        badge: 'Route',
        onSelect: () => navigate(ROUTES.tasks),
      },
      {
        id: 'nav-projects',
        title: 'Projects',
        subtitle: 'Browse and filter workspace projects',
        category: 'Navigation',
        badge: 'Route',
        onSelect: () => navigate(ROUTES.projects),
      },
      {
        id: 'nav-settings',
        title: 'Account & Workspace Settings',
        subtitle: 'Profile details, team memberships, and roster',
        category: 'Navigation',
        badge: 'Route',
        onSelect: () => navigate(ROUTES.settings),
      },
      {
        id: 'action-new-team',
        title: 'Create Workspace Team',
        subtitle: 'Open Create Team modal',
        category: 'Navigation',
        badge: 'Action',
        onSelect: () => onOpenCreateTeam(),
      },
    ];

    const all = [...teamItems, ...projectItems, ...taskItems, ...navItems];
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return all;
    }

    return all.filter(
      (item) =>
        item.title.toLowerCase().includes(normalized) ||
        item.subtitle.toLowerCase().includes(normalized) ||
        item.category.toLowerCase().includes(normalized) ||
        item.badge.toLowerCase().includes(normalized),
    );
  }, [teams, allProjects, allTasks, query, navigate, selectTeam, onOpenCreateTeam]);

  const groupedSections = useMemo(() => {
    const sections: Array<{ category: ResultCategory; items: Array<{ item: CommandItem; flatIdx: number }> }> = [];
    let runningIdx = 0;

    for (const category of CATEGORY_ORDER) {
      const matched = flatItems.filter((item) => item.category === category);
      if (matched.length > 0) {
        sections.push({
          category,
          items: matched.map((item) => ({ item, flatIdx: runningIdx++ })),
        });
      }
    }
    return sections;
  }, [flatItems]);

  const orderedItems = useMemo(
    () => groupedSections.flatMap((section) => section.items.map((entry) => entry.item)),
    [groupedSections],
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) {
    return null;
  }

  const executeItem = (item: CommandItem | undefined) => {
    if (!item) return;
    onClose();
    item.onSelect();
  };

  return (
    <div
      className={styles.overlay}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={styles.palette}
        role="dialog"
        aria-modal="true"
        aria-label="Global workspace search"
      >
        <div className={styles.searchRow}>
          <Search size={16} className={styles.searchIcon} aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            className={styles.input}
            placeholder="Search teams, projects, tasks, or routes..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
              } else if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActiveIndex((prev) =>
                  orderedItems.length ? (prev + 1) % orderedItems.length : 0,
                );
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActiveIndex((prev) =>
                  orderedItems.length
                    ? (prev - 1 + orderedItems.length) % orderedItems.length
                    : 0,
                );
              } else if (event.key === 'Enter') {
                event.preventDefault();
                executeItem(orderedItems[activeIndex]);
              }
            }}
            aria-label="Search teams, projects, tasks, and navigation"
          />
          <span className={styles.kbd}>ESC</span>
        </div>

        {(loading || loadError) && (
          <div className={styles.statusBar}>
            {loading ? (
              <Spinner size="sm" label="Indexing projects and tasks..." />
            ) : (
              <span style={{ color: 'var(--status-danger-text)' }}>{loadError}</span>
            )}
          </div>
        )}

        <div className={styles.list} role="listbox" aria-label="Search results">
          {orderedItems.length === 0 ? (
            <div className={styles.empty}>
              {loading
                ? 'Searching workspace...'
                : 'No matching teams, projects, tasks, or routes.'}
            </div>
          ) : (
            groupedSections.map((section) => (
              <div
                key={section.category}
                className={styles.group}
                role="group"
                aria-label={section.category}
              >
                <div className={styles.groupLabel}>{section.category}</div>
                {section.items.map(({ item, flatIdx }) => (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={flatIdx === activeIndex}
                    className={`${styles.item} ${flatIdx === activeIndex ? styles.itemActive : ''}`}
                    onMouseEnter={() => setActiveIndex(flatIdx)}
                    onClick={() => executeItem(item)}
                  >
                    <span className={styles.itemMain}>
                      <span className={styles.itemTitle}>{item.title}</span>
                      <span className={styles.itemSubtitle}>{item.subtitle}</span>
                    </span>
                    <span className={styles.kbd}>{item.badge}</span>
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
