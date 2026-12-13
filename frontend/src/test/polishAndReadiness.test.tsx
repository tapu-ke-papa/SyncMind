import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CommandPalette } from '../components/common/CommandPalette';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { AppShell } from '../components/layout/AppShell';
import { ToastProvider } from '../context/ToastContext';
import { AuthContext, type AuthContextValue } from '../context/authContextValue';
import { WorkspaceContext, type WorkspaceContextValue } from '../context/workspaceContextValue';
import { projectService } from '../features/projects/services/projectService';
import { taskService } from '../features/tasks/services/taskService';
import { CreateTeamModal } from '../features/workspace/components/CreateTeamModal';
import { TeamSettingsPage } from '../features/workspace/pages/TeamSettingsPage';
import { teamService } from '../features/workspace/services/teamService';

function makeAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: 'authenticated',
    user: {
      id: 1,
      username: 'maya_chen',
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
      name: 'SyncMind Core',
      description: 'AI workspace platform',
      role: 'owner' as const,
      created_at: '2026-12-12T10:00:00Z',
    },
    {
      id: 2,
      name: 'Platform Ops',
      description: 'Infrastructure and CI',
      role: 'member' as const,
      created_at: '2026-12-12T11:00:00Z',
    },
  ];

  return {
    teams,
    teamsLoading: false,
    teamsError: null,
    activeTeamId: 1,
    activeTeam: teams[0],
    activeTeamDetail: {
      ...teams[0],
      members: [
        {
          user_id: 1,
          username: 'maya_chen',
          email: 'maya@syncmind.dev',
          role: 'owner',
          joined_at: '2026-12-12T10:00:00Z',
        },
      ],
    },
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

describe('Stage 2.3: Product polish and integration readiness', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('searches across teams, projects, and tasks and navigates on Enter', async () => {
    const user = userEvent.setup();
    vi.spyOn(projectService, 'listProjects').mockResolvedValue([
      {
        id: 11,
        team_id: 1,
        name: 'Vector Indexer',
        description: 'Semantic code chunk indexing',
        github_repo_url: null,
        created_at: '2026-12-12T10:00:00Z',
      },
    ]);
    vi.spyOn(taskService, 'listProjectTasks').mockResolvedValue([
      {
        id: 201,
        project_id: 11,
        title: 'Tune HNSW recall threshold',
        description: 'Benchmark latency on 10k docs',
        status: 'in_progress',
        priority: 'high',
        assigned_to: 1,
        created_by: 1,
        due_date: null,
        created_at: '2026-12-12T10:00:00Z',
        assignee: null,
      },
    ]);

    const onClose = vi.fn();

    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthContext.Provider value={makeAuth()}>
          <WorkspaceContext.Provider value={makeWorkspace()}>
            <Routes>
              <Route
                path="/"
                element={
                  <CommandPalette open onClose={onClose} onOpenCreateTeam={vi.fn()} />
                }
              />
              <Route path="/app/projects/:projectId" element={<div>Project Detail Landing</div>} />
            </Routes>
          </WorkspaceContext.Provider>
        </AuthContext.Provider>
      </MemoryRouter>,
    );

    const searchInput = screen.getByLabelText('Search teams, projects, tasks, and navigation');

    expect(await screen.findByText('Vector Indexer')).toBeInTheDocument();
    expect(screen.getByText('Tune HNSW recall threshold')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Teams' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Projects' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Tasks' })).toBeInTheDocument();

    await user.type(searchInput, 'unmatched_xyz_token');
    expect(screen.getByText(/No matching teams, projects, tasks, or routes/i)).toBeInTheDocument();

    await user.clear(searchInput);
    await user.type(searchInput, 'HNSW');
    expect(screen.getByText('Tune HNSW recall threshold')).toBeInTheDocument();

    await user.keyboard('{Enter}');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Project Detail Landing')).toBeInTheDocument();
  });

  it('supports Ctrl+K, Escape, and responsive mobile navigation drawer in AppShell', async () => {
    const user = userEvent.setup();
    vi.spyOn(projectService, 'listProjects').mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={['/']}>
        <ToastProvider>
          <AuthContext.Provider value={makeAuth()}>
            <WorkspaceContext.Provider value={makeWorkspace()}>
              <Routes>
                <Route element={<AppShell />}>
                  <Route path="/" element={<div>Dashboard Workspace Body</div>} />
                </Route>
              </Routes>
            </WorkspaceContext.Provider>
          </AuthContext.Provider>
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText('Dashboard Workspace Body')).toBeInTheDocument();

    await user.keyboard('{Control>}k{/Control}');
    expect(await screen.findByRole('dialog', { name: 'Global workspace search' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Global workspace search' })).not.toBeInTheDocument();
    });

    const sidebar = screen.getByLabelText('Primary navigation');
    expect(sidebar.className).not.toMatch(/sidebarOpen/);

    const openNavBtn = screen.getByLabelText('Open navigation menu');
    fireEvent.click(openNavBtn);
    expect(sidebar.className).toMatch(/sidebarOpen/);

    const closeNavBtn = screen.getByLabelText('Close navigation menu');
    fireEvent.click(closeNavBtn);
    expect(sidebar.className).not.toMatch(/sidebarOpen/);
  });

  it('shows accessible toast notifications for success and failure and allows dismissal', async () => {
    const user = userEvent.setup();
    const createSpy = vi.spyOn(teamService, 'createTeam');
    createSpy.mockRejectedValueOnce(new Error('Network timeout while creating team'));
    createSpy.mockResolvedValueOnce({
      id: 99,
      name: 'Release Guild',
      description: 'Shipping checks',
      role: 'owner',
      created_at: '2026-12-12T12:00:00Z',
    });

    const onClose = vi.fn();

    render(
      <ToastProvider>
        <AuthContext.Provider value={makeAuth()}>
          <WorkspaceContext.Provider value={makeWorkspace()}>
            <CreateTeamModal open onClose={onClose} />
          </WorkspaceContext.Provider>
        </AuthContext.Provider>
      </ToastProvider>,
    );

    await user.type(screen.getByLabelText(/Team name/i), 'Release Guild');
    await user.click(screen.getByRole('button', { name: 'Create team' }));

    expect(await screen.findByText('Unable to create team')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByText('Unable to create team')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create team' }));
    expect(await screen.findByText('Team created')).toBeInTheDocument();
    expect(screen.getByText(/Workspace "Release Guild" is ready./i)).toBeInTheDocument();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('catches rendering errors in ErrorBoundary and recovers when reset', async () => {
    const user = userEvent.setup();
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    function BuggyWidget({ shouldThrow }: { shouldThrow: boolean }) {
      if (shouldThrow) {
        throw new Error('Synthetic widget crash');
      }
      return <div>Healthy Workspace Panel</div>;
    }

    function Harness() {
      const [broken, setBroken] = useState(true);
      return (
        <ErrorBoundary onReset={() => setBroken(false)}>
          <BuggyWidget shouldThrow={broken} />
        </ErrorBoundary>
      );
    }

    render(<Harness />);

    expect(screen.getByText('Something went wrong in SyncMind')).toBeInTheDocument();
    expect(screen.getByText('Synthetic widget crash')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Healthy Workspace Panel')).toBeInTheDocument();

    consoleErrorSpy.mockRestore();
  });

  it('renders authenticated profile, team memberships, workspace switching, and logout in settings', async () => {
    const user = userEvent.setup();
    const auth = makeAuth();
    const workspace = makeWorkspace();

    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthContext.Provider value={auth}>
            <WorkspaceContext.Provider value={workspace}>
              <TeamSettingsPage />
            </WorkspaceContext.Provider>
          </AuthContext.Provider>
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /Account & Workspace Settings/i })).toBeInTheDocument();
    expect(screen.getAllByText('maya_chen').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('maya@syncmind.dev').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('#1')).toBeInTheDocument();
    expect(screen.getByText(/Your Team Memberships \(2\)/i)).toBeInTheDocument();
    expect(screen.getByText('Platform Ops')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Manage team' }));
    expect(workspace.selectTeam).toHaveBeenCalledWith(2);

    await user.click(screen.getByRole('button', { name: /Sign out/i }));
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });
});
