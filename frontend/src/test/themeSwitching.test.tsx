import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeToggle } from '../components/common/ThemeToggle';
import { AppShell } from '../components/layout/AppShell';
import { THEME_STORAGE_KEY } from '../constants/config';
import { ROUTES } from '../constants/routes';
import { ThemeProvider } from '../context/ThemeContext';
import { ToastProvider } from '../context/ToastContext';
import { AuthContext, type AuthContextValue } from '../context/authContextValue';
import { WorkspaceContext, type WorkspaceContextValue } from '../context/workspaceContextValue';
import { LoginPage } from '../features/auth/pages/LoginPage';
import { GitHubActivityPage } from '../features/github/pages/GitHubActivityPage';
import { KnowledgeBasePage } from '../features/workspace/pages/KnowledgeBasePage';
import { OverviewPage } from '../features/workspace/pages/OverviewPage';
import { TeamChannelsPage } from '../features/workspace/pages/TeamChannelsPage';
import { setMockGitHubError, setMockLatencyMs } from '../mocks/mockApiRouter';
import { createMockJwt, resetMockStore } from '../mocks/mockStore';
import { setMockModeOverride } from '../services/apiClient';
import { tokenStorage } from '../services/tokenStorage';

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

describe('Light and Dark Mode Theme Switching', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setMockGitHubError(null);
    setMockLatencyMs(40);
    setMockModeOverride(false);
  });

  it('defaults to Dark Mode for new users and exposes only Light Mode and Dark Mode options', () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    const group = screen.getByRole('group', { name: 'Color theme' });
    const buttons = within(group).getAllByRole('button');
    expect(buttons).toHaveLength(2);

    const lightBtn = screen.getByRole('button', { name: 'Light Mode' });
    const darkBtn = screen.getByRole('button', { name: 'Dark Mode' });
    expect(lightBtn).toHaveAttribute('aria-pressed', 'false');
    expect(darkBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('switches cleanly between Light Mode and Dark Mode and persists across refresh', async () => {
    const user = userEvent.setup();

    const { unmount } = render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    const lightBtn = screen.getByRole('button', { name: 'Light Mode' });
    const darkBtn = screen.getByRole('button', { name: 'Dark Mode' });

    await user.click(lightBtn);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(lightBtn).toHaveAttribute('aria-pressed', 'true');
    expect(darkBtn).toHaveAttribute('aria-pressed', 'false');

    // Simulate full browser reload while preserving localStorage
    unmount();
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.getByRole('button', { name: 'Light Mode' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Dark Mode' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('applies persisted theme across LoginPage, Topbar, Dashboard Overview, GitHub Intelligence, Team Channels, and Knowledge Base', async () => {
    const user = userEvent.setup();
    enableMockSession();

    const { unmount } = render(
      <ThemeProvider>
        <MemoryRouter initialEntries={[ROUTES.login]}>
          <ToastProvider>
            <AuthContext.Provider value={{ ...makeAuth(), status: 'unauthenticated', user: null }}>
              <WorkspaceContext.Provider value={makeWorkspace()}>
                <LoginPage />
              </WorkspaceContext.Provider>
            </AuthContext.Provider>
          </ToastProvider>
        </MemoryRouter>
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Light Mode' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    unmount();

    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={[ROUTES.overview]}>
          <ToastProvider>
            <AuthContext.Provider value={makeAuth()}>
              <WorkspaceContext.Provider value={makeWorkspace()}>
                <Routes>
                  <Route element={<AppShell />}>
                    <Route path={ROUTES.overview} element={<OverviewPage />} />
                    <Route path={ROUTES.github} element={<GitHubActivityPage />} />
                    <Route path={ROUTES.channels} element={<TeamChannelsPage />} />
                    <Route path={ROUTES.knowledge} element={<KnowledgeBasePage />} />
                  </Route>
                </Routes>
              </WorkspaceContext.Provider>
            </AuthContext.Provider>
          </ToastProvider>
        </MemoryRouter>
      </ThemeProvider>,
    );

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(await screen.findByText(/Welcome back, maya_fe/i)).toBeInTheDocument();

    // Topbar theme toggle updates theme immediately across routes without reload
    await user.click(screen.getByRole('link', { name: /GitHub Activity/i }));
    expect(await screen.findByRole('heading', { name: 'GitHub Intelligence' })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('light');

    await user.click(screen.getByRole('link', { name: /Team Channels/i }));
    expect(await screen.findByRole('heading', { name: 'Team Channels' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Dark Mode' }));
    expect(document.documentElement.dataset.theme).toBe('dark');

    await user.click(screen.getByRole('link', { name: /Knowledge Base/i }));
    expect(await screen.findByRole('heading', { name: 'Knowledge Base' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Light Mode' }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
