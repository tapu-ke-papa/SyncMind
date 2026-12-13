import type { ReactNode } from 'react';
import styles from './Card.module.css';

export interface CardProps {
  padding?: 'none' | 'compact' | 'default';
  className?: string;
  children: ReactNode;
}

export function Card({ padding = 'default', className = '', children }: CardProps) {
  const paddingClass =
    padding === 'none' ? '' : padding === 'compact' ? styles.compact : styles.padded;

  return (
    <div className={[styles.card, paddingClass, className].filter(Boolean).join(' ')}>
      {children}
    </div>
  );
}
