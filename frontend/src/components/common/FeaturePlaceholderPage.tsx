import { Link } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import styles from './FeaturePlaceholderPage.module.css';

export interface FeaturePlaceholderPageProps {
  title: string;
  stageLabel: string;
  description: string;
  availableEndpoints: string[];
  missingContracts?: string[];
  shortcutAction?: {
    label: string;
    to: string;
  };
}

export function FeaturePlaceholderPage({
  title,
  stageLabel,
  description,
  availableEndpoints,
  missingContracts = [],
  shortcutAction,
}: FeaturePlaceholderPageProps) {
  return (
    <section className={styles.container} aria-labelledby="placeholder-heading">
      <header className={styles.header}>
        <div className={styles.titleRow}>
          <h1 id="placeholder-heading" className={styles.title}>
            {title}
          </h1>
          <Badge variant="neutral">{stageLabel}</Badge>
        </div>
        <p className={styles.subtitle}>{description}</p>
      </header>

      <Card>
        <h2 className={styles.sectionTitle}>Verified Backend Integration Scope</h2>
        {availableEndpoints.length > 0 ? (
          <ul className={styles.list}>
            {availableEndpoints.map((endpoint) => (
              <li key={endpoint}>
                <code className={styles.code}>{endpoint}</code>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.subtitle}>
            No backend endpoints exist for this module yet.
          </p>
        )}
      </Card>

      {missingContracts.length > 0 && (
        <Card>
          <h2 className={styles.sectionTitle}>Missing Backend Contracts</h2>
          <ul className={styles.list}>
            {missingContracts.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Card>
      )}

      <div className={styles.actions}>
        {shortcutAction && (
          <Link to={shortcutAction.to}>
            <Button variant="primary">{shortcutAction.label}</Button>
          </Link>
        )}
        <Link to={ROUTES.projects}>
          <Button variant={shortcutAction ? 'secondary' : 'primary'}>Go to Projects</Button>
        </Link>
        <Link to={ROUTES.overview}>
          <Button variant="secondary">Back to Overview</Button>
        </Link>
      </div>
    </section>
  );
}
