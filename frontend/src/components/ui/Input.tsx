import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import styles from './FormField.module.css';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string | null;
  hint?: string;
  rightAddon?: ReactNode;
}

export function Input({
  label,
  error,
  hint,
  rightAddon,
  id,
  className = '',
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;

  const describedBy = [error ? errorId : null, hint ? hintId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={inputId}>
        {label}
      </label>
      <div className={styles.inputWrapper}>
        <input
          id={inputId}
          className={[
            styles.input,
            rightAddon ? styles.inputWithAddon : '',
            error ? styles.invalid : '',
            className,
          ]
            .filter(Boolean)
            .join(' ')}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy || undefined}
          {...rest}
        />
        {rightAddon && <div className={styles.addon}>{rightAddon}</div>}
      </div>
      {hint && !error && (
        <span id={hintId} className={styles.hint}>
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} className={styles.error} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
