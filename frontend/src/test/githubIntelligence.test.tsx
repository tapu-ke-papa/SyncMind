import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../context/authContextValue';
import { ToastProvider } from '../context/ToastContext';
import { WorkspaceContext, type WorkspaceContextValue } from '../context/workspaceContextValue';
import { CommitTimeline } from '../features/github/components/CommitTimeline';
import { PullRequestsAndIssues } from '../features/github/components/PullRequestsAndIssues';
import { GitHubActivityPage } from '../features/github/pages/GitHubActivityPage';
import { githubService } from '../features/github/services/githubService';
import { ProjectGitHubSection } from '../features/projects/components/ProjectGitHubSection';
import { ProjectDetailPage } from '../features/projects/pages/ProjectDetailPage';
import { setMockGitHubError, setMockLatencyMs } from '../mocks/mockApiRouter';
import { createMockJwt, resetMockStore } from '../mocks/mockStore';
import { setMockModeOverride } from '../services/apiClient';
import { tokenStorage } from '../services/tokenStorage';
import type { GitHubActivityResponse, GitHubRepositoryResponse } from '../types/api';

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
  resetMockStore();
  tokenStorage.setToken(createMockJwt(1));
}

describe('Stage 3.2 Increment 2: Repository Metadata & Commit Activity Integration', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setMockGitHubError(null);
    setMockLatencyMs(40);
    setMockModeOverride(false);
  });

  it('displays repository metadata, safe external links, empty state, and error retry on ProjectGitHubSection', async () => {
    const user = userEvent.setup();
    enableMockSession();

    const onEditRepo = vi.fn();
    const { rerender } = render(
      <MemoryRouter>
        <ProjectGitHubSection
          projectId={103}
          githubRepoUrl={null}
          isOwner
          onEditRepository={onEditRepo}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('No GitHub repository linked')).toBeInTheDocument();
    expect(screen.getByText('Not linked')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Attach repository URL' }));
    expect(onEditRepo).toHaveBeenCalledTimes(1);

    setMockGitHubError('GitHub API rate limit exceeded.');
    rerender(
      <MemoryRouter>
        <ProjectGitHubSection
          projectId={101}
          githubRepoUrl="https://github.com/syncmind/syncmind-web"
          isOwner
        />
      </MemoryRouter>,
    );

    expect(await screen.findByText('GitHub repository metadata unavailable')).toBeInTheDocument();
    expect(screen.getByText('GitHub API rate limit exceeded.')).toBeInTheDocument();

    setMockGitHubError(null);
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('syncmind/syncmind-web')).toBeInTheDocument();
    expect(screen.getByText('Connected')).toBeInTheDocument();
    expect(screen.getByText('syncmind')).toBeInTheDocument();
    expect(screen.getByText('main')).toBeInTheDocument();
    expect(screen.getByText(/24 stars · 4 open issues/i)).toBeInTheDocument();

    const link = screen.getByRole('link', { name: /Open repository/i });
    expect(link).toHaveAttribute('href', 'https://github.com/syncmind/syncmind-web');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('renders chronological CommitTimeline with timestamps, commit links, search filter, and PullRequestsAndIssues', () => {
    render(
      <MemoryRouter>
        <div>
          <CommitTimeline
            commits={[
              {
                sha: 'old111222333',
                message: 'chore: older commit',
                author: 'alex_be',
                timestamp: '2026-12-10T08:00:00Z',
                files_changed: [],
                diff_summary: '',
              },
              {
                sha: 'new999888777',
                message: 'feat: latest commit message',
                author: 'maya_fe',
                timestamp: null,
                files_changed: ['src/App.tsx'],
                diff_summary: '',
              },
              {
                sha: 'mid444555666',
                message: 'fix: newest stamped commit',
                author: 'sara_ai',
                timestamp: '2026-12-12T18:30:00Z',
                files_changed: [],
                diff_summary: '',
              },
            ]}
            repoHtmlUrl="https://github.com/syncmind/syncmind-web"
            searchQuery=""
            loading={false}
            error={null}
            hasRepoUrl
            onRetry={vi.fn()}
          />
          <PullRequestsAndIssues
            pullRequests={[
              {
                number: 22,
                title: 'Add GitHub timeline',
                author: 'maya_fe',
                state: 'open',
                description: 'Timeline PR details',
                files_changed: [],
                diff_summary: '',
              },
            ]}
            issues={[
              {
                number: 8,
                title: 'Track rate limit headers',
                state: 'open',
                labels: ['enhancement'],
                body: 'Surface 429 retry info cleanly.',
              },
            ]}
            repoHtmlUrl="https://github.com/syncmind/syncmind-web"
            loading={false}
            error={null}
            hasRepoUrl
            onRetry={vi.fn()}
          />
        </div>
      </MemoryRouter>,
    );

    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('fix: newest stamped commit');
    expect(items[1]).toHaveTextContent('chore: older commit');
    expect(items[2]).toHaveTextContent('feat: latest commit message');
    expect(items[2]).toHaveTextContent('Timestamp unavailable');

    const commitLink = screen.getByRole('link', { name: 'Open commit mid4445 on GitHub' });
    expect(commitLink).toHaveAttribute(
      'href',
      'https://github.com/syncmind/syncmind-web/commit/mid444555666',
    );
    expect(screen.getByText('src/App.tsx')).toBeInTheDocument();

    expect(screen.getByText('#22 Add GitHub timeline')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open PR #22' })).toHaveAttribute(
      'href',
      'https://github.com/syncmind/syncmind-web/pull/22',
    );
    expect(screen.getByText('#8 Track rate limit headers')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open issue #8' })).toHaveAttribute(
      'href',
      'https://github.com/syncmind/syncmind-web/issues/8',
    );
  });

  it('supports project switching, activity limit selection, commit search, refresh, and empty PR/issue states in GitHubActivityPage', async () => {
    const user = userEvent.setup();
    enableMockSession();

    const activitySpy = vi.spyOn(githubService, 'getProjectGitHubActivity');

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

    expect(await screen.findByRole('heading', { name: 'GitHub Intelligence' })).toBeInTheDocument();
    expect(await screen.findByText('syncmind/syncmind-web')).toBeInTheDocument();
    const timeline = screen.getByRole('list', { name: 'Commit activity timeline' });
    expect(
      within(timeline).getByText(/feat\(ai\): integrate project-scoped AI chat/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Pull Requests (2)')).toBeInTheDocument();
    expect(screen.getByText('Issues (2)')).toBeInTheDocument();

    // Commit search filter
    const searchInput = screen.getByLabelText('Filter commits');
    await user.type(searchInput, 'sara_ai');
    const filteredTimeline = screen.getByRole('list', { name: 'Commit activity timeline' });
    expect(
      within(filteredTimeline).getByText(/fix\(ui\): constrain modal viewport height/i),
    ).toBeInTheDocument();
    expect(
      within(filteredTimeline).queryByText(/feat\(ai\): integrate project-scoped AI chat/i),
    ).not.toBeInTheDocument();

    await user.clear(searchInput);

    // Activity limit selection sends updated limit query param
    await user.selectOptions(screen.getByLabelText('Activity limit'), '5');
    await waitFor(() => {
      expect(activitySpy).toHaveBeenCalledWith(101, 5);
    });

    // Refresh re-fetches active project GitHub endpoints
    const callsBeforeRefresh = activitySpy.mock.calls.length;
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => {
      expect(activitySpy.mock.calls.length).toBeGreaterThan(callsBeforeRefresh);
    });

    // Switch to project 102 (has commits, empty PRs/issues)
    await user.selectOptions(screen.getByLabelText('Project'), '102');
    expect(await screen.findByText('syncmind/syncmind-backend')).toBeInTheDocument();
    const backendTimeline = screen.getByRole('list', { name: 'Commit activity timeline' });
    expect(
      within(backendTimeline).getByText(/feat\(github\): add public REST metadata and activity proxy/i),
    ).toBeInTheDocument();
    expect(screen.getByText('No pull requests returned')).toBeInTheDocument();
    expect(screen.getByText('No issues returned')).toBeInTheDocument();

    // Switch to project 103 (no repository URL configured)
    await user.selectOptions(screen.getByLabelText('Project'), '103');
    expect(await screen.findByText('Not linked')).toBeInTheDocument();
    expect(screen.getAllByText('No repository configured')).toHaveLength(2);
  });

  it('prevents stale GitHub responses from overwriting a newer project selection', async () => {
    const user = userEvent.setup();
    enableMockSession();

    let resolveSlow101!: (value: GitHubRepositoryResponse) => void;
    let resolveSlowActivity101!: (value: GitHubActivityResponse) => void;

    vi.spyOn(githubService, 'getProjectGitHubInfo').mockImplementation((projectId) => {
      if (projectId === 101) {
        return new Promise<GitHubRepositoryResponse>((resolve) => {
          resolveSlow101 = resolve;
        });
      }
      return Promise.resolve({
        name: 'syncmind-backend',
        full_name: 'syncmind/syncmind-backend',
        description: 'Latest fast response',
        html_url: 'https://github.com/syncmind/syncmind-backend',
        default_branch: 'main',
        visibility: 'public',
        stars_count: 18,
        open_issues_count: 2,
        updated_at: '2026-12-12T17:30:00Z',
      });
    });

    vi.spyOn(githubService, 'getProjectGitHubActivity').mockImplementation((projectId) => {
      if (projectId === 101) {
        return new Promise<GitHubActivityResponse>((resolve) => {
          resolveSlowActivity101 = resolve;
        });
      }
      return Promise.resolve({
        repo_name: 'syncmind/syncmind-backend',
        commits: [],
        pull_requests: [],
        issues: [],
      });
    });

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

    const select = await screen.findByLabelText('Project');
    await user.selectOptions(select, '102');

    expect(await screen.findByText('syncmind/syncmind-backend')).toBeInTheDocument();

    // Now resolve the older slower response for project 101 — UI must stay on 102
    resolveSlow101({
      name: 'syncmind-web',
      full_name: 'syncmind/syncmind-web',
      description: 'Stale response',
      html_url: 'https://github.com/syncmind/syncmind-web',
      default_branch: 'main',
      visibility: 'public',
      stars_count: 999,
      open_issues_count: 0,
      updated_at: '2026-12-12T18:00:00Z',
    });
    resolveSlowActivity101({
      repo_name: 'syncmind/syncmind-web',
      commits: [],
      pull_requests: [],
      issues: [],
    });

    expect(screen.getByText('syncmind/syncmind-backend')).toBeInTheDocument();
    expect(screen.queryByText('Stale response')).not.toBeInTheDocument();
  });

  it('validates mock GitHub limit bounds and renders ProjectGitHubSection inside ProjectDetailPage', async () => {
    enableMockSession();

    await expect(githubService.getProjectGitHubActivity(101, 50)).rejects.toThrow(
      /limit must be an integer between 1 and 30/i,
    );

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

    expect(await screen.findByRole('heading', { name: 'GitHub Repository' })).toBeInTheDocument();
    expect(await screen.findByText('syncmind/syncmind-web')).toBeInTheDocument();
  });
});
