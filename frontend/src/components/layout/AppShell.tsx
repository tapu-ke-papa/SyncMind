import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { CreateTeamModal } from '../../features/workspace/components/CreateTeamModal';
import { useKeyboardShortcut } from '../../hooks/useKeyboardShortcut';
import { CommandPalette } from '../common/CommandPalette';
import { MockModeBanner } from '../common/MockModeBanner';
import styles from './AppShell.module.css';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

export function AppShell() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [createTeamOpen, setCreateTeamOpen] = useState(false);

  useKeyboardShortcut({
    key: 'k',
    metaOrCtrl: true,
    onTrigger: () => setCommandOpen((prev) => !prev),
  });

  return (
    <div className={styles.shell}>
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onOpenCreateTeam={() => {
          setMobileMenuOpen(false);
          setCreateTeamOpen(true);
        }}
      />
      <div className={styles.mainColumn}>
        <MockModeBanner />
        <Topbar
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenCommandPalette={() => setCommandOpen(true)}
        />
        <main className={styles.content} id="main-content">
          <Outlet />
        </main>
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onOpenCreateTeam={() => setCreateTeamOpen(true)}
      />

      <CreateTeamModal
        open={createTeamOpen}
        onClose={() => setCreateTeamOpen(false)}
      />
    </div>
  );
}
