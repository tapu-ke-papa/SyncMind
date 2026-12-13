import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../context/authContextValue';
import { WorkspaceContext, type WorkspaceContextValue } from '../context/workspaceContextValue';
import { ProtectedRoute } from '../features/auth/components/ProtectedRoute';
import { CreateTeamModal } from '../features/workspace/components/CreateTeamModal';
import { OverviewPage } from '../features/workspace/pages/OverviewPage';

function makeAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: 'authenticated',
    user: {
      id: 1,
      username: 'dev_maya',
      email: 'maya@example.com',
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
  return {
    teams: [
      {
        id: 1,
        name: 'SyncMind Core',
        description: 'Engineering team',
        role: 'owner',
        created_at: '2026-12-12T10:00:00Z',
      },
    ],
    teamsLoading: false,
    teamsError: null,
    activeTeamId: 1,
    activeTeam: {
      id: 1,
      name: 'SyncMind Core',
      description: 'Engineering team',
      role: 'owner',
      created_at: '2026-12-12T10:00:00Z',
    },
    activeTeamDetail: null,
    teamDetailLoading: false,
    teamDetailError: null,
    projects: [],
    projectsLoading: false,
    projectsError: null,
    selectTeam: vi.fn(),
    refreshTeams: vi.fn(),
    refreshActiveTeamDetail: vi.fn(),
    refreshProjects: vi.fn(),
    dataVersion: 0,
    notifyDataChanged: vi.fn(),
    handleTeamCreated: vi.fn(),
    handleProjectCreated: vi.fn(),
    handleProjectUpdated: vi.fn(),
    handleProjectDeleted: vi.fn(),
    ...overrides,
  };
}

