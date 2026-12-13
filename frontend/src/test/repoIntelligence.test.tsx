import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FeaturePlaceholderPage } from '../components/common/FeaturePlaceholderPage';
import { ROUTES } from '../constants/routes';
import { AuthContext, type AuthContextValue } from '../context/authContextValue';
import { ToastProvider } from '../context/ToastContext';
import { WorkspaceContext, type WorkspaceContextValue } from '../context/workspaceContextValue';
import { AiChatPanel, type ChatSessionMessage } from '../features/ai/components/AiChatPanel';
import { AiProgressPanel } from '../features/ai/components/AiProgressPanel';
import { aiService } from '../features/ai/services/aiService';
import { CodebaseIntelligencePanel } from '../features/github/components/CodebaseIntelligencePanel';
import { GitHubActivityPage } from '../features/github/pages/GitHubActivityPage';
import { setMockAiFailure, setMockGitHubError, setMockLatencyMs } from '../mocks/mockApiRouter';
import { MOCK_GITHUB_REPO_TREES } from '../mocks/mockSeedData';
import { createMockJwt, resetMockStore } from '../mocks/mockStore';
import { setMockModeOverride } from '../services/apiClient';
import { tokenStorage } from '../services/tokenStorage';
import type { AIRepositoryAnalysisResponse } from '../types/api';
import { parseApiErrorPayload } from '../utils/errorParser';

function makeAuth(): AuthContextValue {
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
  };
}

function makeWorkspace(): WorkspaceContextValue {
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
  };
}

function enableMockSession(): void {
  setMockModeOverride(true);
  setMockLatencyMs(0);
  setMockGitHubError(null);
  setMockAiFailure(null);
  resetMockStore();
  tokenStorage.setToken(createMockJwt(1));
}

