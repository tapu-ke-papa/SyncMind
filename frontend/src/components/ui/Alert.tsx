import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './Alert.module.css';

export interface AlertProps {
  variant?: 'info' | 'success' | 'warning' | 'danger';
  title?: string;
  children: ReactNode;
}

const ICONS = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: AlertCircle,
};

export function Alert({ variant = 'info', title, children }: AlertProps) {
  const Icon = ICONS[variant];

  return (
    <div
      className={`${styles.alert} ${styles[variant]}`}
      role={variant === 'danger' || variant === 'warning' ? 'alert' : 'status'}
    >
      <Icon size={16} className={styles.icon} aria-hidden="true" />
      <div className={styles.content}>
        {title && <div className={styles.title}>{title}</div>}
        <div>{children}</div>
      </div>
    </div>
  );
}
