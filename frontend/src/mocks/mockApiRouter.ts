import type {
  AIChatRequest,
  AIChatResponse,
  AICodeChangeExplanationResponse,
  AIDiscussionSummaryResponse,
  AIExplainCodeChangesRequest,
  AIGenerateTasksRequest,
  AIHealthResponse,
  AIMissingComponentsResponse,
  AIProgressAnalysisResponse,
  AIRepositoryAnalysisResponse,
  AIRepositoryAnalyzeRequest,
  AISuggestedTaskItem,
  AISummarizeRequest,
  AISyncContextRequest,
  AISyncContextResponse,
  AITaskSuggestionResponse,
  GitHubActivityResponse,
  GitHubRepoFileResponse,
  GitHubRepositoryResponse,
  GitHubRepoTreeResponse,
  MessageResponse,
  ProjectCreateRequest,
  ProjectDetailResponse,
  ProjectResponse,
  ProjectUpdateRequest,
  TaskCreateRequest,
  TaskResponse,
  TaskUpdateRequest,
  TeamCreateRequest,
  TeamDetailResponse,
  TeamMemberAddRequest,
  TeamMemberResponse,
  TeamSummaryResponse,
  TokenResponse,
  UserLoginRequest,
  UserRegisterRequest,
  UserResponse,
} from '../types/api';
import { ApiError } from '../utils/errorParser';
import {
  validateEmail,
  validateGitHubRepoUrl,
  validateProjectName,
  validateRegisterPassword,
  validateTaskTitle,
  validateTeamName,
  validateUsername,
} from '../utils/validators';
import {
  MOCK_GITHUB_ACTIVITY,
  MOCK_GITHUB_REPO_FILES,
  MOCK_GITHUB_REPO_TREES,
  MOCK_GITHUB_REPOS,
  type MockUserRecord,
} from './mockSeedData';
import {
  createMockJwt,
  getMockStore,
  parseMockJwtUserId,
} from './mockStore';

let mockLatencyMs = 40;
let mockAiFailureMessage: string | null = null;
let mockGitHubErrorMessage: string | null = null;

export function setMockLatencyMs(ms: number): void {
  mockLatencyMs = Math.max(0, ms);
}

export function setMockAiFailure(message: string | null): void {
  mockAiFailureMessage = message;
}

export function setMockGitHubError(message: string | null): void {
  mockGitHubErrorMessage = message;
}

function delay(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function toPublicUser(user: MockUserRecord): UserResponse {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    created_at: user.created_at,
  };
}

function requireUser(headers: Headers): MockUserRecord {
  const userId = parseMockJwtUserId(headers.get('Authorization'));
  if (!userId) {
    throw new ApiError('Not authenticated.', { status: 401 });
  }
  const user = getMockStore().users.find((u) => u.id === userId);
  if (!user) {
    throw new ApiError('Could not validate credentials.', { status: 401 });
  }
  return user;
}

function requireTeamMember(teamId: number, userId: number) {
  const store = getMockStore();
  const team = store.teams.find((t) => t.id === teamId);
  if (!team) {
    throw new ApiError('Team not found.', { status: 404 });
  }
  const membership = store.members.find(
    (m) => m.team_id === teamId && m.user_id === userId,
  );
  if (!membership) {
    throw new ApiError('You are not a member of this team.', { status: 403 });
  }
  return { team, membership };
}

function requireTeamOwner(teamId: number, userId: number) {
  const result = requireTeamMember(teamId, userId);
  if (result.membership.role !== 'owner') {
    throw new ApiError('Only team owners can perform this action.', { status: 403 });
  }
  return result;
}

function requireProjectMember(projectId: number, userId: number) {
  const store = getMockStore();
  const project = store.projects.find((p) => p.id === projectId);
  if (!project) {
    throw new ApiError('Project not found.', { status: 404 });
  }
  const { team, membership } = requireTeamMember(project.team_id, userId);
  return { project, team, membership };
}

