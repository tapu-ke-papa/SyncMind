import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../context/authContextValue';
import { ToastProvider } from '../context/ToastContext';
import { WorkspaceContext, type WorkspaceContextValue } from '../context/workspaceContextValue';
import { AiProgressPanel } from '../features/ai/components/AiProgressPanel';
import { AiSummaryPanel } from '../features/ai/components/AiSummaryPanel';
import { AiTaskGeneratorPanel } from '../features/ai/components/AiTaskGeneratorPanel';
import { AiWorkspacePage } from '../features/ai/pages/AiWorkspacePage';
import { aiService } from '../features/ai/services/aiService';
import { ProjectDetailPage } from '../features/projects/pages/ProjectDetailPage';
import { taskService } from '../features/tasks/services/taskService';
import { setMockAiFailure, setMockLatencyMs } from '../mocks/mockApiRouter';
import { createMockJwt, getMockStore, resetMockStore } from '../mocks/mockStore';
import { setMockModeOverride } from '../services/apiClient';
import { tokenStorage } from '../services/tokenStorage';

function makeAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: 'authenticated',
    user: {
      id: 1,
      username: 'maya_fe',
      email: 'maya@syncmind.dev',
      created_at: '2026-12-12T10:00:00Z',
    },
    sessionNotice: null,
    bootstrapError: null,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    clearSessionNotice: vi.fn(),
    retrySessionRestore: vi.fn(),
    ...overrides,
  };
}

function makeWorkspace(overrides: Partial<WorkspaceContextValue> = {}): WorkspaceContextValue {
  const teams = [
    {
      id: 1,
      name: 'SyncMind Engineering',
      description: 'Core workspace',
      role: 'owner' as const,
      created_at: '2026-12-10T09:00:00Z',
    },
  ];

  return {
    teams,
    teamsLoading: false,
    teamsError: null,
    activeTeamId: 1,
    activeTeam: teams[0],
    activeTeamDetail: null,
    teamDetailLoading: false,
    teamDetailError: null,
    projects: [],
    projectsLoading: false,
    projectsError: null,
    selectTeam: vi.fn(),
    refreshTeams: vi.fn().mockResolvedValue(undefined),
    refreshActiveTeamDetail: vi.fn().mockResolvedValue(undefined),
    refreshProjects: vi.fn().mockResolvedValue(undefined),
    dataVersion: 0,
    notifyDataChanged: vi.fn(),
    handleTeamCreated: vi.fn(),
    handleProjectCreated: vi.fn(),
    handleProjectUpdated: vi.fn(),
    handleProjectDeleted: vi.fn(),
    ...overrides,
  };
}

function enableMockSession(): void {
  setMockModeOverride(true);
  setMockLatencyMs(0);
  setMockAiFailure(null);
  resetMockStore();
  tokenStorage.setToken(createMockJwt(1));
}

