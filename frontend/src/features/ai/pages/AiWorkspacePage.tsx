import {
  Activity,
  Bot,
  CheckSquare,
  ExternalLink,
  FileText,
  FolderKanban,
  LineChart,
  MessageSquare,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Select } from '../../../components/ui/Select';
import { SkeletonList } from '../../../components/ui/Skeleton';
import { ROUTES } from '../../../constants/routes';
import { useWorkspace } from '../../../hooks/useWorkspace';
import type { AIHealthResponse, ProjectResponse } from '../../../types/api';
import { getErrorMessage } from '../../../utils/errorParser';
import { projectService } from '../../projects/services/projectService';
import { CreateTeamModal } from '../../workspace/components/CreateTeamModal';
import { AiChatPanel, type ChatSessionMessage } from '../components/AiChatPanel';
import { AiProgressPanel } from '../components/AiProgressPanel';
import { AiSummaryPanel } from '../components/AiSummaryPanel';
import { AiTaskGeneratorPanel } from '../components/AiTaskGeneratorPanel';
import { aiService } from '../services/aiService';
import styles from './AiWorkspacePage.module.css';

type AiWorkspaceTab = 'chat' | 'tasks' | 'progress' | 'summarize';

interface SessionConversation {
  id: string;
  title: string;
  projectId: number;
  messages: ChatSessionMessage[];
}

