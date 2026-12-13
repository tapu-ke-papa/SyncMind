import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../app/providers';
import { ProjectDetailPage } from '../features/projects/pages/ProjectDetailPage';
import { ProjectsPage } from '../features/projects/pages/ProjectsPage';
import { MyTasksPage } from '../features/tasks/pages/MyTasksPage';
import { setMockLatencyMs } from '../mocks/mockApiRouter';
import { MOCK_DEMO_CREDENTIALS } from '../mocks/mockSeedData';
import { resetMockStore } from '../mocks/mockStore';
import { apiClient, setMockModeOverride } from '../services/apiClient';
import { tokenStorage } from '../services/tokenStorage';

async function authenticateMockUser(): Promise<void> {
  const tokenResp = await apiClient.post<{ access_token: string }>(
    '/auth/login',
    MOCK_DEMO_CREDENTIALS,
    { authenticated: false },
  );
  tokenStorage.setToken(tokenResp.access_token);
}

describe('Stage 2.2 Project & Task Management', () => {
  beforeEach(() => {
    setMockLatencyMs(0);
    resetMockStore();
    tokenStorage.clearToken();
    setMockModeOverride(true);
  });

  afterEach(() => {
    setMockModeOverride(null);
    vi.restoreAllMocks();
  });

  it('lists projects with calculated task completion, supports search, team filter, completion filter, and project creation', async () => {
    await authenticateMockUser();
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <AppProviders>
          <ProjectsPage />
        </AppProviders>
      </MemoryRouter>,
    );

    // Seeded: 3 projects (101: 1/3 done = 33%, 102: 0/1 done = 0%, 103: 0 tasks)
    expect(await screen.findByText('SyncMind Web Client')).toBeInTheDocument();
    expect(screen.getByText('FastAPI Core Gateway')).toBeInTheDocument();
    expect(screen.getByText('Teamski Context Engine')).toBeInTheDocument();
    expect(screen.getByText('1/3 tasks completed')).toBeInTheDocument();
    expect(screen.getByText('33%')).toBeInTheDocument();
    expect(screen.getByText('No tasks yet')).toBeInTheDocument();

    // Search projects
    await user.type(screen.getByLabelText('Search projects'), 'Gateway');
    expect(screen.getByText('FastAPI Core Gateway')).toBeInTheDocument();
    expect(screen.queryByText('SyncMind Web Client')).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText('Search projects'));

    // Filter by team
    await user.selectOptions(screen.getByLabelText('Filter projects by team'), '2');
    expect(screen.getByText('Teamski Context Engine')).toBeInTheDocument();
    expect(screen.queryByText('SyncMind Web Client')).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Filter projects by team'), 'all');

    // Completion filter (Completed tab shows empty state when none 100% complete)
    await user.click(screen.getByRole('tab', { name: 'Completed' }));
    expect(screen.getByText('No matching projects')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    // Create a new project with team selector
    await user.click(screen.getByRole('button', { name: 'New project' }));
    await user.selectOptions(screen.getByLabelText('Team workspace'), '1');
    await user.type(screen.getByLabelText('Project name'), 'Docs Portal');
    await user.type(screen.getByLabelText('Description (optional)'), 'Engineering docs site');
    await user.type(
      screen.getByLabelText('GitHub repository URL (optional)'),
      'https://github.com/syncmind/docs-portal',
    );
    await user.click(screen.getByRole('button', { name: 'Create project' }));

    expect(await screen.findByText('Docs Portal')).toBeInTheDocument();
  }, 15000);

  it('renders ProjectDetailPage with task summary, progress, task list, board view, task creation, and 404 state', async () => {
    await authenticateMockUser();
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/app/projects/101']}>
        <AppProviders>
          <Routes>
            <Route path="/app/projects/:projectId" element={<ProjectDetailPage />} />
          </Routes>
        </AppProviders>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'SyncMind Web Client' })).toBeInTheDocument();
    expect(screen.getByText('Task completion (1 of 3 done)')).toBeInTheDocument();
    expect(
      screen.getByText('Implement centralized API error normalization'),
    ).toBeInTheDocument();

    // Switch to Kanban Board view
    await user.click(screen.getByRole('tab', { name: /Board/i }));
    const todoColumn = screen.getByLabelText('To Do column');
    const inProgressColumn = screen.getByLabelText('In Progress column');
    const doneColumn = screen.getByLabelText('Done column');

    expect(within(todoColumn).getByText('Verify CORS headers for Vite dev origin')).toBeInTheDocument();
    expect(
      within(inProgressColumn).getByText('Wire My Tasks status filtering and dashboard metrics'),
    ).toBeInTheDocument();
    expect(
      within(doneColumn).getByText('Implement centralized API error normalization'),
    ).toBeInTheDocument();

    // Create a new task inside project 101
    await user.click(screen.getByRole('button', { name: 'Create task' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Task title'), 'Add keyboard navigation tests');
    await user.click(within(dialog).getByRole('button', { name: 'Create task' }));

    expect(await screen.findByText('Add keyboard navigation tests')).toBeInTheDocument();
    expect(screen.getByText('Task completion (1 of 4 done)')).toBeInTheDocument();
  }, 15000);

  it('renders 404 Not Found state for missing project ID on ProjectDetailPage', async () => {
    await authenticateMockUser();

    render(
      <MemoryRouter initialEntries={['/app/projects/99999']}>
        <AppProviders>
          <Routes>
            <Route path="/app/projects/:projectId" element={<ProjectDetailPage />} />
          </Routes>
        </AppProviders>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Project not found')).toBeInTheDocument();
  });

  it('renders MyTasksPage with scope toggle, search, status filtering, and Kanban Board status updates', async () => {
    await authenticateMockUser();
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <AppProviders>
          <MyTasksPage />
        </AppProviders>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Assigned to me (3)')).toBeInTheDocument();
    expect(screen.getByText('All workspace tasks (4)')).toBeInTheDocument();

    // Status filtering in List view
    await user.click(screen.getByRole('tab', { name: 'todo (1)' }));
    expect(
      screen.getByText('Review /projects/{id}/ai/progress response schema'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Implement centralized API error normalization'),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'All (3)' }));

    // Switch to Board view and move a task created by maya_fe (1002: in_progress -> done)
    await user.click(screen.getByRole('tab', { name: /Board/i }));
    const moveSelect = screen.getByLabelText(
      'Move Wire My Tasks status filtering and dashboard metrics status',
    );
    await user.selectOptions(moveSelect, 'done');

    await waitFor(() => {
      const doneCol = screen.getByLabelText('Done column');
      expect(
        within(doneCol).getByText('Wire My Tasks status filtering and dashboard metrics'),
      ).toBeInTheDocument();
    });

    // Switch to All workspace tasks and verify task 1003 (owned by alex_be in team 1 where maya is owner -> editable, vs if non-owner)
    await user.click(screen.getByRole('tab', { name: /All workspace tasks/i }));
    await user.type(screen.getByLabelText('Search tasks'), 'CORS');
    expect(screen.getByText('Verify CORS headers for Vite dev origin')).toBeInTheDocument();
  }, 15000);

  it('displays API errors cleanly when real backend request fails', async () => {
    setMockModeOverride(false);
    tokenStorage.setToken('live-token');
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith('/auth/me')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: 1,
              username: 'maya_fe',
              email: 'maya@syncmind.dev',
              created_at: '2026-12-10T09:00:00Z',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (url.endsWith('/teams/')) {
        return Promise.resolve(
          new Response(
            JSON.stringify([
              {
                id: 1,
                name: 'SyncMind Core',
                description: null,
                role: 'owner',
                created_at: '2026-12-10T10:00:00Z',
              },
            ]),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (url.endsWith('/projects/')) {
        return Promise.resolve(
          new Response(JSON.stringify({ detail: 'Backend database offline.' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ detail: 'Not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    render(
      <MemoryRouter>
        <AppProviders>
          <ProjectsPage />
        </AppProviders>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Failed to load projects')).toBeInTheDocument();
    expect(screen.getByText('Backend database offline.')).toBeInTheDocument();
  });
});
