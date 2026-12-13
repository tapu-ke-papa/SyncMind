import styles from './Skeleton.module.css';

export interface SkeletonProps {
  height?: number | string;
  width?: number | string;
}

export function Skeleton({ height = 16, width = '100%' }: SkeletonProps) {
  return (
    <span
      className={styles.skeleton}
      style={{ height, width }}
      aria-hidden="true"
    />
  );
}

export function SkeletonList({
  rows = 3,
  label = 'Loading content',
}: {
  rows?: number;
  label?: string;
}) {
  return (
    <div className={styles.stack} role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, idx) => (
        <Skeleton key={idx} height={54} />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}