describe('Stage 2 Engineering Workspace Dashboard', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders empty team state when user belongs to zero teams', () => {
    render(
      <MemoryRouter>
        <AuthContext.Provider value={makeAuth()}>
          <WorkspaceContext.Provider
            value={makeWorkspace({ teams: [], activeTeamId: null, activeTeam: null })}
          >
            <OverviewPage />
          </WorkspaceContext.Provider>
        </AuthContext.Provider>
      </MemoryRouter>,
    );

    expect(screen.getByText('Welcome back, dev_maya')).toBeInTheDocument();
    expect(screen.getByText('Create your first team to start collaborating.')).toBeInTheDocument();
  });

  it('renders real calculated metrics, My Tasks filtering, project progress, and manual AI trigger', async () => {
    const user = userEvent.setup();

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;

      if (url.endsWith('/projects/')) {
        return Promise.resolve(
          new Response(
            JSON.stringify([
              {
                id: 10,
                team_id: 1,
                name: 'SyncMind Web',
                description: 'Frontend app',
                github_repo_url: 'https://github.com/org/syncmind',
                created_at: '2026-12-12T10:00:00Z',
              },
              {
                id: 11,
                team_id: 1,
                name: 'Empty Repo',
                description: null,
                github_repo_url: null,
                created_at: '2026-12-12T11:00:00Z',
              },
            ]),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (url.endsWith('/projects/10/tasks')) {
        return Promise.resolve(
          new Response(
            JSON.stringify([
              {
                id: 101,
                project_id: 10,
                created_by: 1,
                assigned_to: 1,
                title: 'Build dashboard metrics',
                description: null,
                status: 'done',
                priority: 'high',
                due_date: '2026-12-14T10:00:00Z',
                created_at: '2026-12-12T10:05:00Z',
                assignee: { id: 1, username: 'dev_maya', email: 'maya@example.com' },
              },
              {
                id: 102,
                project_id: 10,
                created_by: 1,
                assigned_to: 1,
                title: 'Wire task modal',
                description: null,
                status: 'in_progress',
                priority: 'medium',
                due_date: null,
                created_at: '2026-12-12T10:10:00Z',
                assignee: { id: 1, username: 'dev_maya', email: 'maya@example.com' },
              },
              {
                id: 103,
                project_id: 10,
                created_by: 2,
                assigned_to: 2,
                title: 'Other teammate task',
                description: null,
                status: 'todo',
                priority: 'low',
                due_date: null,
                created_at: '2026-12-12T10:15:00Z',
                assignee: { id: 2, username: 'alex', email: 'alex@example.com' },
              },
            ]),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (url.endsWith('/projects/11/tasks')) {
        return Promise.resolve(
          new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (url.includes('/messages')) {
        return Promise.resolve(
          new Response(
            JSON.stringify(
              url.includes('/projects/10/')
                ? [
                    {
                      id: 500,
                      project_id: 10,
                      user_id: 1,
                      content: 'Stage 2 dashboard schema verified.',
                      created_at: '2026-12-12T12:00:00Z',
                      user: { id: 1, username: 'dev_maya', email: 'maya@example.com' },
                    },
                  ]
                : [],
            ),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (url.endsWith('/projects/10/github')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              name: 'syncmind',
              full_name: 'org/syncmind',
              description: 'SyncMind repository',
              html_url: 'https://github.com/org/syncmind',
              default_branch: 'main',
              visibility: 'public',
              stars_count: 12,
              open_issues_count: 3,
              updated_at: '2026-12-12T12:00:00Z',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (url.includes('/github/activity')) {
        return Promise.resolve(
          new Response(JSON.stringify({ detail: 'Not Found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (url.endsWith('/projects/10/ai/progress')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              project_id: 'proj-10',
              completion_percentage: 33.3,
              summary: 'Core foundation is complete.',
              completed_highlights: ['Dashboard metrics built'],
              in_progress_items: ['Task modal'],
              blockers_and_risks: [],
              next_steps: ['Verify with live server'],
              provider: 'gemini',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      return Promise.resolve(
        new Response(JSON.stringify({ detail: 'Unhandled route' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    render(
      <MemoryRouter>
        <AuthContext.Provider value={makeAuth()}>
          <WorkspaceContext.Provider value={makeWorkspace()}>
            <OverviewPage />
          </WorkspaceContext.Provider>
        </AuthContext.Provider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Build dashboard metrics')).toBeInTheDocument();
    });

    // Real calculated metrics: 1 team, 2 projects, 3 tasks, 1 done, 1 in_progress
    expect(screen.getByText('My Tasks (2)')).toBeInTheDocument();
    expect(screen.getByText('Active Projects (2)')).toBeInTheDocument();
    expect(screen.getByText('Task progress (1/3 completed)')).toBeInTheDocument();
    expect(screen.getByText('33%')).toBeInTheDocument();
    expect(screen.getByText('No tasks yet — add tasks to track completion progress.')).toBeInTheDocument();

    // Real message & GitHub metadata rendered despite /github/activity 404
    expect(screen.getByText('Stage 2 dashboard schema verified.')).toBeInTheDocument();
    expect(screen.getByText('org/syncmind')).toBeInTheDocument();

    // AI progress was NOT called automatically on mount
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining('/ai/progress'),
      expect.anything(),
    );

    // Filter My Tasks to done
    await user.click(screen.getByRole('tab', { name: 'done (1)' }));
    expect(screen.getByText('Build dashboard metrics')).toBeInTheDocument();
    expect(screen.queryByText('Wire task modal')).not.toBeInTheDocument();

    // Explicit click triggers AI progress endpoint
    await user.click(screen.getByRole('button', { name: /Generate AI Insights/i }));
    await waitFor(() => {
      expect(screen.getByText('Core foundation is complete.')).toBeInTheDocument();
    });
  });

  it('handles backend errors cleanly when /projects/ fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ detail: 'Database connection unavailable.' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    render(
      <MemoryRouter>
        <AuthContext.Provider value={makeAuth()}>
          <WorkspaceContext.Provider value={makeWorkspace()}>
            <OverviewPage />
          </WorkspaceContext.Provider>
        </AuthContext.Provider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Unable to connect to SyncMind. Please try again.')).toBeInTheDocument();
    });
    expect(screen.getByText('Database connection unavailable.')).toBeInTheDocument();
  });

  it('submits CreateTeamModal to POST /teams/ and updates workspace context', async () => {
    const user = userEvent.setup();
    const handleTeamCreated = vi.fn();
    const onClose = vi.fn();

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 5,
          name: 'Platform Team',
          description: 'Core infra',
          role: 'owner',
          created_at: '2026-12-13T01:00:00Z',
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(
      <MemoryRouter>
        <AuthContext.Provider value={makeAuth()}>
          <WorkspaceContext.Provider value={makeWorkspace({ handleTeamCreated })}>
            <CreateTeamModal open={true} onClose={onClose} />
          </WorkspaceContext.Provider>
        </AuthContext.Provider>
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText('Team name'), 'Platform Team');
    await user.type(screen.getByLabelText('Description (optional)'), 'Core infra');
    await user.click(screen.getByRole('button', { name: 'Create team' }));

    await waitFor(() => {
      expect(handleTeamCreated).toHaveBeenCalledWith(
        expect.objectContaining({ id: 5, name: 'Platform Team', role: 'owner' }),
      );
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('redirects unauthenticated users from protected routes to /login', () => {
    render(
      <MemoryRouter initialEntries={['/app/overview']}>
        <AuthContext.Provider value={makeAuth({ status: 'unauthenticated', user: null })}>
          <Routes>
            <Route path="/login" element={<div>Login Screen</div>} />
            <Route element={<ProtectedRoute />}>
              <Route path="/app/overview" element={<div>Protected Overview</div>} />
            </Route>
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>,
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
    expect(screen.queryByText('Protected Overview')).not.toBeInTheDocument();
  });
});