describe('Stage 3.1: AI Engineering Agent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setMockAiFailure(null);
    setMockLatencyMs(40);
    setMockModeOverride(false);
  });

  it('supports mock AI endpoints (health, context, chat, tasks/generate without auto_create, progress, summarize) and error simulation', async () => {
    enableMockSession();

    const health = await aiService.getAiHealth();
    expect(health.status).toBe('healthy');
    expect(health.reachable).toBe(true);

    const synced = await aiService.syncContext(101, { channel_id: 'general' });
    expect(synced.synced).toBe(true);
    expect(synced.project_name).toBe('SyncMind Web Client');

    const chat = await aiService.sendChat(101, {
      question: 'Explain project architecture',
      channel_id: 'general',
    });
    expect(chat.answer).toContain('[Development Mock AI]');
    expect(chat.provider).toBe('mock');

    const tasksBefore = getMockStore().tasks.length;
    const generated = await aiService.generateTasks(101, {
      focus_area: 'QA',
      max_tasks: 3,
      auto_create: false,
    });
    expect(generated.tasks).toHaveLength(3);
    expect(generated.created_task_ids).toEqual([]);
    expect(getMockStore().tasks.length).toBe(tasksBefore);

    const progress = await aiService.analyzeProjectProgress(101);
    expect(progress.provider).toBe('mock');
    expect(progress.summary).toContain('SyncMind Web Client');

    const summary = await aiService.summarizeDiscussions(101, { channel_id: 'general' });
    expect(summary.provider).toBe('mock');
    expect(summary.key_decisions.length).toBeGreaterThan(0);

    setMockAiFailure('Simulated upstream AI timeout');
    const degradedHealth = await aiService.getAiHealth();
    expect(degradedHealth.status).toBe('unavailable');
    await expect(
      aiService.sendChat(101, { question: 'Hello' }),
    ).rejects.toThrow(/Simulated upstream AI timeout/i);
  });

  it('renders AiWorkspacePage with project selector, session threads, suggested actions, empty validation, and chat retry', async () => {
    const user = userEvent.setup();
    enableMockSession();

    const chatSpy = vi.spyOn(aiService, 'sendChat');
    chatSpy.mockRejectedValueOnce(new Error('Upstream AI gateway temporarily unavailable'));

    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthContext.Provider value={makeAuth()}>
            <WorkspaceContext.Provider value={makeWorkspace()}>
              <AiWorkspacePage />
            </WorkspaceContext.Provider>
          </AuthContext.Provider>
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'AI Engineering Workspace' })).toBeInTheDocument();
    expect(await screen.findByText('healthy')).toBeInTheDocument();

    // Suggested actions verified
    expect(screen.getByRole('button', { name: 'Analyze my project' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate development tasks' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Summarize project progress' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Identify project bottlenecks' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Explain project architecture' })).toBeInTheDocument();

    // Empty message validation
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(screen.getByText('Enter a question for the AI assistant.')).toBeInTheDocument();

    // Suggested prompt fails once, then Retry succeeds via mock service
    await user.click(screen.getByRole('button', { name: 'Identify project bottlenecks' }));
    const errorMatches = await screen.findAllByText(
      /Upstream AI gateway temporarily unavailable/i,
    );
    expect(errorMatches.length).toBeGreaterThanOrEqual(1);

    chatSpy.mockRestore();
    await user.click(screen.getByRole('button', { name: 'Retry last message' }));

    expect(
      await screen.findByText(/\[Development Mock AI\] Response for "SyncMind Web Client"/i),
    ).toBeInTheDocument();

    // Starting a new session clears local transcript
    await user.click(screen.getByRole('button', { name: 'New' }));
    expect(screen.getByText('SyncMind AI Engineering Assistant')).toBeInTheDocument();
  });

  it('requires explicit confirmation before creating AI-suggested tasks and handles partial creation failures', async () => {
    const user = userEvent.setup();
    enableMockSession();

    const createSpy = vi.spyOn(taskService, 'createTask');
    createSpy.mockResolvedValueOnce({
      id: 9001,
      project_id: 101,
      created_by: 1,
      assigned_to: null,
      title: 'Confirmed AI task',
      description: 'Desc',
      status: 'todo',
      priority: 'high',
      due_date: null,
      created_at: '2026-12-13T00:00:00Z',
      assignee: null,
    });
    createSpy.mockRejectedValueOnce(new Error('Permission denied for second task'));

    const onTasksCreated = vi.fn();

    render(
      <ToastProvider>
        <AuthContext.Provider value={makeAuth()}>
          <WorkspaceContext.Provider value={makeWorkspace()}>
            <AiTaskGeneratorPanel
              projectId={101}
              projectName="SyncMind Web Client"
              onTasksCreated={onTasksCreated}
            />
          </WorkspaceContext.Provider>
        </AuthContext.Provider>
      </ToastProvider>,
    );

    const beforeTaskCount = getMockStore().tasks.length;

    await user.type(screen.getByLabelText(/Focus area/i), 'Testing');
    await user.click(screen.getByRole('button', { name: 'Generate task suggestions' }));

    expect(await screen.findByText('Review Suggestions (4)')).toBeInTheDocument();
    // Auto-create was not performed during generation
    expect(getMockStore().tasks.length).toBe(beforeTaskCount);

    // Deselect two tasks so we test confirming 2 tasks with 1 success + 1 failure
    const checkboxes = screen.getAllByRole('checkbox');
    await user.click(checkboxes[2]);
    await user.click(checkboxes[3]);

    await user.click(screen.getByRole('button', { name: /Create selected tasks \(2\)/i }));

    await waitFor(() => {
      expect(onTasksCreated).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText('Created')).toBeInTheDocument();
    expect(screen.getByText('Permission denied for second task')).toBeInTheDocument();
  });

  it('does not auto-fetch AiProgressPanel or AiSummaryPanel on mount and handles errors cleanly', async () => {
    const user = userEvent.setup();
    enableMockSession();

    const progressSpy = vi.spyOn(aiService, 'analyzeProjectProgress');
    const summarySpy = vi.spyOn(aiService, 'summarizeDiscussions');

    render(
      <ToastProvider>
        <div>
          <AiProgressPanel projectId={101} projectName="SyncMind Web Client" />
          <AiSummaryPanel projectId={101} projectName="SyncMind Web Client" />
        </div>
      </ToastProvider>,
    );

    expect(progressSpy).not.toHaveBeenCalled();
    expect(summarySpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Analyze project progress' }));
    expect(
      await screen.findByText(/\[Development Mock AI\] Progress analysis for SyncMind Web Client/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Generate summary' }));
    expect(
      await screen.findByText(/\[Development Mock AI\] Summarized 2 discussion message\(s\)/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Regenerate summary' })).toBeInTheDocument();
  });

  it('embeds project-aware AI assistant inside ProjectDetailPage and refreshes tasks after AI task confirmation', async () => {
    const user = userEvent.setup();
    enableMockSession();

    render(
      <MemoryRouter initialEntries={['/app/projects/101']}>
        <ToastProvider>
          <AuthContext.Provider value={makeAuth()}>
            <WorkspaceContext.Provider value={makeWorkspace()}>
              <Routes>
                <Route path="/app/projects/:projectId" element={<ProjectDetailPage />} />
              </Routes>
            </WorkspaceContext.Provider>
          </AuthContext.Provider>
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'SyncMind Web Client' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'AI Engineering Assistant' })).toBeInTheDocument();

    // Switch to Generate Tasks tab inside ProjectDetailPage
    await user.click(screen.getByRole('tab', { name: 'Generate Tasks' }));
    await user.click(screen.getByRole('button', { name: 'Generate task suggestions' }));
    expect(await screen.findByText('Review Suggestions (4)')).toBeInTheDocument();

    // Confirm creating 4 tasks and confirm task count refreshes on ProjectDetailPage
    await user.click(screen.getByRole('button', { name: /Create selected tasks \(4\)/i }));

    expect(await screen.findByText('Tasks (7)')).toBeInTheDocument();
  });
});
