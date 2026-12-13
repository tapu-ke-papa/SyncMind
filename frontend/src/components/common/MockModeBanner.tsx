import { FlaskConical } from 'lucide-react';
import { isMockModeEnabled } from '../../services/apiClient';
import styles from './MockModeBanner.module.css';

export interface MockModeBannerProps {
  rounded?: boolean;
}

export function MockModeBanner({ rounded = false }: MockModeBannerProps) {
  if (!isMockModeEnabled()) {
    return null;
  }

  return (
    <div
      className={`${styles.banner} ${rounded ? styles.rounded : ''}`}
      role="status"
      aria-live="polite"
    >
      <FlaskConical size={14} aria-hidden="true" />
      <span className={styles.badge}>DEVELOPMENT MOCK MODE</span>
      <span>Using local mock API responses (backend requests disabled).</span>
    </div>
  );
}
