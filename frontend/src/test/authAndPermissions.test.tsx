import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../context/authContextValue';
import { WorkspaceContext, type WorkspaceContextValue } from '../context/workspaceContextValue';
import { LoginPage } from '../features/auth/pages/LoginPage';
import { ProjectsPage } from '../features/projects/pages/ProjectsPage';
import { MemberRoster } from '../features/workspace/components/MemberRoster';
import type { TeamMemberResponse } from '../types/api';

function makeAuthContext(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: 'unauthenticated',
    user: null,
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

function makeWorkspaceContext(overrides: Partial<WorkspaceContextValue> = {}): WorkspaceContextValue {
  return {
    teams: [{ id: 1, name: 'Core Team', description: null, role: 'member', created_at: '2026-12-12T10:00:00Z' }],
    teamsLoading: false,
    teamsError: null,
    activeTeamId: 1,
    activeTeam: { id: 1, name: 'Core Team', description: null, role: 'member', created_at: '2026-12-12T10:00:00Z' },
    activeTeamDetail: null,
    teamDetailLoading: false,
    teamDetailError: null,
    projects: [
      {
        id: 10,
        team_id: 1,
        name: 'SyncMind Web',
        description: 'Frontend app',
        github_repo_url: null,
        created_at: '2026-12-12T10:00:00Z',
      },
    ],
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

describe('Auth & Permission UI behavior', () => {
  it('toggles password visibility and validates login form before submit', async () => {
    const user = userEvent.setup();
    const loginMock = vi.fn();

    render(
      <MemoryRouter>
        <AuthContext.Provider value={makeAuthContext({ login: loginMock })}>
          <LoginPage />
        </AuthContext.Provider>
      </MemoryRouter>,
    );

    const passwordInput = screen.getByLabelText('Password');
    expect(passwordInput).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(loginMock).not.toHaveBeenCalled();
  });

  it('hides owner-only member removal from ordinary members and protects sole owner', () => {
    const members: TeamMemberResponse[] = [
      {
        user_id: 1,
        username: 'owner_user',
        email: 'owner@example.com',
        role: 'owner',
        joined_at: '2026-12-12T10:00:00Z',
      },
      {
        user_id: 2,
        username: 'member_user',
        email: 'member@example.com',
        role: 'member',
        joined_at: '2026-12-12T10:05:00Z',
      },
    ];

    const { rerender } = render(
      <MemberRoster
        members={members}
        currentUserId={2}
        isOwner={false}
        removingUserId={null}
        onRemoveMember={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: /Remove/i })).not.toBeInTheDocument();

    rerender(
      <MemberRoster
        members={members}
        currentUserId={1}
        isOwner={true}
        removingUserId={null}
        onRemoveMember={vi.fn()}
      />,
    );

    // Owner can remove member_user, but not sole owner (self)
    expect(screen.queryByRole('button', { name: 'Remove owner_user from team' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove member_user from team' })).toBeInTheDocument();
  });

  it('hides owner-only project edit/delete controls for ordinary members while allowing creation', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith('/projects/')) {
        return Promise.resolve(
          new Response(
            JSON.stringify([
              {
                id: 10,
                team_id: 1,
                name: 'SyncMind Web',
                description: 'Frontend app',
                github_repo_url: null,
                created_at: '2026-12-12T10:00:00Z',
              },
            ]),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    const memberWorkspace = makeWorkspaceContext();
    const { rerender } = render(
      <MemoryRouter>
        <AuthContext.Provider value={makeAuthContext({ status: 'authenticated' })}>
          <WorkspaceContext.Provider value={memberWorkspace}>
            <ProjectsPage />
          </WorkspaceContext.Provider>
        </AuthContext.Provider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('SyncMind Web')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New project' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit SyncMind Web/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete SyncMind Web/i })).not.toBeInTheDocument();

    const ownerWorkspace = makeWorkspaceContext({
      teams: [{ id: 1, name: 'Core Team', description: null, role: 'owner', created_at: '2026-12-12T10:00:00Z' }],
      activeTeam: { id: 1, name: 'Core Team', description: null, role: 'owner', created_at: '2026-12-12T10:00:00Z' },
    });

    rerender(
      <MemoryRouter>
        <AuthContext.Provider value={makeAuthContext({ status: 'authenticated' })}>
          <WorkspaceContext.Provider value={ownerWorkspace}>
            <ProjectsPage />
          </WorkspaceContext.Provider>
        </AuthContext.Provider>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('button', { name: 'Edit SyncMind Web' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete SyncMind Web' })).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});
