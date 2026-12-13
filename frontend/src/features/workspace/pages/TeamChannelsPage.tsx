import {
  ArrowRight,
  Bot,
  FolderKanban,
  Lock,
  MessageSquare,
  Plus,
  Send,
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

const PLANNED_CHANNEL_CAPABILITIES = [
  {
    title: 'Multi-channel organization',
    detail: 'Create topic channels such as architecture, backend, and release reviews per team.',
    status: 'Missing channel_id',
  },
  {
    title: 'Real-time message streaming',
    detail: 'Live team updates and presence without manual polling.',
    status: 'No WebSocket/SSE',
  },
  {
    title: 'Channel-scoped AI threads',
    detail: 'Route messages directly into AI channel memory and summaries.',
    status: 'Backend pending',
  },
] as const;

export function TeamChannelsPage() {
  const { activeTeam, projects } = useWorkspace();

  return (
    <section className={styles.page} aria-labelledby="team-channels-heading">
      <header className={styles.header}>
        <div>
          <div className={styles.titleRow}>
            <MessageSquare size={22} aria-hidden="true" />
            <h1 id="team-channels-heading" className={styles.title}>
              Team Channels
            </h1>
            <Badge variant="warning">Upcoming · Backend Contract Missing</Badge>
          </div>
          <p className={styles.subtitle}>
            Structured team communication channels
            {activeTeam ? ` for ${activeTeam.name}` : ''}. Channel creation, filtering, and
            live messaging are disabled until backend channel support is implemented.
          </p>
        </div>

        <div className={styles.headerActions}>
          <Link to={ROUTES.agents}>
            <Button size="sm" variant="secondary">
              <Bot size={14} aria-hidden="true" />
              <span>AI Agents &amp; Summaries</span>
            </Button>
          </Link>
          <Link to={ROUTES.projects}>
            <Button size="sm" variant="primary">
              <FolderKanban size={14} aria-hidden="true" />
              <span>Open Projects</span>
            </Button>
          </Link>
        </div>
      </header>

      <Alert variant="warning" title="Real-time Team Channels are not active yet">
        No channels are fabricated in this view and messages cannot be sent from this page.
        Existing backend messages live strictly at project scope without a{' '}
        <code>channel_id</code> column or WebSocket/SSE stream.
      </Alert>

      <div className={styles.grid}>
        <div className={styles.column}>
          <Card>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>
                <Lock size={15} aria-hidden="true" />
                <span>Planned Channel Capabilities</span>
              </h2>
              <Badge variant="neutral">Read-Only Preview</Badge>
            </div>

            <ul className={styles.capabilityList}>
              {PLANNED_CHANNEL_CAPABILITIES.map((item) => (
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
              <input
                type="text"
                className={styles.disabledInput}
                disabled
                readOnly
                value=""
                aria-label="New channel name (Unavailable)"
                aria-describedby="create-channel-unavailable-note"
                placeholder="#architecture-reviews (disabled until POST /teams/{id}/channels exists)"
              />
              <span id="create-channel-unavailable-note" className={styles.mutedText}>
                Channel creation is disabled because the backend does not expose team channel
                creation endpoints or a <code>channel_id</code> column.
              </span>
              <div className={styles.disabledActions}>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled
                  aria-describedby="create-channel-unavailable-note"
                >
                  <Plus size={13} aria-hidden="true" />
                  <span>Create channel (Unavailable)</span>
                </Button>
              </div>
            </div>
          </Card>

          <Card>
            <h2 className={styles.sectionTitle} style={{ marginBottom: 'var(--space-2)' }}>
              Verified Project Message API
            </h2>
            <p className={styles.mutedText} style={{ marginBottom: 'var(--space-3)' }}>
              The backend currently exposes flat project message storage consumed by Overview
              activity feeds and AI discussion summaries:
            </p>
            <ul className={styles.bulletList}>
              <li>
                <code className={styles.code}>
                  GET /projects/{'{project_id}'}/messages?limit=50&amp;offset=0
                </code>
              </li>
              <li>
                <code className={styles.code}>POST /projects/{'{project_id}'}/messages</code>
              </li>
              <li>
                <code className={styles.code}>
                  DELETE /projects/{'{project_id}'}/messages/{'{message_id}'}
                </code>
              </li>
            </ul>
          </Card>
        </div>

        <div className={styles.column}>
          <Card>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>
                <MessageSquare size={15} aria-hidden="true" />
                <span>Channel Feed &amp; Composer</span>
              </h2>
              <Badge variant="neutral">Messaging Disabled</Badge>
            </div>

            {activeTeam && (
              <div className={styles.workspaceMetaRow}>
                <div>
                  <div className={styles.capabilityTitle}>Active Workspace: {activeTeam.name}</div>
                  <div className={styles.capabilityDesc}>
                    {projects.length === 0
                      ? 'No loaded workspace projects yet.'
                      : `${projects.length} project${projects.length === 1 ? '' : 's'} with flat project-level discussion history available via Projects & Overview.`}
                  </div>
                </div>
                <Badge variant="neutral">{activeTeam.role}</Badge>
              </div>
            )}

            <EmptyState
              icon={<MessageSquare size={20} />}
              title="No persistent team channels exist yet"
              description="Messages are not stored or simulated here. Use AI Agents to summarize existing project discussions or inspect activity on Overview."
              action={
                <Link to={ROUTES.overview}>
                  <Button size="sm" variant="secondary">
                    <span>View Overview Activity</span>
                    <ArrowRight size={13} aria-hidden="true" />
                  </Button>
                </Link>
              }
            />

            {projects.length > 0 && (
              <ul className={styles.shortcutList} aria-label="Workspace projects">
                {projects.slice(0, 3).map((project) => (
                  <li key={project.id} className={styles.shortcutItem}>
                    <div className={styles.shortcutMeta}>
                      <div className={styles.capabilityTitle}>{project.name}</div>
                      <div className={styles.capabilityDesc}>
                        Project-scoped discussions and AI discussion summaries
                      </div>
                    </div>
                    <Link to={`/app/projects/${project.id}`}>
                      <Button size="sm" variant="secondary">
                        <span>Open Project</span>
                        <ArrowRight size={13} aria-hidden="true" />
                      </Button>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            <div className={styles.disabledSurface} style={{ marginTop: 'var(--space-4)' }}>
              <textarea
                rows={2}
                className={styles.disabledTextarea}
                disabled
                readOnly
                value=""
                aria-label="Channel message composer (Unavailable)"
                aria-describedby="composer-unavailable-note"
                placeholder="Write a channel update... (messaging disabled)"
              />
              <span id="composer-unavailable-note" className={styles.mutedText}>
                Composer disabled — requires backend <code>channel_id</code> support and live
                delivery endpoints before messages can be persisted to PostgreSQL.
              </span>
              <div className={styles.disabledActions}>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled
                  aria-describedby="composer-unavailable-note"
                >
                  <Send size={13} aria-hidden="true" />
                  <span>Send message (Unavailable)</span>
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}
export default TeamChannelsPage;
