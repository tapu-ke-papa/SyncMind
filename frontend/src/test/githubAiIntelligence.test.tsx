import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../context/authContextValue';
import { ToastProvider } from '../context/ToastContext';
import { WorkspaceContext, type WorkspaceContextValue } from '../context/workspaceContextValue';
import { aiService } from '../features/ai/services/aiService';
import { AiRepoSummaryPanel } from '../features/github/components/AiRepoSummaryPanel';
import { CommitTimeline } from '../features/github/components/CommitTimeline';
import { RepositoryInsightsPanel } from '../features/github/components/RepositoryInsightsPanel';
import { GitHubActivityPage } from '../features/github/pages/GitHubActivityPage';
import { calculateRepositoryInsights } from '../features/github/utils/githubInsights';
import { setMockAiFailure, setMockLatencyMs } from '../mocks/mockApiRouter';
import { createMockJwt, resetMockStore } from '../mocks/mockStore';
import { setMockModeOverride } from '../services/apiClient';
import { tokenStorage } from '../services/tokenStorage';
import type { AICodeChangeExplanationResponse } from '../types/api';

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
  setMockAiFailure(null);
  resetMockStore();
  tokenStorage.setToken(createMockJwt(1));
}

describe('Stage 3.2 Increment 3: AI Commit Explanations & Repository Intelligence', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setMockAiFailure(null);
    setMockLatencyMs(40);
    setMockModeOverride(false);
  });

  it('handles Explain with AI success, failure/retry, duplicate-request guard, and metadata-only vs diff basis labels', async () => {
    const user = userEvent.setup();
    enableMockSession();

    let resolvePending!: (value: AICodeChangeExplanationResponse) => void;
    const explainSpy = vi.spyOn(aiService, 'explainGitHubChanges');
    explainSpy.mockImplementationOnce(
      () =>
        new Promise<AICodeChangeExplanationResponse>((resolve) => {
          resolvePending = resolve;
        }),
    );

    render(
      <MemoryRouter>
        <ToastProvider>
          <CommitTimeline
            projectId={101}
            commits={[
              {
                sha: 'c4d5e6f7a8b9',
                message: 'feat(ai): integrate chat workbench',
                author: 'maya_fe',
                timestamp: '2026-12-12T19:15:00Z',
                files_changed: [],
                diff_summary: '',
              },
              {
                sha: 'abc999111222',
                message: 'fix(api): guard timeout handler',
                author: 'alex_be',
                timestamp: '2026-12-12T15:00:00Z',
                files_changed: ['backend/app/api.py'],
                diff_summary: 'diff --git a/api.py b/api.py\n@@ -1 +1 @@\n-old\n+new',
              },
            ]}
            repoHtmlUrl="https://github.com/syncmind/syncmind-web"
            searchQuery=""
            loading={false}
            error={null}
            hasRepoUrl
            onRetry={vi.fn()}
          />
        </ToastProvider>
      </MemoryRouter>,
    );

    const explainBtn = screen.getByRole('button', { name: 'Explain commit c4d5e6f with AI' });
    await user.click(explainBtn);
    await user.click(explainBtn);

    // Duplicate click while loading must not fire a second request
    expect(explainSpy).toHaveBeenCalledTimes(1);
    expect(explainSpy).toHaveBeenCalledWith(101, {
      commit_sha: 'c4d5e6f7a8b9',
      include_github_activity: true,
    });
    expect(screen.getByText('Metadata only')).toBeInTheDocument();
    expect(screen.getByText('Patch available')).toBeInTheDocument();

    resolvePending({
      summary: 'Adds UI wiring for project-scoped AI chat.',
      impact_by_role: { Frontend: 'Updates chat components.' },
      improvement_suggestions: ['Verify multiline keyboard shortcuts.'],
      potential_bugs_or_risks: ['No source diff was returned; inspect commit on GitHub.'],
      provider: 'gemini',
    });

    expect(
      await screen.findByText('Adds UI wiring for project-scoped AI chat.'),
    ).toBeInTheDocument();
    expect(screen.getByText('AI Generated · gemini')).toBeInTheDocument();
    expect(screen.getByText('Commit metadata only (no source diff)')).toBeInTheDocument();

    // Error & Retry on second commit
    explainSpy.mockRejectedValueOnce(new Error('AI explanation proxy failed'));
    await user.click(screen.getByRole('button', { name: 'Explain commit abc9991 with AI' }));
    const errs = await screen.findAllByText('AI explanation proxy failed');
    expect(errs.length).toBeGreaterThanOrEqual(1);

    // Retry uses real mock router response and honors diff basis
    explainSpy.mockRestore();
    await user.click(screen.getByRole('button', { name: 'Retry explanation' }));
    expect(
      await screen.findByText(/\[Development Mock AI\] Summary for SyncMind Web Client based on supplied diff patch/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Includes returned diff summary')).toBeInTheDocument();
  });

  it('calculates verifiable contributor stats and handles insufficient-data and empty states in RepositoryInsightsPanel', () => {
    const calculated = calculateRepositoryInsights([
      {
        sha: '1',
        message: 'commit one',
        author: 'maya_fe',
        timestamp: '2026-12-12T10:00:00Z',
        files_changed: [],
        diff_summary: '',
      },
      {
        sha: '2',
        message: 'commit two',
        author: 'maya_fe',
        timestamp: '2026-12-12T14:00:00Z',
        files_changed: [],
        diff_summary: '',
      },
      {
        sha: '3',
        message: 'commit three',
        author: 'alex_be',
        timestamp: '2026-12-11T10:00:00Z',
        files_changed: [],
        diff_summary: '',
      },
    ]);

    expect(calculated.totalReturned).toBe(3);
    expect(calculated.windowSpanHours).toBe(28);
    expect(calculated.contributors[0]).toMatchObject({
      author: 'maya_fe',
      commitCount: 2,
      sharePercent: 67,
    });
    expect(calculated.dailyBuckets).toEqual([
      { dateKey: '2026-12-12', count: 2 },
      { dateKey: '2026-12-11', count: 1 },
    ]);

    // Insufficient timestamped commits (< 2)
    const { rerender } = render(
      <RepositoryInsightsPanel
        repo={null}
        commits={[
          {
            sha: '1',
            message: 'solo commit',
            author: 'maya_fe',
            timestamp: '2026-12-12T10:00:00Z',
            files_changed: [],
            diff_summary: '',
          },
        ]}
        activityLimit={10}
        loading={false}
        error={null}
        hasRepoUrl
        onRetry={vi.fn()}
      />,
    );

    expect(
      screen.getByText(/Insufficient timestamped data: at least 2 commits with timestamps/i),
    ).toBeInTheDocument();

    // 0 commits returned -> insufficient commit data empty state
    rerender(
      <RepositoryInsightsPanel
        repo={null}
        commits={[]}
        activityLimit={10}
        loading={false}
        error={null}
        hasRepoUrl
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getByText('Insufficient commit data')).toBeInTheDocument();

    // Empty unlinked repository
    rerender(
      <RepositoryInsightsPanel
        repo={null}
        commits={[]}
        activityLimit={10}
        loading={false}
        error={null}
        hasRepoUrl={false}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getByText('No repository connected')).toBeInTheDocument();
  });

  it('keeps AiRepoSummaryPanel user-triggered, prevents stale updates across project switches, and separates live errors from mock mode', async () => {
    const user = userEvent.setup();
    enableMockSession();

    let resolveSlow101!: (value: AICodeChangeExplanationResponse) => void;
    const explainSpy = vi.spyOn(aiService, 'explainGitHubChanges');

    const { rerender } = render(
      <ToastProvider>
        <AiRepoSummaryPanel
          projectId={101}
          projectName="SyncMind Web Client"
          hasRepoUrl
          commitCount={3}
          pullRequestCount={2}
        />
      </ToastProvider>,
    );

    // Must not auto-fetch on mount
    expect(explainSpy).not.toHaveBeenCalled();

    explainSpy.mockImplementationOnce(
      () =>
        new Promise<AICodeChangeExplanationResponse>((resolve) => {
          resolveSlow101 = resolve;
        }),
    );

    await user.click(screen.getByRole('button', { name: 'Generate Repository Summary' }));
    expect(explainSpy).toHaveBeenCalledTimes(1);

    // Switch project while 101 summary request is still in-flight
    rerender(
      <ToastProvider>
        <AiRepoSummaryPanel
          projectId={102}
          projectName="FastAPI Core Gateway"
          hasRepoUrl
          commitCount={2}
          pullRequestCount={0}
        />
      </ToastProvider>,
    );

    // Stale 101 resolution must NOT populate 102 panel
    resolveSlow101({
      summary: 'Stale summary for project 101',
      impact_by_role: {},
      improvement_suggestions: [],
      potential_bugs_or_risks: [],
      provider: 'mock',
    });
    expect(screen.queryByText('Stale summary for project 101')).not.toBeInTheDocument();

    // Generate on project 102 via mock router
    explainSpy.mockRestore();
    await user.click(screen.getByRole('button', { name: 'Generate Repository Summary' }));
    expect(
      await screen.findByText(/\[Development Mock AI\] Summary for FastAPI Core Gateway/i),
    ).toBeInTheDocument();
    expect(screen.getByText('AI Generated (Development Mock)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Regenerate Summary' })).toBeInTheDocument();

    // Live mode separation check: network failure must throw real error without mock fallback
    setMockModeOverride(false);
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Live server offline'));
    await expect(aiService.explainGitHubChanges(102, { raw_diff: '' })).rejects.toThrow(
      /Unable to connect to the SyncMind backend/i,
    );
  });

  it('integrates calculated insights, per-commit AI explanations, and AI repository summary inside GitHubActivityPage', async () => {
    const user = userEvent.setup();
    enableMockSession();

    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthContext.Provider value={makeAuth()}>
            <WorkspaceContext.Provider value={makeWorkspace()}>
              <GitHubActivityPage />
            </WorkspaceContext.Provider>
          </AuthContext.Provider>
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Calculated')).toBeInTheDocument();
    expect(await screen.findByText(/sample size: 3 commits, limit 10/i)).toBeInTheDocument();
    expect(screen.getByText(/2 commits \(67% of sample\)/i)).toBeInTheDocument();

    // Explain one commit on timeline
    await user.click(screen.getByRole('button', { name: 'Explain commit c4d5e6f with AI' }));
    expect(
      await screen.findByLabelText('AI explanation for commit c4d5e6f'),
    ).toBeInTheDocument();

    // Generate repository summary on demand
    await user.click(screen.getByRole('button', { name: 'Generate Repository Summary' }));
    expect(
      await screen.findByLabelText('AI generated repository summary'),
    ).toBeInTheDocument();
  });

  it('displays expandable diff previews, file counts, binary/redacted metadata-only classification, and guards CommitTimeline across project switches', async () => {
    const user = userEvent.setup();
    enableMockSession();

    const longFiles = Array.from({ length: 8 }, (_, idx) => `src/module_${idx + 1}.ts`);
    const binaryDiffNotice =
      'File: .env [modified, +1/-0]\n[patch redacted: sensitive file path]\n\nFile: assets/logo.png [added, +0/-0]\n[binary file or patch omitted by GitHub]';
    const patchCommitText =
      'File: src/app.ts [modified, +2/-1]\n@@ -1,3 +1,4 @@\n-const v = 1;\n+const v = 2;\n+export { v };';

    let resolveSlow!: (value: AICodeChangeExplanationResponse) => void;
    const explainSpy = vi.spyOn(aiService, 'explainGitHubChanges');

    const { rerender } = render(
      <MemoryRouter>
        <ToastProvider>
          <CommitTimeline
            projectId={101}
            commits={[
              {
                sha: '1111aaaa9999',
                message: 'feat: add v2 constant',
                author: 'maya_fe',
                timestamp: '2026-12-12T18:00:00Z',
                files_changed: longFiles,
                diff_summary: patchCommitText,
              },
              {
                sha: '2222bbbb8888',
                message: 'chore: binary asset and env cleanup',
                author: 'alex_be',
                timestamp: '2026-12-12T17:00:00Z',
                files_changed: ['.env', 'assets/logo.png'],
                diff_summary: binaryDiffNotice,
              },
            ]}
            repoHtmlUrl="https://github.com/syncmind/syncmind-web"
            searchQuery=""
            loading={false}
            error={null}
            hasRepoUrl
            onRetry={vi.fn()}
          />
        </ToastProvider>
      </MemoryRouter>,
    );

    // File overflow badge (+2 more when 8 files exist)
    expect(screen.getByText('+2 more')).toBeInTheDocument();
    // Actual patch vs binary/redacted metadata distinction
    expect(screen.getByText('Patch available')).toBeInTheDocument();
    expect(screen.getByText('Metadata only')).toBeInTheDocument();

    // Expandable diff preview toggle
    const viewDiffBtn = screen.getByRole('button', {
      name: 'View diff summary for commit 1111aaa',
    });
    expect(
      screen.queryByLabelText('Diff summary for commit 1111aaa'),
    ).not.toBeInTheDocument();
    await user.click(viewDiffBtn);
    const preview = screen.getByLabelText('Diff summary for commit 1111aaa');
    expect(preview).toHaveTextContent('+const v = 2;');
    await user.click(
      screen.getByRole('button', { name: 'Hide diff summary for commit 1111aaa' }),
    );
    expect(
      screen.queryByLabelText('Diff summary for commit 1111aaa'),
    ).not.toBeInTheDocument();

    // Binary/redacted commit must still be marked metadata-only when explained
    await user.click(screen.getByRole('button', { name: 'Explain commit 2222bbb with AI' }));
    expect(await screen.findByText('Commit metadata only (no source diff)')).toBeInTheDocument();
    expect(
      screen.getByText(/based on commit metadata only \(no source-code diff available\)/i),
    ).toBeInTheDocument();

    // Project-switch stale response guard on CommitTimeline
    explainSpy.mockImplementationOnce(
      () =>
        new Promise<AICodeChangeExplanationResponse>((resolve) => {
          resolveSlow = resolve;
        }),
    );
    await user.click(screen.getByRole('button', { name: 'Explain commit 1111aaa with AI' }));

    rerender(
      <MemoryRouter>
        <ToastProvider>
          <CommitTimeline
            projectId={102}
            commits={[
              {
                sha: '1111aaaa9999',
                message: 'feat: add v2 constant',
                author: 'maya_fe',
                timestamp: '2026-12-12T18:00:00Z',
                files_changed: longFiles,
                diff_summary: patchCommitText,
              },
            ]}
            repoHtmlUrl="https://github.com/syncmind/syncmind-web"
            searchQuery=""
            loading={false}
            error={null}
            hasRepoUrl
            onRetry={vi.fn()}
          />
        </ToastProvider>
      </MemoryRouter>,
    );

    resolveSlow({
      summary: 'Stale commit 101 explanation',
      impact_by_role: {},
      improvement_suggestions: [],
      potential_bugs_or_risks: [],
      provider: 'mock',
    });
    expect(screen.queryByText('Stale commit 101 explanation')).not.toBeInTheDocument();
  });

  it('tracks patch coverage in RepositoryInsightsPanel for Increment 4 diff-enriched commits', () => {
    render(
      <RepositoryInsightsPanel
        repo={null}
        commits={[
          {
            sha: '1',
            message: 'feat: patch one',
            author: 'maya_fe',
            timestamp: '2026-12-12T10:00:00Z',
            files_changed: ['src/a.ts'],
            diff_summary: 'File: src/a.ts [modified, +1/-0]\n@@ -1 +1 @@\n+x',
          },
          {
            sha: '2',
            message: 'chore: binary two',
            author: 'alex_be',
            timestamp: '2026-12-12T12:00:00Z',
            files_changed: ['logo.png'],
            diff_summary: 'File: logo.png [added, +0/-0]\n[binary file or patch omitted by GitHub]',
          },
        ]}
        activityLimit={10}
        loading={false}
        error={null}
        hasRepoUrl
        onRetry={vi.fn()}
      />,
    );

    expect(
      screen.getByText(/Patch coverage: 1\/2 commit\(s\) include source diffs/i),
    ).toBeInTheDocument();
  });
});
