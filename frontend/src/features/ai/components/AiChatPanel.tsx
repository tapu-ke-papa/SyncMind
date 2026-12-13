import { Bot, FileCode2, RefreshCw, Send, Sparkles, User } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Spinner } from '../../../components/ui/Spinner';
import { Textarea } from '../../../components/ui/Textarea';
import { useToast } from '../../../hooks/useToast';
import { formatUtcDateTime } from '../../../utils/date';
import { getErrorMessage } from '../../../utils/errorParser';
import { aiService } from '../services/aiService';
import styles from './AiChatPanel.module.css';

export interface ChatSessionMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  provider?: string;
  channelId?: string;
  citations?: unknown[];
  suggestedFollowups?: string[];
}

export interface AiChatPanelProps {
  projectId: number;
  projectName: string;
  messages: ChatSessionMessage[];
  onMessagesChange: (next: ChatSessionMessage[]) => void;
  onQuickActionWorkflow?: (target: 'tasks' | 'progress' | 'summarize') => void;
}

const SUGGESTED_CHAT_PROMPTS: Array<{
  id: string;
  label: string;
  prompt?: string;
  workflowTarget?: 'tasks' | 'progress' | 'summarize';
}> = [
  {
    id: 'analyze-project',
    label: 'Analyze my project',
    prompt: 'Analyze the current status, tasks, and open priorities of this project.',
  },
  {
    id: 'generate-tasks',
    label: 'Generate development tasks',
    workflowTarget: 'tasks',
  },
  {
    id: 'summarize-progress',
    label: 'Summarize project progress',
    workflowTarget: 'progress',
  },
  {
    id: 'identify-bottlenecks',
    label: 'Identify project bottlenecks',
    prompt: 'Identify current project bottlenecks, blockers, and technical risks.',
  },
  {
    id: 'explain-architecture',
    label: 'Explain project architecture',
    prompt: 'Explain the project architecture based on its repository context and tasks.',
  },
];

interface ParsedCitation {
  text: string;
  fileRef: string | null;
}

function parseCitation(citation: unknown): ParsedCitation {
  if (typeof citation === 'string') {
    return { text: citation, fileRef: null };
  }
  if (citation && typeof citation === 'object') {
    const obj = citation as Record<string, unknown>;
    const explicitFile =
      typeof obj.file_path === 'string' && obj.file_path.trim()
        ? typeof obj.line_number === 'number'
          ? `${obj.file_path.trim()}:${obj.line_number}`
          : obj.file_path.trim()
        : null;

    if (typeof obj.source_type === 'string' && typeof obj.snippet === 'string') {
      const compact = obj.snippet.replace(/\s+/g, ' ').trim();
      const preview = compact.length > 100 ? `${compact.slice(0, 100)}...` : compact;
      const bracketMatch = compact.match(/^\[([^\]]+)\]/);
      const lineMatch = compact.match(/\b(\d+):\s/);
      const derivedRef =
        explicitFile ??
        (bracketMatch
          ? lineMatch
            ? `${bracketMatch[1]}:${lineMatch[1]}`
            : bracketMatch[1]
          : null);
      return {
        text: `${obj.source_type}: ${preview}`,
        fileRef: derivedRef,
      };
    }
    if (typeof obj.title === 'string') return { text: obj.title, fileRef: explicitFile };
    if (typeof obj.label === 'string') return { text: obj.label, fileRef: explicitFile };
    return { text: JSON.stringify(citation), fileRef: explicitFile };
  }
  return { text: String(citation), fileRef: null };
}

