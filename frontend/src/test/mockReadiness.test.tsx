import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../app/providers';
import { MockModeBanner } from '../components/common/MockModeBanner';
import { LoginPage } from '../features/auth/pages/LoginPage';
import { OverviewPage } from '../features/workspace/pages/OverviewPage';
import { setMockLatencyMs } from '../mocks/mockApiRouter';
import { MOCK_DEMO_CREDENTIALS } from '../mocks/mockSeedData';
import { resetMockStore } from '../mocks/mockStore';
import { apiClient, setMockModeOverride } from '../services/apiClient';
import { tokenStorage } from '../services/tokenStorage';
import { ApiError } from '../utils/errorParser';

describe('Stage 2.1 Frontend Integration Readiness & Mock API Layer', () => {
  beforeEach(() => {
    setMockLatencyMs(0);
    resetMockStore();
    tokenStorage.clearToken();
    setMockModeOverride(false);
  });

  afterEach(() => {
    setMockModeOverride(null);
    vi.restoreAllMocks();
  });

  it('never silently falls back to mock data when a real API request fails', async () => {
    setMockModeOverride(false);
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Network failure'));

    await expect(apiClient.get('/teams/')).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      isNetworkError: true,
    });
  });

  it('renders DEVELOPMENT MOCK MODE indicator only when mock mode is enabled', () => {
    setMockModeOverride(false);
    const { rerender } = render(<MockModeBanner />);
    expect(screen.queryByText('DEVELOPMENT MOCK MODE')).not.toBeInTheDocument();

    setMockModeOverride(true);
    rerender(<MockModeBanner />);
    expect(screen.getByText('DEVELOPMENT MOCK MODE')).toBeInTheDocument();
  });

  it('supports login, dashboard metrics, team creation, project creation, task creation, and task filtering in mock mode', async () => {
    setMockModeOverride(true);
    const user = userEvent.setup();

    const { rerender } = render(
      <MemoryRouter>
        <AppProviders>
          <LoginPage />
        </AppProviders>
      </MemoryRouter>,
    );

    expect(await screen.findByText('DEVELOPMENT MOCK MODE')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Email'), MOCK_DEMO_CREDENTIALS.email);
    await user.type(screen.getByLabelText('Password'), MOCK_DEMO_CREDENTIALS.password);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(tokenStorage.getToken()).toBeTruthy();
    });

    rerender(
      <MemoryRouter>
        <AppProviders>
          <OverviewPage />
        </AppProviders>
      </MemoryRouter>,
    );

    // Wait for seeded dashboard data to load
    await waitFor(() => {
      expect(screen.getByText('Welcome back, maya_fe')).toBeInTheDocument();
      expect(screen.getByText('Active Projects (3)')).toBeInTheDocument();
    });

    // Seeded: 3 tasks assigned to maya_fe, 4 total tasks, 1 done, 1 in_progress
    expect(screen.getByText('My Tasks (3)')).toBeInTheDocument();
    expect(screen.getByText('Task progress (1/3 completed)')).toBeInTheDocument();

    // Filter My Tasks by status
    await user.click(screen.getByRole('tab', { name: 'done (1)' }));
    expect(
      screen.getByText('Implement centralized API error normalization'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Wire My Tasks status filtering and dashboard metrics'),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'All (3)' }));

    // Create a new team
    await user.click(screen.getAllByRole('button', { name: /Create Team/i })[0]);
    await user.type(screen.getByLabelText('Team name'), 'QA Readiness');
    await user.click(screen.getByRole('button', { name: 'Create team' }));

    await waitFor(() => {
      expect(screen.getByText(/Active workspace: QA Readiness \(owner\)/i)).toBeInTheDocument();
    });

    // Create a new project inside QA Readiness
    await user.click(screen.getAllByRole('button', { name: /Create Project/i })[0]);
    await user.type(screen.getByLabelText('Project name'), 'Zero Task Service');
    await user.click(screen.getByRole('button', { name: 'Create project' }));

    await waitFor(() => {
      expect(screen.getByText('Active Projects (4)')).toBeInTheDocument();
    });

    // Create a new task assigned to maya_fe
    await user.click(screen.getByRole('button', { name: /Create Task/i }));
    await user.type(screen.getByLabelText('Task title'), 'Write readiness integration tests');
    await user.selectOptions(screen.getByLabelText('Assignee'), '1');
    await user.click(screen.getByRole('button', { name: 'Create task' }));

    await waitFor(() => {
      expect(screen.getByText('Write readiness integration tests')).toBeInTheDocument();
      expect(screen.getByText('My Tasks (4)')).toBeInTheDocument();
    });
  }, 25000);

  it('renders empty workspace state in mock mode when user has no teams', async () => {
    setMockModeOverride(true);
    resetMockStore({
      teams: [],
      members: [],
      projects: [],
      tasks: [],
      messages: [],
    });

    // Sign in seeded user via mock endpoint
    const tokenResp = await apiClient.post<{ access_token: string }>(
      '/auth/login',
      MOCK_DEMO_CREDENTIALS,
      { authenticated: false },
    );
    tokenStorage.setToken(tokenResp.access_token);

    render(
      <MemoryRouter>
        <AppProviders>
          <OverviewPage />
        </AppProviders>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        screen.getByText('Create your first team to start collaborating.'),
      ).toBeInTheDocument();
    });
  });

  it('enforces backend permission and conflict errors in mock API layer', async () => {
    setMockModeOverride(true);
    const tokenResp = await apiClient.post<{ access_token: string }>(
      '/auth/login',
      MOCK_DEMO_CREDENTIALS,
      { authenticated: false },
    );
    tokenStorage.setToken(tokenResp.access_token);

    // maya_fe (user 1) is only 'member' of team 2 (project 103), so PUT /projects/103 must 403
    await expect(
      apiClient.put('/projects/103', { name: 'Unauthorized Edit' }),
    ).rejects.toBeInstanceOf(ApiError);

    await expect(
      apiClient.put('/projects/103', { name: 'Unauthorized Edit' }),
    ).rejects.toMatchObject({ status: 403 });

    // Adding an already-present team member to team 1 must 409
    await expect(
      apiClient.post('/teams/1/members', { email: 'alex@syncmind.dev' }),
    ).rejects.toMatchObject({ status: 409 });
  });
});
