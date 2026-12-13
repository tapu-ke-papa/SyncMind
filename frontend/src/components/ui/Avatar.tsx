import styles from './Avatar.module.css';

export interface AvatarProps {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  accent?: boolean;
  title?: string;
}

function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return '?';
  const parts = cleaned.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.slice(0, 2);
  }
  return cleaned.slice(0, 2);
}

export function Avatar({ name, size = 'md', accent = false, title }: AvatarProps) {
  return (
    <span
      className={[styles.avatar, styles[size], accent ? styles.accent : '']
        .filter(Boolean)
        .join(' ')}
      title={title ?? name}
      aria-label={title ?? name}
    >
      {getInitials(name)}
    </span>
  );
}