export function AiChatPanel({
  projectId,
  projectName,
  messages,
  onMessagesChange,
  onQuickActionWorkflow,
}: AiChatPanelProps) {
  const { showToast } = useToast();

  const [question, setQuestion] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [failedQuestion, setFailedQuestion] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncingContext, setSyncingContext] = useState(false);
  const [includeRepoContext, setIncludeRepoContext] = useState(false);
  const seqRef = useRef(0);

  useEffect(() => {
    seqRef.current += 1;
    setInputError(null);
    setSendError(null);
    setFailedQuestion(null);
    setLoading(false);
  }, [projectId]);

  const submitQuestion = async (rawQuestion: string, appendUserTurn = true) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed) {
      setInputError('Enter a question for the AI assistant.');
      return;
    }
    if (trimmed.length > 4000) {
      setInputError('Question must be at most 4000 characters.');
      return;
    }

    const seq = ++seqRef.current;
    setInputError(null);
    setSendError(null);
    setFailedQuestion(null);
    setLoading(true);

    const userMsg: ChatSessionMessage = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = appendUserTurn ? [...messages, userMsg] : messages;
    if (appendUserTurn) {
      onMessagesChange(nextHistory);
      setQuestion('');
    }

    try {
      const response = await aiService.sendChat(projectId, {
        question: trimmed,
        channel_id: 'general',
        save_to_memory: true,
        ...(includeRepoContext ? { include_repo_context: true } : {}),
      });
      if (seqRef.current !== seq) return;

      const assistantMsg: ChatSessionMessage = {
        id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'assistant',
        content: response.answer,
        timestamp: new Date().toISOString(),
        provider: response.provider,
        channelId: response.channel_id,
        citations: response.citations,
        suggestedFollowups: response.suggested_followups,
      };
      onMessagesChange([...nextHistory, assistantMsg]);
    } catch (err) {
      if (seqRef.current !== seq) return;
      const msg = getErrorMessage(err);
      setSendError(msg);
      setFailedQuestion(trimmed);
      showToast({
        variant: 'error',
        title: 'AI chat request failed',
        message: msg,
      });
    } finally {
      if (seqRef.current === seq) {
        setLoading(false);
      }
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    void submitQuestion(question, true);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!loading) {
        void submitQuestion(question, true);
      }
    }
  };

  const handleSyncContext = async () => {
    if (syncingContext) return;
    const seq = seqRef.current;
    setSyncingContext(true);
    try {
      const res = await aiService.syncContext(projectId, {
        channel_id: 'general',
        include_github_activity: true,
      });
      if (seqRef.current !== seq) return;
      showToast({
        variant: 'success',
        title: 'Project context synced',
        message: res.synced
          ? `Synced context for "${res.project_name}".`
          : `Context sync completed for "${res.project_name}".`,
      });
    } catch (err) {
      if (seqRef.current !== seq) return;
      showToast({
        variant: 'error',
        title: 'Context sync failed',
        message: getErrorMessage(err),
      });
    } finally {
      setSyncingContext(false);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.toolbar}>
        <div className={styles.scopeMeta}>
          <Badge variant="accent">Project #{projectId}</Badge>
          <span>Scoped to: {projectName}</span>
          <span>·</span>
          <span>Session transcript only</span>
          {includeRepoContext && (
            <Badge variant="accent">Repo grounding active</Badge>
          )}
        </div>

        <div className={styles.toolbarActions}>
          <label className={styles.repoToggle}>
            <input
              type="checkbox"
              checked={includeRepoContext}
              disabled={loading}
              onChange={(event) => setIncludeRepoContext(event.target.checked)}
            />
            <span>Include repo files</span>
          </label>

          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={syncingContext}
            disabled={loading}
            onClick={() => void handleSyncContext()}
          >
            <RefreshCw size={12} aria-hidden="true" />
            <span>{syncingContext ? 'Syncing context...' : 'Sync context'}</span>
          </Button>
        </div>
      </div>

      <div className={styles.suggestionsRow} role="group" aria-label="Suggested AI actions">
        {SUGGESTED_CHAT_PROMPTS.map((item) => {
          if (item.workflowTarget && !onQuickActionWorkflow) {
            return null;
          }
          return (
            <button
              key={item.id}
              type="button"
              className={styles.suggestionBtn}
              disabled={loading}
              onClick={() => {
                if (item.workflowTarget) {
                  onQuickActionWorkflow?.(item.workflowTarget);
                } else if (item.prompt) {
                  void submitQuestion(item.prompt, true);
                }
              }}
            >
              <Sparkles size={12} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className={styles.messages} role="log" aria-label={`AI chat transcript for ${projectName}`}>
        {messages.length === 0 ? (
          <div className={styles.introBox}>
            <div className={styles.introTitle}>SyncMind AI Engineering Assistant</div>
            <p className={styles.introText}>
              Ask implementation, task, blocker, or architecture questions scoped to{' '}
              <strong>{projectName}</strong>. Messages are sent through{' '}
              <code>POST /projects/{projectId}/ai/chat</code>. Conversation history lives in this
              browser session only and is not persisted across page reloads.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`${styles.messageRow} ${isUser ? styles.messageUser : styles.messageAi}`}
              >
                <div className={styles.messageHeader}>
                  {isUser ? <User size={12} aria-hidden="true" /> : <Bot size={12} aria-hidden="true" />}
                  <span>{isUser ? 'You' : 'SyncMind AI'}</span>
                  {!isUser && msg.provider && (
                    <Badge variant={msg.provider === 'mock' ? 'warning' : 'neutral'}>
                      {msg.provider === 'mock' ? 'Development Mock' : `Provider: ${msg.provider}`}
                    </Badge>
                  )}
                  <span>{formatUtcDateTime(msg.timestamp)}</span>
                </div>

                <div
                  className={`${styles.bubble} ${isUser ? styles.bubbleUser : styles.bubbleAi}`}
                >
                  <div>{msg.content}</div>

                  {!isUser && msg.citations && msg.citations.length > 0 && (
                    <ul className={styles.citationList} aria-label="Context citations">
                      {msg.citations.map((cit, idx) => {
                        const parsed = parseCitation(cit);
                        return (
                          <li key={idx} className={styles.citationItem}>
                            {parsed.fileRef && (
                              <span className={styles.citationFileRef}>
                                <FileCode2 size={11} aria-hidden="true" />
                                <code>{parsed.fileRef}</code>
                              </span>
                            )}
                            <span className={styles.citationText}>{parsed.text}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {!isUser && msg.suggestedFollowups && msg.suggestedFollowups.length > 0 && (
                    <div className={styles.metaList} aria-label="Suggested follow-ups">
                      {msg.suggestedFollowups.map((followup, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className={styles.followupBtn}
                          disabled={loading}
                          onClick={() => void submitQuestion(followup, true)}
                        >
                          {followup}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {loading && <Spinner size="sm" label="Waiting for project AI response..." />}
      </div>

      {sendError && (
        <Alert variant="danger" title="Unable to reach AI chat endpoint">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <span>{sendError}</span>
            {failedQuestion && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={loading}
                onClick={() => void submitQuestion(failedQuestion, false)}
              >
                <RefreshCw size={12} aria-hidden="true" />
                <span>Retry last message</span>
              </Button>
            )}
          </div>
        </Alert>
      )}

      <form className={styles.composer} onSubmit={handleFormSubmit} noValidate>
        <div className={styles.composerRow}>
          <div className={styles.textareaWrap}>
            <Textarea
              label={`Ask AI about ${projectName}`}
              name="ai_question"
              rows={3}
              placeholder="Ask about project architecture, blockers, tasks, or team discussions (Shift+Enter for newline, Enter to send)..."
              value={question}
              onChange={(event) => {
                setQuestion(event.target.value);
                if (inputError) setInputError(null);
              }}
              onKeyDown={handleKeyDown}
              error={inputError ?? undefined}
              disabled={loading}
            />
          </div>

          <Button type="submit" variant="primary" loading={loading}>
            <Send size={14} aria-hidden="true" />
            <span>{loading ? 'Sending...' : 'Send'}</span>
          </Button>
        </div>

        <div className={styles.composerFooter}>
          <span className={styles.sessionNotice}>
            Conversations remain in your current frontend session; reloads clear local transcript.
          </span>
        </div>
      </form>
    </div>
  );
}
