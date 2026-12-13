import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { lazy, Suspense } from 'react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { router } from '../app/router';
import { AppShell } from '../components/layout/AppShell';
import { SkeletonList } from '../components/ui/Skeleton';
import { ROUTES } from '../constants/routes';
import { AuthContext, type AuthContextValue } from '../context/authContextValue';
import { ToastProvider } from '../context/ToastContext';
import { WorkspaceContext, type WorkspaceContextValue } from '../context/workspaceContextValue';
import { GitHubActivityPage } from '../features/github/pages/GitHubActivityPage';
import { KnowledgeBasePage } from '../features/workspace/pages/KnowledgeBasePage';
import { TeamChannelsPage } from '../features/workspace/pages/TeamChannelsPage';
import { setMockGitHubError, setMockLatencyMs } from '../mocks/mockApiRouter';
import { createMockJwt, resetMockStore } from '../mocks/mockStore';
import { setMockModeOverride } from '../services/apiClient';
import { tokenStorage } from '../services/tokenStorage';

const LazyKnowledgeBase = lazy(() =>
  import('../features/workspace/pages/KnowledgeBasePage').then((m) => ({
    default: m.KnowledgeBasePage,
  })),
);
const LazyTeamChannels = lazy(() =>
  import('../features/workspace/pages/TeamChannelsPage').then((m) => ({
    default: m.TeamChannelsPage,
  })),
);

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
  const projects = [
    {
      id: 101,
      team_id: 1,
      name: 'SyncMind Web Client',
      description: 'Frontend repository',
      github_repo_url: 'https://github.com/syncmind/syncmind-web',
      created_at: '2026-12-10T10:00:00Z',
    },
    {
      id: 102,
      team_id: 1,
      name: 'FastAPI Core Gateway',
      description: 'Backend repository',
      github_repo_url: 'https://github.com/syncmind/syncmind-backend',
      created_at: '2026-12-10T11:00:00Z',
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
    projects,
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

describe('Increment 5.2: Route Splitting, Deep Links & Placeholder Polish', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setMockGitHubError(null);
    setMockLatencyMs(40);
    setMockModeOverride(false);
  });

  it('registers lazy-loaded application routes in router.tsx and resolves Suspense route chunks', async () => {
    expect(router.routes.length).toBeGreaterThanOrEqual(4);

    render(
      <MemoryRouter initialEntries={[ROUTES.channels]}>
        <ToastProvider>
          <AuthContext.Provider value={makeAuth()}>
            <WorkspaceContext.Provider value={makeWorkspace()}>
              <Suspense fallback={<SkeletonList rows={3} label="Loading lazy route..." />}>
                <Routes>
                  <Route path={ROUTES.channels} element={<LazyTeamChannels />} />
                  <Route path={ROUTES.knowledge} element={<LazyKnowledgeBase />} />
                </Routes>
              </Suspense>
            </WorkspaceContext.Provider>
          </AuthContext.Provider>
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('heading', { name: 'Team Channels' }),
    ).toBeInTheDocument();
  });

  it('supports ?projectId= and ?tab=codebase deep links plus browser back/forward history in GitHubActivityPage', async () => {
    const user = userEvent.setup();
    enableMockSession();

    function HistoryControls() {
      const navigate = useNavigate();
      return (
        <div>
          <button type="button" onClick={() => navigate(-1)}>
            History Back
          </button>
          <button type="button" onClick={() => navigate(1)}>
            History Forward
          </button>
        </div>
      );
    }

    render(
      <MemoryRouter initialEntries={[`${ROUTES.github}?projectId=102&tab=codebase`]}>
        <ToastProvider>
          <AuthContext.Provider value={makeAuth()}>
            <WorkspaceContext.Provider value={makeWorkspace()}>
              <HistoryControls />
              <GitHubActivityPage />
            </WorkspaceContext.Provider>
          </AuthContext.Provider>
        </ToastProvider>
      </MemoryRouter>,
    );

    // Deep-link lands directly on Project 102 and Codebase Intelligence tab
    expect(await screen.findByText('syncmind/syncmind-backend')).toBeInTheDocument();
    expect(
      await screen.findByText('Deterministic Repository Health Indicators'),
    ).toBeInTheDocument();

    // Switch project in select -> updates URL and loads Project 101
    const projectSelect = screen.getByLabelText('Project');
    await user.selectOptions(projectSelect, '101');
    expect(await screen.findByText('syncmind/syncmind-web')).toBeInTheDocument();

    // Browser Back restores Project 102
    await user.click(screen.getByRole('button', { name: 'History Back' }));
    expect(await screen.findByText('syncmind/syncmind-backend')).toBeInTheDocument();

    // Browser Forward moves back to Project 101
    await user.click(screen.getByRole('button', { name: 'History Forward' }));
    expect(await screen.findByText('syncmind/syncmind-web')).toBeInTheDocument();
  });

  it('renders honest unavailable states on TeamChannelsPage and KnowledgeBasePage with Codebase Intelligence shortcut', async () => {
    const user = userEvent.setup();
    enableMockSession();

    render(
      <MemoryRouter initialEntries={[ROUTES.channels]}>
        <ToastProvider>
          <AuthContext.Provider value={makeAuth()}>
            <WorkspaceContext.Provider value={makeWorkspace()}>
              <TeamChannelsPage />
            </WorkspaceContext.Provider>
          </AuthContext.Provider>
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText(/Upcoming · Backend Contract Missing/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/New channel name \(Unavailable\)/i)).toBeDisabled();
    expect(screen.getByLabelText(/Channel message composer \(Unavailable\)/i)).toBeDisabled();
    const createChannelBtn = screen.getByRole('button', {
      name: /Create channel \(Unavailable\)/i,
    });
    const sendMessageBtn = screen.getByRole('button', {
      name: /Send message \(Unavailable\)/i,
    });
    expect(createChannelBtn).toBeDisabled();
    expect(createChannelBtn).toHaveAccessibleDescription(/channel_id/i);
    expect(sendMessageBtn).toBeDisabled();
    expect(sendMessageBtn).toHaveAccessibleDescription(/channel_id/i);
    expect(screen.getByText(/No persistent team channels exist yet/i)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Workspace projects' })).toBeInTheDocument();

    cleanup();

    render(
      <MemoryRouter initialEntries={[ROUTES.knowledge]}>
        <ToastProvider>
          <AuthContext.Provider value={makeAuth()}>
            <WorkspaceContext.Provider value={makeWorkspace()}>
              <Routes>
                <Route path={ROUTES.knowledge} element={<KnowledgeBasePage />} />
                <Route path={ROUTES.github} element={<GitHubActivityPage />} />
              </Routes>
            </WorkspaceContext.Provider>
          </AuthContext.Provider>
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText(/Planned · Document CRUD Missing/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Search workspace documents \(Unavailable\)/i)).toBeDisabled();
    const newDocBtn = screen.getByRole('button', { name: /New document \(Unavailable\)/i });
    const uploadSpecBtn = screen.getByRole('button', { name: /Upload spec \(Unavailable\)/i });
    expect(newDocBtn).toBeDisabled();
    expect(newDocBtn).toHaveAccessibleDescription(/no knowledge document database table/i);
    expect(uploadSpecBtn).toBeDisabled();
    expect(screen.getByText(/Inspectable Repository Documentation \(2\)/i)).toBeInTheDocument();
    const repoDocsList = screen.getByRole('list', { name: 'Linked repository documentation' });
    expect(repoDocsList.querySelectorAll('a')).toHaveLength(2);

    const shortcutLinks = screen.getAllByRole('link', { name: /Open Codebase Intelligence/i });
    expect(shortcutLinks.length).toBeGreaterThanOrEqual(1);
    expect(shortcutLinks[0].getAttribute('href')).toContain('projectId=101&tab=codebase');

    await user.click(shortcutLinks[0]);
    expect(
      await screen.findByText('Deterministic Repository Health Indicators'),
    ).toBeInTheDocument();
  });

  it('displays clear live-mode error state and mobile navigation drawer support when backend is unavailable', async () => {
    setMockModeOverride(false);
    tokenStorage.setToken('fake.live.token');

    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));

    render(
      <MemoryRouter initialEntries={[ROUTES.github]}>
        <ToastProvider>
          <AuthContext.Provider value={makeAuth()}>
            <WorkspaceContext.Provider value={makeWorkspace()}>
              <Routes>
                <Route element={<AppShell />}>
                  <Route path={ROUTES.github} element={<GitHubActivityPage />} />
                </Route>
              </Routes>
            </WorkspaceContext.Provider>
          </AuthContext.Provider>
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Unable to load projects')).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByText(/Unable to connect to the SyncMind backend/i),
      ).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();

    // Mobile drawer toggle opens and closes cleanly
    const sidebar = screen.getByLabelText('Primary navigation');
    expect(sidebar.className).not.toMatch(/sidebarOpen/);
    fireEvent.click(screen.getByLabelText('Open navigation menu'));
    expect(sidebar.className).toMatch(/sidebarOpen/);
    fireEvent.click(screen.getByLabelText('Close navigation menu'));
    expect(sidebar.className).not.toMatch(/sidebarOpen/);
  });
});