describe('Increment 5: AI-Powered Repository Intelligence', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setMockGitHubError(null);
    setMockAiFailure(null);
    setMockLatencyMs(40);
    setMockModeOverride(false);
  });

  it('opens Codebase Intelligence via ?tab=codebase, displays deterministic health indicators, filters tree, inspects sanitized & redacted files, and runs user-triggered analysis with focus paths', async () => {
    const user = userEvent.setup();
    enableMockSession();

    const analyzeSpy = vi.spyOn(aiService, 'analyzeRepository');

    render(
      <MemoryRouter initialEntries={[`${ROUTES.github}?tab=codebase`]}>
        <ToastProvider>
          <AuthContext.Provider value={makeAuth()}>
            <WorkspaceContext.Provider value={makeWorkspace()}>
              <GitHubActivityPage />
            </WorkspaceContext.Provider>
          </AuthContext.Provider>
        </ToastProvider>
      </MemoryRouter>,
    );

    // Deterministic health indicators load without arbitrary quality score
    expect(
      await screen.findByText('Verifiable Checks · No Arbitrary Score'),
    ).toBeInTheDocument();
    expect(await screen.findByText(/1 flagged/i)).toBeInTheDocument();

    // Never auto-triggers AI codebase analysis on mount
    expect(analyzeSpy).not.toHaveBeenCalled();

    // Tree loaded & sensitive .env cannot be chosen as focus path
    const envCheckbox = screen.getByLabelText('Select .env as AI focus path');
    expect(envCheckbox).toBeDisabled();

    // Inspect non-sensitive file and sensitive file safely
    await user.click(screen.getByRole('button', { name: 'Inspect package.json' }));
    const preview = await screen.findByLabelText('File preview for package.json');
    expect(preview).toHaveTextContent('react-router-dom');

    await user.click(screen.getByRole('button', { name: 'Inspect .env' }));
    const envPreview = await screen.findByLabelText('File preview for .env');
    expect(envPreview).toHaveTextContent(/Content redacted: sensitive file path/i);

    // Select focus path and run user-triggered AI analysis
    await user.click(screen.getByLabelText('Select frontend/src/app/router.tsx as AI focus path'));
    expect(screen.getByText(/Focus paths \(1\/10\):/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Analyze Codebase with AI' }));

    await waitFor(() => {
      expect(analyzeSpy).toHaveBeenCalledWith(101, {
        focus_paths: ['frontend/src/app/router.tsx'],
        include_file_contents: true,
        refresh_cache: false,
      });
    });

    const report = await screen.findByLabelText('Repository codebase analysis report');
    expect(report).toHaveTextContent(/Analyzed 5 of 14 files/i);
    expect(report).toHaveTextContent('Deterministic Check');
    expect(report).toHaveTextContent('AI Assessment');
    expect(report).toHaveTextContent('frontend/src/app/router.tsx:1');
  });

  it('guards CodebaseIntelligencePanel against stale project switches and preserves live-mode error separation', async () => {
    const user = userEvent.setup();
    enableMockSession();

    let resolveSlow!: (value: AIRepositoryAnalysisResponse) => void;
    const analyzeSpy = vi.spyOn(aiService, 'analyzeRepository').mockImplementationOnce(
      () =>
        new Promise<AIRepositoryAnalysisResponse>((resolve) => {
          resolveSlow = resolve;
        }),
    );

    const { rerender } = render(
      <ToastProvider>
        <CodebaseIntelligencePanel
          projectId={101}
          projectName="SyncMind Web Client"
          hasRepoUrl
          tree={MOCK_GITHUB_REPO_TREES[101]}
          treeLoading={false}
          treeError={null}
          onRefreshTree={vi.fn()}
        />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Analyze Codebase with AI' }));
    expect(analyzeSpy).toHaveBeenCalledTimes(1);

    // Switch to project 102 while 101 analysis is still in flight
    rerender(
      <ToastProvider>
        <CodebaseIntelligencePanel
          projectId={102}
          projectName="FastAPI Core Gateway"
          hasRepoUrl
          tree={MOCK_GITHUB_REPO_TREES[102]}
          treeLoading={false}
          treeError={null}
          onRefreshTree={vi.fn()}
        />
      </ToastProvider>,
    );

    resolveSlow({
      project_id: 'proj-101',
      repo_name: 'syncmind/syncmind-web',
      branch: 'main',
      head_sha: 'aaaa',
      analysis_scope: {
        total_tree_files: 14,
        analyzed_files_count: 5,
        sampled_files: ['README.md'],
        truncated: false,
        cached: false,
      },
      architecture_summary: 'Stale architecture summary for 101',
      detected_stack: [],
      component_responsibilities: [],
      module_relationships: [],
      external_dependencies: [],
      code_quality_insights: [],
      security_findings: [],
      health_indicators: {
        has_readme: true,
        has_tests: true,
        has_ci_config: true,
        has_manifest: true,
        has_env_example: true,
        sensitive_paths_count: 0,
        static_secret_hits: 0,
      },
      provider: 'mock',
    });

    expect(screen.queryByText('Stale architecture summary for 101')).not.toBeInTheDocument();

    // Live-mode failure must never fall back to mock data
    setMockModeOverride(false);
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Backend down'));
    await expect(aiService.analyzeRepository(102, { focus_paths: [] })).rejects.toThrow(
      /Unable to connect to the SyncMind backend/i,
    );
  });

  it('supports repo-grounded Q&A toggle in AiChatPanel and Knowledge Base shortcut navigation', async () => {
    const user = userEvent.setup();
    enableMockSession();

    const chatSpy = vi.spyOn(aiService, 'sendChat');

    function ControlledChat() {
      const [messages, setMessages] = useState<ChatSessionMessage[]>([]);
      return (
        <AiChatPanel
          projectId={101}
          projectName="SyncMind Web Client"
          messages={messages}
          onMessagesChange={setMessages}
        />
      );
    }

    render(
      <MemoryRouter initialEntries={[ROUTES.knowledge]}>
        <ToastProvider>
          <Routes>
            <Route
              path={ROUTES.knowledge}
              element={
                <FeaturePlaceholderPage
                  title="Knowledge Base"
                  stageLabel="Backend Contract Missing"
                  description="Shortcut test"
                  availableEndpoints={[]}
                  shortcutAction={{
                    label: 'Open Codebase Intelligence',
                    to: `${ROUTES.github}?tab=codebase`,
                  }}
                />
              }
            />
            <Route path={ROUTES.github} element={<ControlledChat />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('link', { name: 'Open Codebase Intelligence' }));

    const repoToggle = await screen.findByLabelText('Include repo files');
    await user.click(repoToggle);
    await user.type(
      screen.getByLabelText('Ask AI about SyncMind Web Client'),
      'Where are routes defined?',
    );
    await user.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => {
      expect(chatSpy).toHaveBeenCalledWith(101, {
        question: 'Where are routes defined?',
        channel_id: 'general',
        save_to_memory: true,
        include_repo_context: true,
      });
    });

    const repoCitations = await screen.findAllByText(/repo_file:/i);
    expect(repoCitations.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Repo grounding active')).toBeInTheDocument();
    expect(screen.getByText('README.md:1')).toBeInTheDocument();
  });

  it('supports tree filter empty-state clear, focus chip Clear all, treeError health fallback, and graceful outage messages', async () => {
    const user = userEvent.setup();
    enableMockSession();

    const retryMock = vi.fn();
    const { rerender } = render(
      <ToastProvider>
        <CodebaseIntelligencePanel
          projectId={101}
          projectName="SyncMind Web Client"
          hasRepoUrl
          tree={null}
          treeLoading={false}
          treeError="Service unavailable (HTTP 503). PostgreSQL is offline."
          onRefreshTree={retryMock}
        />
      </ToastProvider>,
    );

    expect(screen.getByText('Health indicators unavailable')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(retryMock).toHaveBeenCalledTimes(1);

    rerender(
      <ToastProvider>
        <CodebaseIntelligencePanel
          projectId={101}
          projectName="SyncMind Web Client"
          hasRepoUrl
          tree={MOCK_GITHUB_REPO_TREES[101]}
          treeLoading={false}
          treeError={null}
          onRefreshTree={retryMock}
        />
      </ToastProvider>,
    );

    const filterInput = screen.getByLabelText('Filter repository files');
    await user.type(filterInput, 'nonexistent_xyz_path');
    expect(screen.getByText(/No repository files match/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filter' }));
    expect(screen.getByRole('button', { name: 'Inspect .env' })).toBeInTheDocument();

    await user.click(screen.getByLabelText('Select frontend/src/app/router.tsx as AI focus path'));
    expect(screen.getByText(/Focus paths \(1\/10\):/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.queryByText(/Focus paths/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Inspect .env' }));
    const envPreview = await screen.findByLabelText('File preview for .env');
    expect(envPreview).toHaveTextContent(/Sensitive path or credential literals scrubbed server-side/i);

    // HTTP outage defaults
    expect(parseApiErrorPayload(503, null).message).toMatch(/PostgreSQL/i);
    expect(parseApiErrorPayload(502, null).message).toMatch(/GitHub or the AI microservice/i);
    expect(parseApiErrorPayload(504, null).message).toMatch(/Gateway timeout/i);
    expect(parseApiErrorPayload(429, null).message).toMatch(/Rate limit exceeded/i);
  });

  it('clears stale AI progress report when switching target projectId', async () => {
    const user = userEvent.setup();
    enableMockSession();

    const { rerender } = render(
      <ToastProvider>
        <AiProgressPanel projectId={101} projectName="SyncMind Web Client" />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Analyze project progress' }));
    expect(await screen.findByText(/Progress analysis for SyncMind Web Client/i)).toBeInTheDocument();

    rerender(
      <ToastProvider>
        <AiProgressPanel projectId={102} projectName="FastAPI Core Gateway" />
      </ToastProvider>,
    );

    expect(screen.queryByText(/Progress analysis for SyncMind Web Client/i)).not.toBeInTheDocument();
    expect(screen.getByText('No progress report generated yet')).toBeInTheDocument();
  });
});