export function AiWorkspacePage() {
  const { teams, teamsLoading, activeTeamId, dataVersion, notifyDataChanged } = useWorkspace();

  const [projects, setProjects] = useState<ProjectResponse[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [projectsError, setProjectsError] = useState<string | null>(null);

  const [selectedProjectId, setSelectedProjectId] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<AiWorkspaceTab>('chat');

  const [health, setHealth] = useState<AIHealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  const [sessions, setSessions] = useState<SessionConversation[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [createTeamOpen, setCreateTeamOpen] = useState(false);

  const loadProjects = useCallback(async () => {
    setProjectsLoading(true);
    setProjectsError(null);
    try {
      const list = await projectService.listProjects();
      setProjects(list);
      setSelectedProjectId((prev) => {
        if (prev && list.some((p) => p.id === prev)) return prev;
        const activeTeamProject = list.find((p) => p.team_id === activeTeamId);
        return activeTeamProject?.id ?? list[0]?.id ?? 0;
      });
    } catch (err) {
      setProjectsError(getErrorMessage(err));
    } finally {
      setProjectsLoading(false);
    }
  }, [activeTeamId]);

  const checkAiHealth = useCallback(async () => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      const status = await aiService.getAiHealth();
      setHealth(status);
    } catch (err) {
      setHealth(null);
      setHealthError(getErrorMessage(err));
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects, dataVersion]);

  useEffect(() => {
    void checkAiHealth();
  }, [checkAiHealth]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );

  const projectSessions = useMemo(
    () => sessions.filter((s) => s.projectId === selectedProjectId),
    [sessions, selectedProjectId],
  );

  const activeSession = useMemo(() => {
    if (!selectedProjectId) return null;
    const found = projectSessions.find((s) => s.id === activeSessionId);
    return found ?? projectSessions[0] ?? null;
  }, [projectSessions, activeSessionId, selectedProjectId]);

  useEffect(() => {
    if (!selectedProject) return;
    const hasSession = sessions.some((s) => s.projectId === selectedProject.id);
    if (!hasSession) {
      const created: SessionConversation = {
        id: `session-${selectedProject.id}-${Date.now()}`,
        title: `${selectedProject.name} session`,
        projectId: selectedProject.id,
        messages: [],
      };
      setSessions((prev) => [...prev, created]);
      setActiveSessionId(created.id);
    }
  }, [selectedProject, sessions]);

  const handleStartNewConversation = () => {
    if (!selectedProject) return;
    const count = projectSessions.length + 1;
    const created: SessionConversation = {
      id: `session-${selectedProject.id}-${Date.now()}-${count}`,
      title: `${selectedProject.name} #${count}`,
      projectId: selectedProject.id,
      messages: [],
    };
    setSessions((prev) => [created, ...prev]);
    setActiveSessionId(created.id);
    setActiveTab('chat');
  };

  const handleMessagesChange = (nextMessages: ChatSessionMessage[]) => {
    if (!activeSession) return;
    const firstUserTurn = nextMessages.find((m) => m.role === 'user');
    setSessions((prev) =>
      prev.map((session) =>
        session.id === activeSession.id
          ? {
              ...session,
              title: firstUserTurn
                ? firstUserTurn.content.slice(0, 36)
                : session.title,
              messages: nextMessages,
            }
          : session,
      ),
    );
  };

  if (teamsLoading && teams.length === 0) {
    return <SkeletonList rows={4} label="Loading AI workspace..." />;
  }

  return (
    <div className={styles.page}>
      <aside className={styles.aside} aria-label="AI workspace navigation">
        <div className={styles.asideSection}>
          <div className={styles.sectionHeading}>AI Workflows</div>
          <nav className={styles.navList} aria-label="AI workflow sections">
            {(
              [
                { id: 'chat', label: 'AI Chat', icon: MessageSquare },
                { id: 'tasks', label: 'Generate Tasks', icon: CheckSquare },
                { id: 'progress', label: 'Progress Intelligence', icon: LineChart },
                { id: 'summarize', label: 'Summarize Discussions', icon: FileText },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`${styles.navBtn} ${activeTab === item.id ? styles.navBtnActive : ''}`}
                  onClick={() => setActiveTab(item.id)}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className={styles.asideSection}>
          <Select
            label="Target project"
            name="ai_project_id"
            value={selectedProjectId || ''}
            onChange={(event) => {
              const nextId = Number(event.target.value);
              setSelectedProjectId(nextId);
              const existing = sessions.find((s) => s.projectId === nextId);
              if (existing) {
                setActiveSessionId(existing.id);
              }
            }}
            disabled={projectsLoading || projects.length === 0}
          >
            {projects.length === 0 ? (
              <option value="">No projects available</option>
            ) : (
              projects.map((proj) => (
                <option key={proj.id} value={proj.id}>
                  {proj.name}
                </option>
              ))
            )}
          </Select>
        </div>

        {selectedProject && (
          <div className={styles.asideSection}>
            <div className={styles.sessionHeader}>
              <span className={styles.sectionHeading}>Session Threads</span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleStartNewConversation}
              >
                <Plus size={12} aria-hidden="true" />
                <span>New</span>
              </Button>
            </div>

            <div className={styles.sessionList}>
              {projectSessions.map((session) => (
                <button
                  key={session.id}
                  type="button"
                  className={`${styles.sessionBtn} ${activeSession?.id === session.id ? styles.sessionBtnActive : ''}`}
                  onClick={() => {
                    setActiveSessionId(session.id);
                    setActiveTab('chat');
                  }}
                >
                  <span className={styles.sessionTitle}>{session.title}</span>
                  <span className={styles.sessionMeta}>
                    {session.messages.length} message
                    {session.messages.length === 1 ? '' : 's'} · Local session
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className={styles.healthBox}>
          <div className={styles.healthRow}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 500 }}>
              <Activity size={13} aria-hidden="true" />
              <span>AI Proxy Status</span>
            </span>
            <Badge
              variant={
                healthLoading
                  ? 'neutral'
                  : health?.status === 'healthy'
                    ? 'accent'
                    : 'warning'
              }
            >
              {healthLoading ? 'Checking' : (health?.status ?? 'unavailable')}
            </Badge>
          </div>

          <span style={{ color: 'var(--text-muted)', lineHeight: 1.4 }}>
            {healthError || health?.detail || 'Checks GET /ai/health via backend.'}
          </span>

          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={healthLoading}
            onClick={() => void checkAiHealth()}
          >
            <RefreshCw size={12} aria-hidden="true" />
            <span>Check health</span>
          </Button>
        </div>
      </aside>

      <div className={styles.main}>
        <Card>
          <div className={styles.welcomeCard}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                <Bot size={20} aria-hidden="true" />
                <h1 className={styles.welcomeTitle}>AI Engineering Workspace</h1>
                {selectedProject && (
                  <Badge variant="accent">{selectedProject.name}</Badge>
                )}
              </div>
              <p className={styles.welcomeSubtitle}>
                Context-aware AI workflows proxied securely through SyncMind&apos;s backend.
                Chat transcripts are stored only for your current browser session.
              </p>
            </div>

            {selectedProject && (
              <div className={styles.welcomeActions}>
                <Link to={ROUTES.projectDetail(selectedProject.id)}>
                  <Button size="sm" variant="secondary">
                    <span>Open project</span>
                    <ExternalLink size={12} aria-hidden="true" />
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </Card>

        {projectsError && (
          <Alert variant="danger" title="Failed to load projects">
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
              <span>{projectsError}</span>
              <Button size="sm" variant="secondary" onClick={() => void loadProjects()}>
                Retry
              </Button>
            </div>
          </Alert>
        )}

        {projectsLoading && projects.length === 0 ? (
          <SkeletonList rows={4} label="Loading accessible projects..." />
        ) : teams.length === 0 ? (
          <EmptyState
            icon={<Bot size={20} />}
            title="Create a workspace team first"
            description="Projects and AI workflows are scoped inside a team workspace."
            action={
              <Button variant="primary" onClick={() => setCreateTeamOpen(true)}>
                <Plus size={14} aria-hidden="true" />
                <span>Create team</span>
              </Button>
            }
          />
        ) : !selectedProject ? (
          <EmptyState
            icon={<FolderKanban size={20} />}
            title="No projects available for AI analysis"
            description="Create a project first so the AI assistant can inspect tasks, discussions, and progress."
            action={
              <Link to={ROUTES.projects}>
                <Button variant="primary">Go to Projects</Button>
              </Link>
            }
          />
        ) : (
          <Card>
            {activeTab === 'chat' && (
              <AiChatPanel
                projectId={selectedProject.id}
                projectName={selectedProject.name}
                messages={activeSession?.messages ?? []}
                onMessagesChange={handleMessagesChange}
                onQuickActionWorkflow={(target) => setActiveTab(target)}
              />
            )}

            {activeTab === 'tasks' && (
              <AiTaskGeneratorPanel
                projectId={selectedProject.id}
                projectName={selectedProject.name}
                onTasksCreated={() => notifyDataChanged()}
              />
            )}

            {activeTab === 'progress' && (
              <AiProgressPanel
                projectId={selectedProject.id}
                projectName={selectedProject.name}
              />
            )}

            {activeTab === 'summarize' && (
              <AiSummaryPanel
                projectId={selectedProject.id}
                projectName={selectedProject.name}
              />
            )}
          </Card>
        )}
      </div>

      <CreateTeamModal open={createTeamOpen} onClose={() => setCreateTeamOpen(false)} />
    </div>
  );
}
