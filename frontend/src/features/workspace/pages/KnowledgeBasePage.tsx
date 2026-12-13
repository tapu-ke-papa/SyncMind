import {
  ArrowRight,
  BookOpen,
  FilePlus2,
  FileText,
  Layers,
  Lock,
  Upload,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import styles from '../../../components/common/PlaceholderWorkspace.module.css';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ROUTES } from '../../../constants/routes';
import { useWorkspace } from '../../../hooks/useWorkspace';

const UNAVAILABLE_KB_OPERATIONS = [
  {
    title: 'Create or edit knowledge documents',
    detail: 'Persistent markdown specs, architecture decision records, and team runbooks.',
    status: 'No CRUD endpoints',
  },
  {
    title: 'Upload documentation files',
    detail: 'Store attachments or external technical documents in PostgreSQL/object storage.',
    status: 'Upload unavailable',
  },
  {
    title: 'Manage structured requirements[]',
    detail: 'Persist custom project requirements beyond repository markdown inspection.',
    status: 'Schema unsupported',
  },
] as const;

export function KnowledgeBasePage() {
  const { activeTeam, projects } = useWorkspace();
  const linkedRepoProjects = projects.filter((project) =>
    Boolean(project.github_repo_url?.trim()),
  );
  const primaryLinkedProject = linkedRepoProjects[0];
  const codebaseTarget = primaryLinkedProject
    ? `${ROUTES.github}?projectId=${primaryLinkedProject.id}&tab=codebase`
    : `${ROUTES.github}?tab=codebase`;

  return (
    <section className={styles.page} aria-labelledby="knowledge-base-heading">
      <header className={styles.header}>
        <div>
          <div className={styles.titleRow}>
            <BookOpen size={22} aria-hidden="true" />
            <h1 id="knowledge-base-heading" className={styles.title}>
              Knowledge Base
            </h1>
            <Badge variant="warning">Planned · Document CRUD Missing</Badge>
          </div>
          <p className={styles.subtitle}>
            Shared engineering documentation and architectural context
            {activeTeam ? ` for ${activeTeam.name}` : ''}. Custom document CRUD is unavailable in
            the current backend, while live repository documentation and architecture analysis are
            ready in Codebase Intelligence.
          </p>
        </div>

        <div className={styles.headerActions}>
          <Link to={codebaseTarget}>
            <Button size="sm" variant="primary">
              <Layers size={14} aria-hidden="true" />
              <span>Open Codebase Intelligence</span>
            </Button>
          </Link>
          <Link to={ROUTES.projects}>
            <Button size="sm" variant="secondary">
              <span>Go to Projects</span>
              <ArrowRight size={13} aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </header>

      <Alert variant="warning" title="Knowledge document storage is not available yet">
        Custom knowledge documents cannot be created, uploaded, or persisted because no knowledge
        document tables or CRUD API endpoints exist in the backend. Use Codebase Intelligence to
        inspect READMEs, manifests, file trees, and repository architecture instead.
      </Alert>

      <div className={styles.grid}>
        <div className={styles.column}>
          <Card>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>
                <Lock size={15} aria-hidden="true" />
                <span>Unavailable Document Operations</span>
              </h2>
              <Badge variant="neutral">Backend Pending</Badge>
            </div>

            <ul className={styles.capabilityList}>
              {UNAVAILABLE_KB_OPERATIONS.map((item) => (
                <li key={item.title} className={styles.capabilityItem}>
                  <div>
                    <div className={styles.capabilityTitle}>{item.title}</div>
                    <p className={styles.capabilityDesc}>{item.detail}</p>
                  </div>
                  <Badge variant="neutral">{item.status}</Badge>
                </li>
              ))}
            </ul>

            <div className={styles.disabledSurface} style={{ marginTop: 'var(--space-3)' }}>
              <span id="kb-crud-unavailable-note" className={styles.mutedText}>
                Document creation and file uploads are disabled because the backend currently has no
                knowledge document database table or upload endpoint.
              </span>
              <div className={styles.disabledActions}>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled
                  aria-describedby="kb-crud-unavailable-note"
                >
                  <FilePlus2 size={13} aria-hidden="true" />
                  <span>New document (Unavailable)</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled
                  aria-describedby="kb-crud-unavailable-note"
                >
                  <Upload size={13} aria-hidden="true" />
                  <span>Upload spec (Unavailable)</span>
                </Button>
              </div>
            </div>
          </Card>

          <Card>
            <h2 className={styles.sectionTitle} style={{ marginBottom: 'var(--space-2)' }}>
              Verified Knowledge &amp; Context Sources
            </h2>
            <ul className={styles.bulletList}>
              <li>
                <code className={styles.code}>GET /projects/{'{project_id}'}/github/tree</code> —
                directory structure &amp; documentation discovery
              </li>
              <li>
                <code className={styles.code}>
                  GET /projects/{'{project_id}'}/github/file?path=...
                </code>{' '}
                — sanitized README, config &amp; source inspection
              </li>
              <li>
                <code className={styles.code}>
                  POST /projects/{'{project_id}'}/ai/repository/analyze
                </code>{' '}
                — codebase architecture &amp; module insights
              </li>
              <li>
                <code className={styles.code}>POST /projects/{'{project_id}'}/ai/context</code> —
                syncs project description, tasks, messages &amp; repo context
              </li>
            </ul>
          </Card>
        </div>

        <div className={styles.column}>
          <Card>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>
                <FileText size={15} aria-hidden="true" />
                <span>Workspace Documents</span>
              </h2>
              <Badge variant="neutral">0 Backend Documents</Badge>
            </div>

            <div className={styles.disabledSurface} style={{ marginBottom: 'var(--space-4)' }}>
              <input
                type="text"
                className={styles.disabledInput}
                disabled
                readOnly
                value=""
                aria-label="Search workspace documents (Unavailable)"
                placeholder="Search workspace documents... (disabled until document storage exists)"
              />
            </div>

            <EmptyState
              icon={<BookOpen size={20} />}
              title="No backend document repository configured"
              description="SyncMind does not fabricate placeholder documents or simulate uploads. Open Codebase Intelligence to inspect real repository documentation and module architecture."
              action={
                <Link to={codebaseTarget}>
                  <Button size="sm" variant="primary">
                    <Layers size={14} aria-hidden="true" />
                    <span>Open Codebase Intelligence</span>
                  </Button>
                </Link>
              }
            />

            {linkedRepoProjects.length > 0 && (
              <div style={{ marginTop: 'var(--space-4)' }}>
                <div className={styles.capabilityTitle}>
                  Inspectable Repository Documentation ({linkedRepoProjects.length})
                </div>
                <p className={styles.capabilityDesc}>
                  Jump directly to Codebase Intelligence to inspect README files, manifests, and
                  architecture analysis for your GitHub-linked projects:
                </p>
                <ul className={styles.shortcutList} aria-label="Linked repository documentation">
                  {linkedRepoProjects.map((project) => (
                    <li key={project.id} className={styles.shortcutItem}>
                      <div className={styles.shortcutMeta}>
                        <div className={styles.capabilityTitle}>{project.name}</div>
                        <div className={styles.shortcutUrl}>{project.github_repo_url}</div>
                      </div>
                      <Link to={`${ROUTES.github}?projectId=${project.id}&tab=codebase`}>
                        <Button size="sm" variant="secondary">
                          <Layers size={13} aria-hidden="true" />
                          <span>Inspect Repo Docs</span>
                        </Button>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        </div>
      </div>
    </section>
  );
}
export default KnowledgeBasePage;