export async function handleMockApiRequest<T>(
  method: string,
  pathWithQuery: string,
  options: {
    headers: Headers;
    body?: unknown;
    onUnauthorized?: () => void;
  },
): Promise<T> {
  await delay(mockLatencyMs);

  const upperMethod = method.toUpperCase();
  const [rawPath, rawQuery = ''] = pathWithQuery.split('?');
  const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const query = new URLSearchParams(rawQuery);
  const store = getMockStore();

  try {
    // Health
    if (upperMethod === 'GET' && path === '/health') {
      return { status: 'healthy' } as T;
    }

    // Auth
    if (upperMethod === 'POST' && path === '/auth/register') {
      const payload = (options.body ?? {}) as UserRegisterRequest;
      const uErr = validateUsername(payload.username ?? '');
      const eErr = validateEmail(payload.email ?? '');
      const pErr = validateRegisterPassword(payload.password ?? '');
      if (uErr || eErr || pErr) {
        throw new ApiError(uErr || eErr || pErr || 'Validation failed.', {
          status: 422,
          fieldErrors: {
            ...(uErr ? { username: uErr } : {}),
            ...(eErr ? { email: eErr } : {}),
            ...(pErr ? { password: pErr } : {}),
          },
        });
      }

      const normalizedEmail = payload.email.trim().toLowerCase();
      const trimmedUsername = payload.username.trim();
      if (store.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        throw new ApiError('Email is already registered.', { status: 409 });
      }
      if (store.users.some((u) => u.username.toLowerCase() === trimmedUsername.toLowerCase())) {
        throw new ApiError('Username is already taken.', { status: 409 });
      }

      const created: MockUserRecord = {
        id: ++store.nextId,
        username: trimmedUsername,
        email: normalizedEmail,
        password: payload.password,
        created_at: new Date().toISOString(),
      };
      store.users.push(created);
      return toPublicUser(created) as T;
    }

    if (upperMethod === 'POST' && path === '/auth/login') {
      const payload = (options.body ?? {}) as UserLoginRequest;
      const normalizedEmail = (payload.email ?? '').trim().toLowerCase();
      const user = store.users.find(
        (u) => u.email.toLowerCase() === normalizedEmail && u.password === payload.password,
      );
      if (!user) {
        throw new ApiError('Invalid email or password.', { status: 401 });
      }
      const tokenResp: TokenResponse = {
        access_token: createMockJwt(user.id),
        token_type: 'bearer',
      };
      return tokenResp as T;
    }

    if (upperMethod === 'GET' && path === '/auth/me') {
      const user = requireUser(options.headers);
      return toPublicUser(user) as T;
    }

    // Teams
    if (upperMethod === 'GET' && path === '/teams/') {
      const user = requireUser(options.headers);
      const list: TeamSummaryResponse[] = store.members
        .filter((m) => m.user_id === user.id)
        .map((m) => {
          const team = store.teams.find((t) => t.id === m.team_id)!;
          return {
            id: team.id,
            name: team.name,
            description: team.description,
            role: m.role,
            created_at: team.created_at,
          };
        });
      return list as T;
    }

    if (upperMethod === 'POST' && path === '/teams/') {
      const user = requireUser(options.headers);
      const payload = (options.body ?? {}) as TeamCreateRequest;
      const nameErr = validateTeamName(payload.name ?? '');
      if (nameErr) {
        throw new ApiError(nameErr, { status: 422, fieldErrors: { name: nameErr } });
      }
      const now = new Date().toISOString();
      const team = {
        id: ++store.nextId,
        name: payload.name.trim(),
        description: payload.description?.trim() ? payload.description.trim() : null,
        created_at: now,
      };
      store.teams.unshift(team);
      store.members.push({
        team_id: team.id,
        user_id: user.id,
        role: 'owner',
        joined_at: now,
      });
      const summary: TeamSummaryResponse = {
        ...team,
        role: 'owner',
      };
      return summary as T;
    }

    const teamDetailMatch = path.match(/^\/teams\/(\d+)$/);
    if (upperMethod === 'GET' && teamDetailMatch) {
      const user = requireUser(options.headers);
      const teamId = Number(teamDetailMatch[1]);
      const { team, membership } = requireTeamMember(teamId, user.id);
      const members: TeamMemberResponse[] = store.members
        .filter((m) => m.team_id === teamId)
        .map((m) => {
          const memberUser = store.users.find((u) => u.id === m.user_id)!;
          return {
            user_id: memberUser.id,
            username: memberUser.username,
            email: memberUser.email,
            role: m.role,
            joined_at: m.joined_at,
          };
        });
      const detail: TeamDetailResponse = {
        id: team.id,
        name: team.name,
        description: team.description,
        role: membership.role,
        created_at: team.created_at,
        members,
      };
      return detail as T;
    }

    const teamAddMemberMatch = path.match(/^\/teams\/(\d+)\/members$/);
    if (upperMethod === 'POST' && teamAddMemberMatch) {
      const user = requireUser(options.headers);
      const teamId = Number(teamAddMemberMatch[1]);
      requireTeamOwner(teamId, user.id);
      const payload = (options.body ?? {}) as TeamMemberAddRequest;
      const targetEmail = (payload.email ?? '').trim().toLowerCase();
      const targetUser = store.users.find((u) => u.email.toLowerCase() === targetEmail);
      if (!targetUser) {
        throw new ApiError('User not found.', { status: 404 });
      }
      if (store.members.some((m) => m.team_id === teamId && m.user_id === targetUser.id)) {
        throw new ApiError('User is already a member of this team.', { status: 409 });
      }
      const joinedAt = new Date().toISOString();
      store.members.push({
        team_id: teamId,
        user_id: targetUser.id,
        role: 'member',
        joined_at: joinedAt,
      });
      const resp: TeamMemberResponse = {
        user_id: targetUser.id,
        username: targetUser.username,
        email: targetUser.email,
        role: 'member',
        joined_at: joinedAt,
      };
      return resp as T;
    }

    const teamRemoveMemberMatch = path.match(/^\/teams\/(\d+)\/members\/(\d+)$/);
    if (upperMethod === 'DELETE' && teamRemoveMemberMatch) {
      const user = requireUser(options.headers);
      const teamId = Number(teamRemoveMemberMatch[1]);
      const targetUserId = Number(teamRemoveMemberMatch[2]);
      requireTeamOwner(teamId, user.id);
      const idx = store.members.findIndex(
        (m) => m.team_id === teamId && m.user_id === targetUserId,
      );
      if (idx === -1) {
        throw new ApiError('Team member not found.', { status: 404 });
      }
      const target = store.members[idx];
      const ownerCount = store.members.filter(
        (m) => m.team_id === teamId && m.role === 'owner',
      ).length;
      if (targetUserId === user.id && target.role === 'owner' && ownerCount <= 1) {
        throw new ApiError(
          'Cannot remove yourself because you are the only owner of the team.',
          { status: 400 },
        );
      }
      store.members.splice(idx, 1);
      return undefined as T;
    }

    // Projects
    if (upperMethod === 'GET' && path === '/projects/') {
      const user = requireUser(options.headers);
      const teamIdParam = query.get('team_id');
      if (teamIdParam) {
        const teamId = Number(teamIdParam);
        requireTeamMember(teamId, user.id);
        return store.projects.filter((p) => p.team_id === teamId) as T;
      }
      const memberTeamIds = new Set(
        store.members.filter((m) => m.user_id === user.id).map((m) => m.team_id),
      );
      return store.projects.filter((p) => memberTeamIds.has(p.team_id)) as T;
    }

    if (upperMethod === 'POST' && path === '/projects/') {
      const user = requireUser(options.headers);
      const payload = (options.body ?? {}) as ProjectCreateRequest;
      requireTeamMember(payload.team_id, user.id);
      const nameErr = validateProjectName(payload.name ?? '');
      const ghErr = validateGitHubRepoUrl(payload.github_repo_url ?? '');
      if (nameErr || ghErr) {
        throw new ApiError(nameErr || ghErr || 'Validation failed.', {
          status: 422,
          fieldErrors: {
            ...(nameErr ? { name: nameErr } : {}),
            ...(ghErr ? { github_repo_url: ghErr } : {}),
          },
        });
      }
      const project: ProjectResponse = {
        id: ++store.nextId,
        team_id: payload.team_id,
        name: payload.name.trim(),
        description: payload.description?.trim() ? payload.description.trim() : null,
        github_repo_url: payload.github_repo_url?.trim()
          ? payload.github_repo_url.trim()
          : null,
        created_at: new Date().toISOString(),
      };
      store.projects.unshift(project);
      return project as T;
    }

    const projectMatch = path.match(/^\/projects\/(\d+)$/);
    if (projectMatch) {
      const user = requireUser(options.headers);
      const projectId = Number(projectMatch[1]);
      if (upperMethod === 'GET') {
        const { project, team } = requireProjectMember(projectId, user.id);
        const detail: ProjectDetailResponse = {
          ...project,
          team: {
            id: team.id,
            name: team.name,
            description: team.description,
            created_at: team.created_at,
          },
        };
        return detail as T;
      }
      if (upperMethod === 'PUT') {
        const { project } = requireProjectMember(projectId, user.id);
        requireTeamOwner(project.team_id, user.id);
        const payload = (options.body ?? {}) as ProjectUpdateRequest;
        if (payload.name !== undefined) {
          const nameErr = validateProjectName(payload.name);
          if (nameErr) {
            throw new ApiError(nameErr, { status: 422, fieldErrors: { name: nameErr } });
          }
          project.name = payload.name.trim();
        }
        if (payload.description !== undefined) {
          project.description = payload.description?.trim()
            ? payload.description.trim()
            : null;
        }
        if (payload.github_repo_url !== undefined) {
          const ghErr = validateGitHubRepoUrl(payload.github_repo_url ?? '');
          if (ghErr) {
            throw new ApiError(ghErr, {
              status: 422,
              fieldErrors: { github_repo_url: ghErr },
            });
          }
          project.github_repo_url = payload.github_repo_url?.trim()
            ? payload.github_repo_url.trim()
            : null;
        }
        return { ...project } as T;
      }
      if (upperMethod === 'DELETE') {
        const { project } = requireProjectMember(projectId, user.id);
        requireTeamOwner(project.team_id, user.id);
        store.projects = store.projects.filter((p) => p.id !== projectId);
        store.tasks = store.tasks.filter((t) => t.project_id !== projectId);
        store.messages = store.messages.filter((m) => m.project_id !== projectId);
        return undefined as T;
      }
    }

    // Tasks
    const tasksCollectionMatch = path.match(/^\/projects\/(\d+)\/tasks$/);
    if (tasksCollectionMatch) {
      const user = requireUser(options.headers);
      const projectId = Number(tasksCollectionMatch[1]);
      const { project } = requireProjectMember(projectId, user.id);

      if (upperMethod === 'GET') {
        const statusFilter = query.get('status');
        const assignedToFilter = query.get('assigned_to');
        const result = store.tasks.filter((t) => {
          if (t.project_id !== projectId) return false;
          if (statusFilter && t.status !== statusFilter) return false;
          if (assignedToFilter && t.assigned_to !== Number(assignedToFilter)) return false;
          return true;
        });
        return result as T;
      }

      if (upperMethod === 'POST') {
        const payload = (options.body ?? {}) as TaskCreateRequest;
        const titleErr = validateTaskTitle(payload.title ?? '');
        if (titleErr) {
          throw new ApiError(titleErr, { status: 422, fieldErrors: { title: titleErr } });
        }
        let assignee: TaskResponse['assignee'] = null;
        if (payload.assigned_to !== undefined && payload.assigned_to !== null) {
          const targetUser = store.users.find((u) => u.id === payload.assigned_to);
          if (!targetUser) {
            throw new ApiError('Assigned user not found.', { status: 404 });
          }
          const inTeam = store.members.some(
            (m) => m.team_id === project.team_id && m.user_id === targetUser.id,
          );
          if (!inTeam) {
            throw new ApiError("Assigned user must be a member of the project's team.", {
              status: 400,
            });
          }
          assignee = {
            id: targetUser.id,
            username: targetUser.username,
            email: targetUser.email,
          };
        }
        const task: TaskResponse = {
          id: ++store.nextId,
          project_id: projectId,
          created_by: user.id,
          assigned_to: payload.assigned_to ?? null,
          title: payload.title.trim(),
          description: payload.description?.trim() ? payload.description.trim() : null,
          status: payload.status ?? 'todo',
          priority: payload.priority ?? 'medium',
          due_date: payload.due_date ?? null,
          created_at: new Date().toISOString(),
          assignee,
        };
        store.tasks.unshift(task);
        return task as T;
      }
    }

    const taskItemMatch = path.match(/^\/projects\/(\d+)\/tasks\/(\d+)$/);
    if (taskItemMatch) {
      const user = requireUser(options.headers);
      const projectId = Number(taskItemMatch[1]);
      const taskId = Number(taskItemMatch[2]);
      const { project, membership } = requireProjectMember(projectId, user.id);
      const task = store.tasks.find((t) => t.id === taskId && t.project_id === projectId);
      if (!task) {
        throw new ApiError('Task not found.', { status: 404 });
      }
      if (upperMethod === 'GET') {
        return { ...task } as T;
      }
      if (upperMethod === 'PUT') {
        if (membership.role !== 'owner' && task.created_by !== user.id) {
          throw new ApiError(
            'Only the task creator or a team owner can update this task.',
            { status: 403 },
          );
        }
        const payload = (options.body ?? {}) as TaskUpdateRequest;
        if ('title' in payload) {
          const titleErr = validateTaskTitle(payload.title ?? '');
          if (titleErr) {
            throw new ApiError(titleErr, { status: 422, fieldErrors: { title: titleErr } });
          }
          task.title = (payload.title ?? '').trim();
        }
        if ('description' in payload) {
          task.description = payload.description?.trim() ? payload.description.trim() : null;
        }
        if ('status' in payload && payload.status) {
          task.status = payload.status;
        }
        if ('priority' in payload && payload.priority) {
          task.priority = payload.priority;
        }
        if ('due_date' in payload) {
          task.due_date = payload.due_date ?? null;
        }
        if ('assigned_to' in payload) {
          if (payload.assigned_to === null || payload.assigned_to === undefined) {
            task.assigned_to = null;
            task.assignee = null;
          } else {
            const targetUser = store.users.find((u) => u.id === payload.assigned_to);
            if (!targetUser) {
              throw new ApiError('Assigned user not found.', { status: 404 });
            }
            const inTeam = store.members.some(
              (m) => m.team_id === project.team_id && m.user_id === targetUser.id,
            );
            if (!inTeam) {
              throw new ApiError("Assigned user must be a member of the project's team.", {
                status: 400,
              });
            }
            task.assigned_to = targetUser.id;
            task.assignee = {
              id: targetUser.id,
              username: targetUser.username,
              email: targetUser.email,
            };
          }
        }
        return { ...task } as T;
      }
      if (upperMethod === 'DELETE') {
        if (membership.role !== 'owner' && task.created_by !== user.id) {
          throw new ApiError(
            'Only the task creator or a team owner can delete this task.',
            { status: 403 },
          );
        }
        store.tasks = store.tasks.filter((t) => t.id !== taskId);
        return undefined as T;
      }
    }

    // Messages
    const messagesMatch = path.match(/^\/projects\/(\d+)\/messages$/);
    if (upperMethod === 'GET' && messagesMatch) {
      const user = requireUser(options.headers);
      const projectId = Number(messagesMatch[1]);
      requireProjectMember(projectId, user.id);
      const limit = Number(query.get('limit') ?? 50);
      const offset = Number(query.get('offset') ?? 0);
      const filtered: MessageResponse[] = store.messages
        .filter((m) => m.project_id === projectId)
        .slice(offset, offset + limit);
      return filtered as T;
    }

    // GitHub
    const githubMatch = path.match(/^\/projects\/(\d+)\/github$/);
    if (upperMethod === 'GET' && githubMatch) {
      const user = requireUser(options.headers);
      const projectId = Number(githubMatch[1]);
      const { project } = requireProjectMember(projectId, user.id);
      if (mockGitHubErrorMessage) {
        throw new ApiError(mockGitHubErrorMessage, { status: 502 });
      }
      if (!project.github_repo_url) {
        throw new ApiError('No GitHub repository URL is linked to this project.', {
          status: 400,
        });
      }
      const seededRepo = MOCK_GITHUB_REPOS[projectId];
      const matchesSeedUrl =
        seededRepo &&
        seededRepo.html_url.toLowerCase() === project.github_repo_url.trim().toLowerCase();
      const repo: GitHubRepositoryResponse = matchesSeedUrl
        ? seededRepo
        : {
            name: project.name.toLowerCase().replace(/\s+/g, '-'),
            full_name: project.github_repo_url
              .trim()
              .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
              .replace(/\.git$/i, ''),
            description: project.description,
            html_url: project.github_repo_url,
            default_branch: 'main',
            visibility: 'public',
            stars_count: 0,
            open_issues_count: 0,
            updated_at: project.created_at,
          };
      return repo as T;
    }

    const githubActivityMatch = path.match(/^\/projects\/(\d+)\/github\/activity$/);
    if (upperMethod === 'GET' && githubActivityMatch) {
      const user = requireUser(options.headers);
      const projectId = Number(githubActivityMatch[1]);
      const { project } = requireProjectMember(projectId, user.id);
      if (mockGitHubErrorMessage) {
        throw new ApiError(mockGitHubErrorMessage, { status: 502 });
      }
      if (!project.github_repo_url) {
        throw new ApiError('No GitHub repository URL is linked to this project.', {
          status: 400,
        });
      }
      const rawLimit = query.get('limit');
      const parsedLimit = rawLimit === null ? 10 : Number(rawLimit);
      if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 30) {
        throw new ApiError('limit must be an integer between 1 and 30.', {
          status: 422,
          fieldErrors: { limit: 'limit must be an integer between 1 and 30.' },
        });
      }

      const baseActivity = MOCK_GITHUB_ACTIVITY[projectId];
      const repoSlug = project.github_repo_url
        .trim()
        .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
        .replace(/\.git$/i, '');

      const activity: GitHubActivityResponse = baseActivity
        ? {
            repo_name: repoSlug || baseActivity.repo_name,
            commits: baseActivity.commits.slice(0, parsedLimit),
            pull_requests: baseActivity.pull_requests.slice(0, parsedLimit),
            issues: baseActivity.issues.slice(0, parsedLimit),
          }
        : {
            repo_name: repoSlug,
            commits: [],
            pull_requests: [],
            issues: [],
          };
      return activity as T;
    }

    const githubTreeMatch = path.match(/^\/projects\/(\d+)\/github\/tree$/);
    if (upperMethod === 'GET' && githubTreeMatch) {
      const user = requireUser(options.headers);
      const projectId = Number(githubTreeMatch[1]);
      const { project } = requireProjectMember(projectId, user.id);
      if (mockGitHubErrorMessage) {
        throw new ApiError(mockGitHubErrorMessage, { status: 502 });
      }
      if (!project.github_repo_url) {
        throw new ApiError('No GitHub repository URL is linked to this project.', {
          status: 400,
        });
      }
      const seededTree = MOCK_GITHUB_REPO_TREES[projectId];
      const repoSlug = project.github_repo_url
        .trim()
        .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
        .replace(/\.git$/i, '');
      const response: GitHubRepoTreeResponse = seededTree ?? {
        repo_name: repoSlug,
        branch: 'main',
        head_sha: '0000000000000000000000000000000000000000',
        truncated: false,
        total_files: 0,
        returned_files: 0,
        top_directories: [],
        languages: [],
        manifests: [],
        entries: [],
        health_indicators: {
          has_readme: false,
          has_tests: false,
          has_ci_config: false,
          has_manifest: false,
          has_env_example: false,
          sensitive_paths_detected: [],
          total_files_scanned: 0,
        },
        cached: false,
      };
      return response as T;
    }

    const githubFileMatch = path.match(/^\/projects\/(\d+)\/github\/file$/);
    if (upperMethod === 'GET' && githubFileMatch) {
      const user = requireUser(options.headers);
      const projectId = Number(githubFileMatch[1]);
      const { project } = requireProjectMember(projectId, user.id);
      if (mockGitHubErrorMessage) {
        throw new ApiError(mockGitHubErrorMessage, { status: 502 });
      }
      if (!project.github_repo_url) {
        throw new ApiError('No GitHub repository URL is linked to this project.', {
          status: 400,
        });
      }
      const requestedPath = (query.get('path') ?? '').trim().replace(/\\/g, '/');
      if (
        !requestedPath ||
        requestedPath.includes('..') ||
        requestedPath.startsWith('/') ||
        requestedPath.includes('\0')
      ) {
        throw new ApiError('Invalid repository file path.', { status: 400 });
      }
      const lower = requestedPath.toLowerCase();
      const basename = lower.split('/').pop() ?? '';
      const isSensitive =
        basename === '.env' ||
        (basename.startsWith('.env.') &&
          !['.env.example', '.env.sample', '.env.template'].includes(basename)) ||
        basename.endsWith('.pem') ||
        basename.endsWith('.key') ||
        lower.includes('secret') ||
        lower.includes('credential');
      const repoSlug =
        MOCK_GITHUB_REPO_TREES[projectId]?.repo_name ??
        project.github_repo_url
          .trim()
          .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
          .replace(/\.git$/i, '');

      if (isSensitive) {
        const redactedResp: GitHubRepoFileResponse = {
          repo_name: repoSlug,
          branch: MOCK_GITHUB_REPO_TREES[projectId]?.branch ?? 'main',
          path: requestedPath,
          size: 0,
          truncated: false,
          redacted: true,
          content: '[Content redacted: sensitive file path is excluded from AI and UI inspection.]',
        };
        return redactedResp as T;
      }

      const fileMap = MOCK_GITHUB_REPO_FILES[projectId] ?? {};
      let content = fileMap[requestedPath];
      if (content === undefined) {
        const treeEntry = MOCK_GITHUB_REPO_TREES[projectId]?.entries.find(
          (entry) => entry.path === requestedPath && !entry.is_sensitive,
        );
        if (!treeEntry) {
          throw new ApiError(`File "${requestedPath}" was not found in mock repository snapshot.`, {
            status: 404,
          });
        }
        content = `# Mock preview for ${requestedPath}\n# Development mock file inspection (${treeEntry.size} bytes)\n`;
      }
      const fileResp: GitHubRepoFileResponse = {
        repo_name: repoSlug,
        branch: MOCK_GITHUB_REPO_TREES[projectId]?.branch ?? 'main',
        path: requestedPath,
        size: content.length,
        truncated: false,
        redacted: false,
        content,
      };
      return fileResp as T;
    }

    // AI
    if (upperMethod === 'GET' && path === '/ai/health') {
      requireUser(options.headers);
      if (mockAiFailureMessage) {
        const degraded: AIHealthResponse = {
          status: 'unavailable',
          configured: true,
          reachable: false,
          detail: mockAiFailureMessage,
          upstream_status_code: 502,
          upstream_payload: null,
        };
        return degraded as T;
      }
      const health: AIHealthResponse = {
        status: 'healthy',
        configured: true,
        reachable: true,
        detail: 'Development mock AI router active (no live FastAPI/LLM call made).',
        upstream_status_code: 200,
        upstream_payload: { status: 'ok', provider: 'mock' },
      };
      return health as T;
    }

    const aiMatch = path.match(
      /^\/projects\/(\d+)\/ai\/(context|chat|tasks\/generate|progress|summarize|gaps|github\/explain|repository\/analyze)$/,
    );
    if (upperMethod === 'POST' && aiMatch) {
      const user = requireUser(options.headers);
      const projectId = Number(aiMatch[1]);
      const action = aiMatch[2];
      const { project } = requireProjectMember(projectId, user.id);

      if (mockAiFailureMessage) {
        throw new ApiError(mockAiFailureMessage, { status: 502 });
      }

      const projTasks = store.tasks.filter((t) => t.project_id === projectId);
      const projMessages = store.messages.filter((m) => m.project_id === projectId);
      const ghActivity = MOCK_GITHUB_ACTIVITY[projectId];
      const done = projTasks.filter((t) => t.status === 'done');
      const inProgress = projTasks.filter((t) => t.status === 'in_progress');
      const todo = projTasks.filter((t) => t.status === 'todo');

      if (action === 'context') {
        const payload = (options.body ?? {}) as AISyncContextRequest;
        const synced: AISyncContextResponse = {
          project_id: `proj-${projectId}`,
          project_name: project.name,
          synced: Boolean(payload.channel_id ?? 'general'),
        };
        return synced as T;
      }

      if (action === 'chat') {
        const payload = (options.body ?? {}) as AIChatRequest;
        const question = (payload.question ?? '').trim();
        const channelId = (payload.channel_id ?? 'general').trim() || 'general';
        if (!question) {
          throw new ApiError('Question must not be empty.', {
            status: 422,
            fieldErrors: { question: 'Question must not be empty.' },
          });
        }
        if (question.length > 4000) {
          throw new ApiError('Question must be at most 4000 characters.', {
            status: 422,
            fieldErrors: { question: 'Question must be at most 4000 characters.' },
          });
        }

        const qLower = question.toLowerCase();
        const repoTree = MOCK_GITHUB_REPO_TREES[projectId];
        const repoFiles = MOCK_GITHUB_REPO_FILES[projectId] ?? {};
        const sampledRepoPaths = Object.keys(repoFiles);

        let topicAnswer = `Project "${project.name}" currently tracks ${projTasks.length} task(s) (${done.length} done, ${inProgress.length} in_progress, ${todo.length} todo) and ${projMessages.length} team message(s).`;
        if (payload.include_repo_context && repoTree) {
          const focusList = (payload.focus_paths ?? []).filter((p) => p in repoFiles);
          const referenced = focusList.length > 0 ? focusList : sampledRepoPaths.slice(0, 3);
          topicAnswer = `Codebase-grounded answer for ${repoTree.repo_name} (${repoTree.branch}@${repoTree.head_sha.slice(0, 7)}): inspected ${referenced.join(', ') || 'repository structure'}. ${topicAnswer}`;
        } else if (qLower.includes('architecture')) {
          topicAnswer = `Architecture summary for ${project.name}: Backend AI context bridges project metadata ("${project.description ?? 'No description'}"), PostgreSQL tasks, team discussions, and FastAPI -> AI microservice orchestration.`;
        } else if (qLower.includes('bottleneck') || qLower.includes('blocker') || qLower.includes('risk')) {
          topicAnswer =
            todo.length > 0 || inProgress.length > 0
              ? `Potential bottlenecks in ${project.name}: ${todo.length} task(s) queued in todo and ${inProgress.length} active in_progress task(s) (${inProgress.map((t) => `"${t.title}"`).join(', ') || 'none'}).`
              : `No active bottlenecks detected among tracked tasks in ${project.name}.`;
        } else if (qLower.includes('progress') || qLower.includes('analyze')) {
          const pct = projTasks.length > 0 ? Math.round((done.length / projTasks.length) * 100) : 0;
          topicAnswer = `${project.name} completion stands at ${pct}% (${done.length}/${projTasks.length} tasks done). Recent activity includes ${projMessages.length} discussion message(s)${ghActivity ? ` and ${ghActivity.commits.length} recent commit(s) on ${ghActivity.repo_name}` : ''}.`;
        }

        const repoCitations =
          payload.include_repo_context && repoTree
            ? sampledRepoPaths.slice(0, 2).map((filePath) => {
                const firstLine = (repoFiles[filePath] ?? '').split('\n')[0] ?? '';
                return {
                  source_type: 'repo_file',
                  snippet: `[${filePath}] 1: ${firstLine.slice(0, 120)}`,
                  score: 1.42,
                };
              })
            : [];

        const chatResponse: AIChatResponse = {
          answer: `[Development Mock AI] Response for "${project.name}" (#${channelId}): ${topicAnswer}`,
          project_id: `proj-${projectId}`,
          channel_id: channelId,
          provider: 'mock',
          citations: [
            ...repoCitations,
            ...(projTasks.length > 0 ? [`Tasks tracked: ${projTasks.length}`] : []),
            ...(projMessages.length > 0 ? [`Messages indexed: ${projMessages.length}`] : []),
            ...(ghActivity ? [`Repo: ${ghActivity.repo_name}`] : []),
          ],
          suggested_followups: [
            'Identify current task bottlenecks',
            'Summarize recent team discussions',
            'What architecture notes does this project rely on?',
          ],
        };
        return chatResponse as T;
      }

      if (action === 'tasks/generate') {
        const payload = (options.body ?? {}) as AIGenerateTasksRequest;
        const maxTasks = payload.max_tasks ?? 6;
        if (!Number.isInteger(maxTasks) || maxTasks < 1 || maxTasks > 20) {
          throw new ApiError('max_tasks must be between 1 and 20.', {
            status: 422,
            fieldErrors: { max_tasks: 'max_tasks must be between 1 and 20.' },
          });
        }
        const focus = payload.focus_area?.trim();
        const focusSuffix = focus ? ` (${focus})` : '';

        const catalog: AISuggestedTaskItem[] = [
          {
            title: `Add integration tests for ${project.name}${focusSuffix}`,
            description: `Cover end-to-end API error and success states for ${project.name}.`,
            role: 'Integration/Testing',
            priority: 'high',
            rationale: 'Ensures regression safety across API and frontend boundaries.',
          },
          {
            title: `Document API contracts & edge cases for ${project.name}${focusSuffix}`,
            description: 'Keep request/response DTOs synchronized between FastAPI and React.',
            role: 'Backend',
            priority: 'medium',
            rationale: 'Prevents schema drift during collaborative sprints.',
          },
          {
            title: `Refine responsive workspace UX for ${project.name}${focusSuffix}`,
            description: 'Audit mobile breakpoints, keyboard navigation, and empty states.',
            role: 'Frontend',
            priority: 'medium',
            rationale: 'Maintains consistent developer usability on smaller screens.',
          },
          {
            title: `Benchmark AI context retrieval quality for ${project.name}${focusSuffix}`,
            description: 'Verify task and message chunks surface accurately in project prompts.',
            role: 'AI/ML',
            priority: 'low',
            rationale: 'Improves groundedness of generated summaries and suggestions.',
          },
        ];

        const tasks = catalog.slice(0, maxTasks);
        const createdIds: number[] = [];
        if (payload.auto_create) {
          for (const item of tasks) {
            const normalizedPriority =
              item.priority === 'high' || item.priority === 'low' ? item.priority : 'medium';
            const created: TaskResponse = {
              id: ++store.nextId,
              project_id: projectId,
              created_by: user.id,
              assigned_to: null,
              title: item.title.slice(0, 200),
              description: item.description,
              status: 'todo',
              priority: normalizedPriority,
              due_date: null,
              created_at: new Date().toISOString(),
              assignee: null,
            };
            store.tasks.unshift(created);
            createdIds.push(created.id);
          }
        }

        const suggestionResp: AITaskSuggestionResponse = {
          project_id: `proj-${projectId}`,
          tasks,
          created_task_ids: createdIds,
          provider: 'mock',
        };
        return suggestionResp as T;
      }

      if (action === 'progress') {
        const pct = projTasks.length > 0 ? Math.round((done.length / projTasks.length) * 100) : 0;
        const report: AIProgressAnalysisResponse = {
          project_id: `proj-${projectId}`,
          completion_percentage: pct,
          summary: `[Development Mock AI] Progress analysis for ${project.name}: ${done.length} of ${projTasks.length} tracked tasks are completed.`,
          completed_highlights: done.map((t) => t.title),
          in_progress_items: inProgress.map((t) => t.title),
          blockers_and_risks:
            todo.length > 0 ? [`${todo.length} task(s) remain in todo status.`] : [],
          next_steps:
            inProgress.length > 0
              ? [`Complete active task: ${inProgress[0].title}`]
              : ['Generate or prioritize the next sprint backlog items.'],
          provider: 'mock',
        };
        return report as T;
      }

      if (action === 'summarize') {
        const payload = (options.body ?? {}) as AISummarizeRequest;
        const channelId = (payload.channel_id ?? 'general').trim() || 'general';
        const authors = Array.from(new Set(projMessages.map((m) => m.user.username)));
        const summaryResp: AIDiscussionSummaryResponse = {
          summary:
            projMessages.length > 0
              ? `[Development Mock AI] Summarized ${projMessages.length} discussion message(s) in "${project.name}" (#${channelId}) from ${authors.join(', ')}.`
              : `[Development Mock AI] No team discussion messages found yet for "${project.name}" (#${channelId}).`,
          key_decisions:
            projMessages.length > 0
              ? projMessages.slice(0, 3).map((m) => `${m.user.username}: ${m.content}`)
              : ['No explicit decisions recorded in project messages yet.'],
          open_questions:
            todo.length > 0
              ? [`Confirm implementation plan for queued task "${todo[0].title}".`]
              : [],
          action_items:
            inProgress.length > 0
              ? inProgress.slice(0, 3).map((t) => `Continue work on "${t.title}"`)
              : ['Review generated task suggestions for upcoming milestones.'],
          provider: 'mock',
        };
        return summaryResp as T;
      }

      if (action === 'gaps') {
        const gapsResp: AIMissingComponentsResponse = {
          project_id: `proj-${projectId}`,
          summary: `[Development Mock AI] Gap assessment for ${project.name} based on ${projTasks.length} tasks and project metadata.`,
          missing_components: [
            ...(!project.github_repo_url
              ? [
                  {
                    component: 'Linked GitHub Repository',
                    category: 'Integration/Testing' as const,
                    severity: 'medium',
                    reason: 'No github_repo_url is configured on this project.',
                    recommended_action: 'Edit project settings to attach a public GitHub repository.',
                  },
                ]
              : []),
            ...(projMessages.length === 0
              ? [
                  {
                    component: 'Team Discussion Context',
                    category: 'General' as const,
                    severity: 'low',
                    reason: 'No project messages have been recorded yet.',
                    recommended_action: 'Post architecture decisions in project discussions to ground AI answers.',
                  },
                ]
              : []),
          ],
          provider: 'mock',
        };
        return gapsResp as T;
      }

      if (action === 'github/explain') {
        const payload = (options.body ?? {}) as AIExplainCodeChangesRequest;
        const rawDiff = (payload.raw_diff ?? '').trim();
        if (rawDiff.length > 50000) {
          throw new ApiError('raw_diff must be at most 50000 characters.', {
            status: 422,
            fieldErrors: { raw_diff: 'raw_diff must be at most 50000 characters.' },
          });
        }

        const commits = ghActivity?.commits ?? [];
        const prs = ghActivity?.pull_requests ?? [];
        const targetSha = payload.commit_sha?.trim().toLowerCase();
        const matchedCommit = targetSha
          ? commits.find((c) => c.sha.toLowerCase().startsWith(targetSha))
          : undefined;
        const effectiveDiff = rawDiff || matchedCommit?.diff_summary.trim() || '';
        const hasDiffMarkers = /^(diff --git|@@ |\+\+\+ |--- )/m.test(effectiveDiff);
        const contributors = Array.from(
          new Set((matchedCommit ? [matchedCommit] : commits).map((c) => c.author)),
        );

        if (!effectiveDiff && commits.length === 0 && prs.length === 0) {
          const emptyExplain: AICodeChangeExplanationResponse = {
            summary: `[Development Mock AI] Insufficient GitHub commit or diff data available for "${project.name}". Attach a public GitHub repository with commits to summarize recent changes.`,
            impact_by_role: {
              General: 'No commit activity or source diff was supplied for analysis.',
            },
            improvement_suggestions: [
              'Link a public GitHub repository URL with recent commits before requesting a summary.',
            ],
            potential_bugs_or_risks: [],
            provider: 'mock',
          };
          return emptyExplain as T;
        }

        const sourceBasis = hasDiffMarkers
          ? 'supplied diff patch and repository activity'
          : effectiveDiff || matchedCommit
            ? 'commit metadata only (no source-code diff available)'
            : `${commits.length} recent commit record(s) and ${prs.length} PR summary/summaries`;

        const explainResp: AICodeChangeExplanationResponse = {
          summary: `[Development Mock AI] Summary for ${project.name} based on ${sourceBasis}${contributors.length > 0 ? ` across contributors ${contributors.join(', ')}` : ''}.`,
          impact_by_role: {
            Frontend:
              (matchedCommit ?? commits[0])?.message ??
              'No frontend-specific commit message observed in sample.',
            Backend: prs[0]?.title
              ? `Tracked alongside PR #${prs[0].number}: ${prs[0].title}.`
              : 'No open pull request impact reported in returned metadata.',
            'Integration/Testing': hasDiffMarkers
              ? 'Patch hunks and changed files inspected; verify edge cases covered by automated tests.'
              : 'Review returned commit scope carefully; no source patch was provided for this commit.',
          },
          improvement_suggestions: hasDiffMarkers
            ? [
                'Confirm changed files include unit/regression test coverage for modified hunks.',
                ...(prs.length > 0
                  ? [`Review active pull request #${prs[0].number} (${prs[0].state}) before merging.`]
                  : []),
              ]
            : [
                'Inspect linked GitHub commits directly on github.com for line-by-line file diffs.',
                ...(prs.length > 0
                  ? [`Review active pull request #${prs[0].number} (${prs[0].state}) before merging.`]
                  : []),
              ],
          potential_bugs_or_risks: hasDiffMarkers
            ? ['Verify error-handling paths inside modified hunks.']
            : ['Explanation reflects commit messages/metadata only; verify code diffs on GitHub.'],
          provider: 'mock',
        };
        return explainResp as T;
      }

      if (action === 'repository/analyze') {
        if (!project.github_repo_url) {
          throw new ApiError('No GitHub repository URL is linked to this project.', {
            status: 400,
          });
        }
        const payload = (options.body ?? {}) as AIRepositoryAnalyzeRequest;
        const tree = MOCK_GITHUB_REPO_TREES[projectId];
        const fileMap = MOCK_GITHUB_REPO_FILES[projectId] ?? {};
        const availablePaths = Object.keys(fileMap);
        const validFocus = (payload.focus_paths ?? []).filter((p) =>
          tree ? tree.entries.some((e) => e.path === p && !e.is_sensitive) : false,
        );
        const sampled =
          payload.include_file_contents === false
            ? []
            : Array.from(new Set([...validFocus, ...availablePaths])).slice(0, 12);

        const repoSlug =
          tree?.repo_name ??
          project.github_repo_url
            .trim()
            .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
            .replace(/\.git$/i, '');

        const sensitivePaths = tree?.health_indicators.sensitive_paths_detected ?? [];
        const detSecurity = sensitivePaths.map((sPath) => ({
          title: 'Sensitive file committed in repository tree',
          severity: 'high',
          category: 'security',
          file_path: sPath,
          line_number: null,
          detail: `Repository tree contains sensitive path \`${sPath}\`.`,
          recommendation: 'Remove sensitive files from Git tracking and rotate exposed credentials.',
          source: 'deterministic' as const,
        }));

        const repoAnalysis: AIRepositoryAnalysisResponse = {
          project_id: `proj-${projectId}`,
          repo_name: repoSlug,
          branch: tree?.branch ?? 'main',
          head_sha: tree?.head_sha ?? '0000000000000000000000000000000000000000',
          analysis_scope: {
            total_tree_files: tree?.total_files ?? 0,
            analyzed_files_count: sampled.length,
            sampled_files: sampled,
            truncated: tree?.truncated ?? false,
            cached: Boolean(!payload.refresh_cache && tree),
          },
          architecture_summary:
            sampled.length > 0
              ? `[Development Mock AI] Architecture analysis for ${repoSlug} covering ${sampled.length} of ${tree?.total_files ?? sampled.length} files (${sampled.slice(0, 3).join(', ')}).`
              : `[Development Mock AI] Repository structure summary for ${repoSlug} (no source files sampled).`,
          detected_stack:
            projectId === 101
              ? ['React', 'TypeScript', 'React Router', 'Vite']
              : projectId === 102
                ? ['FastAPI', 'SQLAlchemy', 'Pydantic', 'Python']
                : ['Public GitHub Repository'],
          component_responsibilities: sampled.map(
            (p) => `${p}: sampled module analyzed in development mock mode.`,
          ),
          module_relationships:
            projectId === 101
              ? [
                  {
                    source: 'frontend/src/app/router.tsx',
                    targets: [
                      '../features/ai/pages/AiWorkspacePage',
                      '../features/github/pages/GitHubActivityPage',
                    ],
                    relationship: 'module_import',
                  },
                  {
                    source: 'frontend/src/features/ai/components/AiChatPanel.tsx',
                    targets: ['../services/aiService'],
                    relationship: 'module_import',
                  },
                ]
              : [
                  {
                    source: 'backend/app/main.py',
                    targets: ['fastapi', 'app.routers'],
                    relationship: 'python_import',
                  },
                ],
          external_dependencies:
            projectId === 101
              ? ['lucide-react', 'react', 'react-router-dom', 'typescript', 'vitest']
              : ['fastapi', 'httpx', 'pydantic', 'sqlalchemy'],
          code_quality_insights: [
            ...(sampled[0]
              ? [
                  {
                    title: 'Verify error boundary and schema validation coverage',
                    severity: 'low',
                    category: 'maintainability',
                    file_path: sampled[0],
                    line_number: 1,
                    detail: `[Development Mock AI] Review ${sampled[0]} boundaries against current API contracts.`,
                    recommendation: 'Maintain automated unit and integration tests for edge cases.',
                    source: 'ai' as const,
                  },
                ]
              : []),
          ],
          security_findings: [
            ...detSecurity,
            ...(sampled[1]
              ? [
                  {
                    title: 'Verify request/path validation on client boundary',
                    severity: 'medium',
                    category: 'input_validation',
                    file_path: sampled[1],
                    line_number: 1,
                    detail: `[Development Mock AI] Ensure ${sampled[1]} rejects malformed or unauthenticated inputs.`,
                    recommendation: 'Keep centralized API auth checks and redaction active.',
                    source: 'ai' as const,
                  },
                ]
              : []),
          ],
          health_indicators: {
            has_readme: tree?.health_indicators.has_readme ?? false,
            has_tests: tree?.health_indicators.has_tests ?? false,
            has_ci_config: tree?.health_indicators.has_ci_config ?? false,
            has_manifest: tree?.health_indicators.has_manifest ?? false,
            has_env_example: tree?.health_indicators.has_env_example ?? false,
            sensitive_paths_count: sensitivePaths.length,
            static_secret_hits: 0,
          },
          provider: 'mock',
        };
        return repoAnalysis as T;
      }
    }

    throw new ApiError(`Mock endpoint not implemented: ${upperMethod} ${path}`, {
      status: 404,
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && options.onUnauthorized) {
      options.onUnauthorized();
    }
    throw error;
  }
}
