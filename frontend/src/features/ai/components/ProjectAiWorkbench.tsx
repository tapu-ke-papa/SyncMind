import { Bot, CheckSquare, FileText, LineChart, MessageSquare } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';
import { AiChatPanel, type ChatSessionMessage } from './AiChatPanel';
import { AiProgressPanel } from './AiProgressPanel';
import { AiSummaryPanel } from './AiSummaryPanel';
import { AiTaskGeneratorPanel } from './AiTaskGeneratorPanel';
import styles from './ProjectAiWorkbench.module.css';

export type ProjectAiTab = 'chat' | 'tasks' | 'progress' | 'summarize';

export interface ProjectAiWorkbenchProps {
  projectId: number;
  projectName: string;
  onTasksCreated?: () => void;
}

export function ProjectAiWorkbench({
  projectId,
  projectName,
  onTasksCreated,
}: ProjectAiWorkbenchProps) {
  const [activeTab, setActiveTab] = useState<ProjectAiTab>('chat');
  const [messagesByProject, setMessagesByProject] = useState<
    Record<number, ChatSessionMessage[]>
  >({});

  const currentMessages = messagesByProject[projectId] ?? [];

  const handleMessagesChange = (next: ChatSessionMessage[]) => {
    setMessagesByProject((prev) => ({
      ...prev,
      [projectId]: next,
    }));
  };

  return (
    <Card>
      <section className={styles.wrapper} aria-labelledby="project-ai-heading">
        <div className={styles.header}>
          <div className={styles.titleGroup}>
            <Bot size={16} aria-hidden="true" />
            <h2 id="project-ai-heading" className={styles.title}>
              AI Engineering Assistant
            </h2>
            <Badge variant="neutral">Scoped to {projectName}</Badge>
          </div>

          <div className={styles.tabGroup} role="tablist" aria-label="AI assistant workflows">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'chat'}
              className={`${styles.tabBtn} ${activeTab === 'chat' ? styles.tabBtnActive : ''}`}
              onClick={() => setActiveTab('chat')}
            >
              <MessageSquare size={12} aria-hidden="true" />
              <span>AI Chat</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'tasks'}
              className={`${styles.tabBtn} ${activeTab === 'tasks' ? styles.tabBtnActive : ''}`}
              onClick={() => setActiveTab('tasks')}
            >
              <CheckSquare size={12} aria-hidden="true" />
              <span>Generate Tasks</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'progress'}
              className={`${styles.tabBtn} ${activeTab === 'progress' ? styles.tabBtnActive : ''}`}
              onClick={() => setActiveTab('progress')}
            >
              <LineChart size={12} aria-hidden="true" />
              <span>Progress</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'summarize'}
              className={`${styles.tabBtn} ${activeTab === 'summarize' ? styles.tabBtnActive : ''}`}
              onClick={() => setActiveTab('summarize')}
            >
              <FileText size={12} aria-hidden="true" />
              <span>Summarize</span>
            </button>
          </div>
        </div>

        {activeTab === 'chat' && (
          <AiChatPanel
            projectId={projectId}
            projectName={projectName}
            messages={currentMessages}
            onMessagesChange={handleMessagesChange}
            onQuickActionWorkflow={(target) => setActiveTab(target)}
          />
        )}

        {activeTab === 'tasks' && (
          <AiTaskGeneratorPanel
            projectId={projectId}
            projectName={projectName}
            onTasksCreated={onTasksCreated}
          />
        )}

        {activeTab === 'progress' && (
          <AiProgressPanel projectId={projectId} projectName={projectName} />
        )}

        {activeTab === 'summarize' && (
          <AiSummaryPanel projectId={projectId} projectName={projectName} />
        )}
      </section>
    </Card>
  );
}
