import {
  Bell,
  ChevronDown,
  Command,
  LogOut,
  Menu,
  Search,
  Settings,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { useAuth } from '../../hooks/useAuth';
import { useWorkspace } from '../../hooks/useWorkspace';
import { tokenStorage } from '../../services/tokenStorage';
import { ThemeToggle } from '../common/ThemeToggle';
import { Avatar } from '../ui/Avatar';
import styles from './Topbar.module.css';

export interface TopbarProps {
  onOpenMobileMenu: () => void;
  onOpenCommandPalette: () => void;
}

export function Topbar({ onOpenMobileMenu, onOpenCommandPalette }: TopbarProps) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { activeTeam, activeTeamDetail } = useWorkspace();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotificationsOpen(false);
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const members = activeTeamDetail?.members ?? [];
  const visibleMembers = members.slice(0, 4);
  const overflowCount = Math.max(0, members.length - visibleMembers.length);

  const token = tokenStorage.getToken();
  const claims = token ? tokenStorage.decodeClaims(token) : null;
  const expiryLabel =
    claims && typeof claims.exp === 'number'
      ? new Date(claims.exp * 1000).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })
      : null;

  return (
    <header className={styles.topbar}>
      <div className={styles.left}>
        <button
          type="button"
          className={styles.menuBtn}
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
        >
          <Menu size={16} aria-hidden="true" />
        </button>

        <button
          type="button"
          className={styles.searchTrigger}
          onClick={onOpenCommandPalette}
          aria-label="Open global search and command palette"
        >
          <span className={styles.searchText}>
            <Search size={14} aria-hidden="true" />
            <span>Search workspaces &amp; projects...</span>
          </span>
          <span className={styles.kbd}>Ctrl K</span>
        </button>
      </div>

      <div className={styles.right}>
        {visibleMembers.length > 0 && (
          <Link
            to={ROUTES.settings}
            className={styles.avatarStack}
            title={`Active workspace members (${members.length})`}
          >
            {visibleMembers.map((member) => (
              <span key={member.user_id} className={styles.avatarStackItem}>
                <Avatar
                  name={member.username}
                  size="sm"
                  accent={member.role === 'owner'}
                  title={`${member.username} (${member.role})`}
                />
              </span>
            ))}
            {overflowCount > 0 && (
              <span className={styles.avatarOverflow}>+{overflowCount}</span>
            )}
          </Link>
        )}

        <ThemeToggle />

        <button
          type="button"
          className={styles.iconBtn}
          onClick={onOpenCommandPalette}
          aria-label="Open command palette"
          title="Command palette (Ctrl+K)"
        >
          <Command size={15} aria-hidden="true" />
        </button>

        <div className={styles.popoverAnchor} ref={notifRef}>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => {
              setNotificationsOpen((prev) => !prev);
              setUserMenuOpen(false);
            }}
            aria-expanded={notificationsOpen}
            aria-haspopup="dialog"
            aria-label="Notifications and session status"
          >
            <Bell size={15} aria-hidden="true" />
          </button>
          {notificationsOpen && (
            <div className={styles.dropdown} role="dialog" aria-label="Workspace notifications">
              <div className={styles.dropdownHeader}>
                <div className={styles.dropdownTitle}>Notifications &amp; Session</div>
              </div>
              <div className={styles.dropdownNotice}>
                {activeTeam
                  ? `Active workspace: ${activeTeam.name} (${activeTeam.role}).`
                  : 'No active workspace selected.'}
              </div>
              {expiryLabel && (
                <div className={styles.dropdownNotice}>
                  Current 30-minute access token expires around {expiryLabel}.
                </div>
              )}
              <div className={styles.dropdownNotice}>
                Real-time notification feed is not available in the backend yet.
              </div>
            </div>
          )}
        </div>

        <div className={styles.popoverAnchor} ref={userMenuRef}>
          <button
            type="button"
            className={styles.userBtn}
            onClick={() => {
              setUserMenuOpen((prev) => !prev);
              setNotificationsOpen(false);
            }}
            aria-expanded={userMenuOpen}
            aria-haspopup="menu"
          >
            <Avatar name={user?.username || 'User'} size="sm" accent />
            <span className={styles.userName}>{user?.username}</span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>

          {userMenuOpen && (
            <div className={styles.dropdown} role="menu" aria-label="User menu">
              <div className={styles.dropdownHeader}>
                <div className={styles.dropdownTitle}>{user?.username}</div>
                <div className={styles.dropdownSub}>{user?.email}</div>
              </div>
              <button
                type="button"
                role="menuitem"
                className={styles.dropdownItem}
                onClick={() => {
                  setUserMenuOpen(false);
                  navigate(ROUTES.settings);
                }}
              >
                <Settings size={15} aria-hidden="true" />
                <span>Workspace &amp; Profile Settings</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.dropdownItem}
                onClick={() => {
                  setUserMenuOpen(false);
                  logout();
                  navigate(ROUTES.login, { replace: true });
                }}
              >
                <LogOut size={15} aria-hidden="true" />
                <span>Sign out (local session)</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
