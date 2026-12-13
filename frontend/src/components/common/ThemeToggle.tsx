import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import styles from './ThemeToggle.module.css';

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <div className={styles.toggleGroup} role="group" aria-label="Color theme">
      <button
        type="button"
        className={`${styles.toggleBtn} ${theme === 'light' ? styles.toggleBtnActive : ''}`}
        aria-pressed={theme === 'light'}
        aria-label="Light Mode"
        title="Light Mode"
        onClick={() => setTheme('light')}
      >
        <Sun size={14} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={`${styles.toggleBtn} ${theme === 'dark' ? styles.toggleBtnActive : ''}`}
        aria-pressed={theme === 'dark'}
        aria-label="Dark Mode"
        title="Dark Mode"
        onClick={() => setTheme('dark')}
      >
        <Moon size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
