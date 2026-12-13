import {
  BookOpen,
  Bot,
  CheckSquare,
  FolderKanban,
  GitBranch,
  LayoutDashboard,
  MessageSquare,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { useWorkspace } from '../../hooks/useWorkspace';
import styles from './Sidebar.module.css';

export interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenCreateTeam: () => void;
}

interface NavItemConfig {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  stageTag?: string;
}

const WORKSPACE_NAV: NavItemConfig[] = [
  { label: 'Overview', to: ROUTES.overview, icon: LayoutDashboard },
  { label: 'My Tasks', to: ROUTES.tasks, icon: CheckSquare },
  { label: 'Projects', to: ROUTES.projects, icon: FolderKanban },
  { label: 'Team Channels', to: ROUTES.channels, icon: MessageSquare, stageTag: 'Upcoming' },
];

const INTELLIGENCE_NAV: NavItemConfig[] = [
  { label: 'AI Agents', to: ROUTES.agents, icon: Bot },
  { label: 'GitHub Activity', to: ROUTES.github, icon: GitBranch },
  { label: 'Knowledge Base', to: ROUTES.knowledge, icon: BookOpen, stageTag: 'Planned' },
];

const ADMIN_NAV: NavItemConfig[] = [
  { label: 'Settings', to: ROUTES.settings, icon: Settings },
];

export function Sidebar({
  mobileOpen,
  onCloseMobile,
  onOpenCreateTeam,
}: SidebarProps) {
  const { teams, teamsLoading, activeTeamId, selectTeam } = useWorkspace();

  const renderGroup = (label: string, items: NavItemConfig[]) => (
    <div className={styles.navGroup}>
      <div className={styles.navGroupLabel}>{label}</div>
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onCloseMobile}
            className={({ isActive }) =>
              `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
            }
          >
            <span className={styles.navLinkMain}>
              <Icon size={16} aria-hidden="true" />
              <span>{item.label}</span>
            </span>
            {item.stageTag && <span className={styles.navTag}>{item.stageTag}</span>}
          </NavLink>
        );
      })}
    </div>
  );

  return (
    <>
      <div
        className={`${styles.backdrop} ${mobileOpen ? styles.backdropVisible : ''}`}
        onClick={onCloseMobile}
        aria-hidden="true"
      />
      <aside
        className={`${styles.sidebar} ${mobileOpen ? styles.sidebarOpen : ''}`}
        aria-label="Primary navigation"
      >
        <div className={styles.brandRow}>
          <NavLink to={ROUTES.overview} className={styles.brandLink} onClick={onCloseMobile}>
            <span className={styles.brandMark} aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                <rect x="2" y="2" width="5" height="5" rx="1" fill="currentColor" />
                <rect x="9" y="2" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.5" />
                <rect x="2" y="9" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.5" />
                <rect x="9" y="9" width="5" height="5" rx="1" fill="currentColor" />
              </svg>
            </span>
            <span>SyncMind</span>
          </NavLink>
          <button
            type="button"
            className={styles.mobileClose}
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.workspaceSection}>
          <div className={styles.workspaceHeader}>
            <span className={styles.sectionLabel}>Workspace</span>
            <button
              type="button"
              className={styles.newTeamBtn}
              onClick={onOpenCreateTeam}
            >
              <Plus size={12} aria-hidden="true" />
              <span>New</span>
            </button>
          </div>

          {teamsLoading && teams.length === 0 ? (
            <div className={styles.workspaceEmpty}>Loading workspaces...</div>
          ) : teams.length === 0 ? (
            <div className={styles.workspaceEmpty}>
              <span>No workspace yet</span>
              <button
                type="button"
                className={styles.newTeamBtn}
                onClick={onOpenCreateTeam}
              >
                Create
              </button>
            </div>
          ) : (
            <label>
              <span className="sr-only">Active workspace</span>
              <select
                className={styles.workspaceSelect}
                value={activeTeamId ?? ''}
                onChange={(event) => {
                  const id = Number(event.target.value);
                  if (Number.isInteger(id) && id > 0) {
                    selectTeam(id);
                  }
                }}
              >
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name} ({team.role})
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <nav className={styles.navScroll} aria-label="Workspace sections">
          {renderGroup('Workspace', WORKSPACE_NAV)}
          {renderGroup('Intelligence & Code', INTELLIGENCE_NAV)}
          {renderGroup('Administration', ADMIN_NAV)}
        </nav>
      </aside>
    </>
  );
}
