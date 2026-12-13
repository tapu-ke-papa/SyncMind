import type {
  GitHubActivityResponse,
  GitHubRepoTreeResponse,
  GitHubRepositoryResponse,
  MessageResponse,
  ProjectResponse,
  TaskResponse,
  UserResponse,
} from '../types/api';

export interface MockUserRecord extends UserResponse {
  password: string;
}

export interface MockTeamRecord {
  id: number;
  name: string;
  description: string | null;
  created_at: string;
}

export interface MockTeamMemberRecord {
  team_id: number;
  user_id: number;
  role: 'owner' | 'member';
  joined_at: string;
}

export const MOCK_DEMO_CREDENTIALS = {
  email: 'maya@syncmind.dev',
  password: 'syncmind123',
} as const;

export function createInitialMockUsers(): MockUserRecord[] {
  return [
    {
      id: 1,
      username: 'maya_fe',
      email: 'maya@syncmind.dev',
      password: 'syncmind123',
      created_at: '2026-12-10T09:00:00Z',
    },
    {
      id: 2,
      username: 'alex_be',
      email: 'alex@syncmind.dev',
      password: 'syncmind123',
      created_at: '2026-12-10T09:15:00Z',
    },
    {
      id: 3,
      username: 'sara_ai',
      email: 'sara@syncmind.dev',
      password: 'syncmind123',
      created_at: '2026-12-10T09:30:00Z',
    },
  ];
}

export function createInitialMockTeams(): MockTeamRecord[] {
  return [
    {
      id: 1,
      name: 'SyncMind Core',
      description: 'Core collaborative engineering workspace team',
      created_at: '2026-12-10T10:00:00Z',
    },
    {
      id: 2,
      name: 'AI Platform',
      description: 'RAG pipeline and LLM service integration',
      created_at: '2026-12-11T08:30:00Z',
    },
  ];
}

export function createInitialMockMembers(): MockTeamMemberRecord[] {
  return [
    {
      team_id: 1,
      user_id: 1,
      role: 'owner',
      joined_at: '2026-12-10T10:00:00Z',
    },
    {
      team_id: 1,
      user_id: 2,
      role: 'member',
      joined_at: '2026-12-10T10:15:00Z',
    },
    {
      team_id: 1,
      user_id: 3,
      role: 'member',
      joined_at: '2026-12-10T10:20:00Z',
    },
    {
      team_id: 2,
      user_id: 2,
      role: 'owner',
      joined_at: '2026-12-11T08:30:00Z',
    },
    {
      team_id: 2,
      user_id: 1,
      role: 'member',
      joined_at: '2026-12-11T09:00:00Z',
    },
  ];
}

export function createInitialMockProjects(): ProjectResponse[] {
  return [
    {
      id: 101,
      team_id: 1,
      name: 'SyncMind Web Client',
      description: 'React + TypeScript collaborative engineering workspace',
      github_repo_url: 'https://github.com/syncmind/syncmind-web',
      created_at: '2026-12-10T11:00:00Z',
    },
    {
      id: 102,
      team_id: 1,
      name: 'FastAPI Core Gateway',
      description: 'Authentication, PostgreSQL models, and AI proxy orchestration',
      github_repo_url: 'https://github.com/syncmind/syncmind-backend',
      created_at: '2026-12-10T12:00:00Z',
    },
    {
      id: 103,
      team_id: 2,
      name: 'Teamski Context Engine',
      description: 'BM25 retrieval and multi-provider LLM workflow microservice',
      github_repo_url: null,
      created_at: '2026-12-11T10:00:00Z',
    },
  ];
}

export function createInitialMockTasks(): TaskResponse[] {
  return [
    {
      id: 1001,
      project_id: 101,
      created_by: 1,
      assigned_to: 1,
      title: 'Implement centralized API error normalization',
      description: 'Parse FastAPI detail strings and 422 validation arrays.',
      status: 'done',
      priority: 'high',
      due_date: '2026-12-12T18:00:00Z',
      created_at: '2026-12-11T09:00:00Z',
      assignee: { id: 1, username: 'maya_fe', email: 'maya@syncmind.dev' },
    },
    {
      id: 1002,
      project_id: 101,
      created_by: 1,
      assigned_to: 1,
      title: 'Wire My Tasks status filtering and dashboard metrics',
      description: 'Calculate completion rates from live task responses.',
      status: 'in_progress',
      priority: 'high',
      due_date: '2026-12-14T18:00:00Z',
      created_at: '2026-12-11T10:00:00Z',
      assignee: { id: 1, username: 'maya_fe', email: 'maya@syncmind.dev' },
    },
    {
      id: 1003,
      project_id: 101,
      created_by: 2,
      assigned_to: 2,
      title: 'Verify CORS headers for Vite dev origin',
      description: null,
      status: 'todo',
      priority: 'medium',
      due_date: null,
      created_at: '2026-12-11T14:00:00Z',
      assignee: { id: 2, username: 'alex_be', email: 'alex@syncmind.dev' },
    },
    {
      id: 1004,
      project_id: 102,
      created_by: 2,
      assigned_to: 1,
      title: 'Review /projects/{id}/ai/progress response schema',
      description: 'Confirm field names match frontend TypeScript DTOs.',
      status: 'todo',
      priority: 'medium',
      due_date: '2026-12-15T12:00:00Z',
      created_at: '2026-12-12T08:00:00Z',
      assignee: { id: 1, username: 'maya_fe', email: 'maya@syncmind.dev' },
    },
  ];
}

export function createInitialMockMessages(): MessageResponse[] {
  return [
    {
      id: 5001,
      project_id: 101,
      user_id: 2,
      content: 'Backend /auth/me and /teams/ schemas are finalized.',
      created_at: '2026-12-12T10:30:00Z',
      user: { id: 2, username: 'alex_be', email: 'alex@syncmind.dev' },
    },
    {
      id: 5002,
      project_id: 101,
      user_id: 1,
      content: 'Stage 2 dashboard metrics and My Tasks table wired cleanly.',
      created_at: '2026-12-12T14:20:00Z',
      user: { id: 1, username: 'maya_fe', email: 'maya@syncmind.dev' },
    },
    {
      id: 5003,
      project_id: 102,
      user_id: 3,
      content: 'AI progress endpoint returns completion_percentage and blockers_and_risks.',
      created_at: '2026-12-12T16:10:00Z',
      user: { id: 3, username: 'sara_ai', email: 'sara@syncmind.dev' },
    },
  ];
}

export const MOCK_GITHUB_REPOS: Record<number, GitHubRepositoryResponse> = {
  101: {
    name: 'syncmind-web',
    full_name: 'syncmind/syncmind-web',
    description: 'React + TypeScript collaborative engineering workspace',
    html_url: 'https://github.com/syncmind/syncmind-web',
    default_branch: 'main',
    visibility: 'public',
    stars_count: 24,
    open_issues_count: 4,
    updated_at: '2026-12-12T18:00:00Z',
  },
  102: {
    name: 'syncmind-backend',
    full_name: 'syncmind/syncmind-backend',
    description: 'FastAPI + PostgreSQL collaboration backend',
    html_url: 'https://github.com/syncmind/syncmind-backend',
    default_branch: 'main',
    visibility: 'public',
    stars_count: 18,
    open_issues_count: 2,
    updated_at: '2026-12-12T17:30:00Z',
  },
};

export const MOCK_GITHUB_ACTIVITY: Record<number, GitHubActivityResponse> = {
  101: {
    repo_name: 'syncmind/syncmind-web',
    commits: [
      {
        sha: 'c4d5e6f7a8b9',
        message: 'feat(ai): integrate project-scoped AI chat and task confirmation workbench',
        author: 'maya_fe',
        timestamp: '2026-12-12T19:15:00Z',
        files_changed: [
          'frontend/src/features/ai/components/AiChatPanel.tsx',
          'frontend/src/features/ai/components/ProjectAiWorkbench.tsx',
        ],
        diff_summary: [
          'File: frontend/src/features/ai/components/AiChatPanel.tsx [modified, +18/-4]',
          '@@ -102,4 +102,10 @@',
          '+const response = await aiService.sendChat(projectId, { question: trimmed, channel_id: "general" });',
          '+onMessagesChange([...nextHistory, assistantMsg]);',
          '',
          'File: frontend/src/features/ai/components/ProjectAiWorkbench.tsx [added, +42/-0]',
          '@@ -0,0 +1,6 @@',
          '+export function ProjectAiWorkbench({ projectId, projectName, onTasksCreated }: ProjectAiWorkbenchProps) {',
        ].join('\n'),
      },
      {
        sha: 'a1b2c3d4e5f6',
        message: 'feat(dashboard): add bounded-concurrency project task fetcher',
        author: 'maya_fe',
        timestamp: '2026-12-12T17:45:00Z',
        files_changed: ['frontend/src/features/workspace/hooks/useDashboardData.ts'],
        diff_summary: [
          'File: frontend/src/features/workspace/hooks/useDashboardData.ts [modified, +12/-3]',
          '@@ -45,3 +45,7 @@',
          '+const taskResults = await mapWithConcurrency(projectList, 4, (proj) => taskService.listProjectTasks(proj.id));',
        ].join('\n'),
      },
      {
        sha: '77aa88bb99cc',
        message: 'fix(ui): constrain modal viewport height and keyboard focus trap',
        author: 'sara_ai',
        timestamp: '2026-12-12T11:20:00Z',
        files_changed: [],
        diff_summary: '',
      },
    ],
    pull_requests: [
      {
        number: 14,
        title: 'Stage 2 Engineering Dashboard',
        author: 'maya_fe',
        state: 'open',
        description: 'Adds real metrics, My Tasks, and manual AI insights trigger.',
        files_changed: [],
        diff_summary: '',
      },
      {
        number: 12,
        title: 'Stage 1 Auth & Workspace Shell',
        author: 'maya_fe',
        state: 'merged',
        description: 'Centralized apiClient, JWT tokenStorage, and responsive sidebar.',
        files_changed: [],
        diff_summary: '',
      },
    ],
    issues: [
      {
        number: 9,
        title: 'Support functional roles on TeamMember',
        state: 'open',
        labels: ['backend', 'enhancement'],
        body: 'Expose specialty roles for role-aware AI responses.',
      },
      {
        number: 4,
        title: 'Fix Vite CORS header origin mismatch',
        state: 'closed',
        labels: ['bug'],
        body: 'Allowed localhost:5173 in FastAPI CORSMiddleware.',
      },
    ],
  },
  102: {
    repo_name: 'syncmind/syncmind-backend',
    commits: [
      {
        sha: '9f8e7d6c5b4a',
        message: 'feat(ai): wire /projects/{id}/ai/progress endpoint',
        author: 'alex_be',
        timestamp: '2026-12-12T15:10:00Z',
        files_changed: [],
        diff_summary: '',
      },
      {
        sha: '334455667788',
        message: 'feat(github): add public REST metadata and activity proxy',
        author: 'alex_be',
        timestamp: '2026-12-12T09:05:00Z',
        files_changed: [],
        diff_summary: '',
      },
    ],
    pull_requests: [],
    issues: [],
  },
};

export const MOCK_GITHUB_REPO_TREES: Record<number, GitHubRepoTreeResponse> = {
  101: {
    repo_name: 'syncmind/syncmind-web',
    branch: 'main',
    head_sha: 'c4d5e6f7a8b90123456789abcdef0123456789ab',
    truncated: false,
    total_files: 14,
    returned_files: 14,
    top_directories: ['frontend', 'docs'],
    languages: [
      { extension: '.tsx', count: 5 },
      { extension: '.ts', count: 4 },
      { extension: '.json', count: 2 },
      { extension: '.md', count: 1 },
      { extension: '.yml', count: 1 },
    ],
    manifests: ['package.json', 'tsconfig.json'],
    entries: [
      { path: 'README.md', size: 1420, is_sensitive: false },
      { path: 'package.json', size: 860, is_sensitive: false },
      { path: 'tsconfig.json', size: 410, is_sensitive: false },
      { path: '.env.example', size: 120, is_sensitive: false },
      { path: '.env', size: 95, is_sensitive: true },
      { path: '.github/workflows/ci.yml', size: 540, is_sensitive: false },
      { path: 'frontend/src/app/router.tsx', size: 2150, is_sensitive: false },
      { path: 'frontend/src/services/apiClient.ts', size: 3200, is_sensitive: false },
      { path: 'frontend/src/features/ai/components/AiChatPanel.tsx', size: 4200, is_sensitive: false },
      { path: 'frontend/src/features/ai/components/ProjectAiWorkbench.tsx', size: 2450, is_sensitive: false },
      { path: 'frontend/src/features/github/pages/GitHubActivityPage.tsx', size: 5100, is_sensitive: false },
      { path: 'frontend/src/features/workspace/hooks/useDashboardData.ts', size: 2800, is_sensitive: false },
      { path: 'frontend/src/test/aiAgent.test.tsx', size: 3600, is_sensitive: false },
      { path: 'docs/architecture.md', size: 1100, is_sensitive: false },
    ],
    health_indicators: {
      has_readme: true,
      has_tests: true,
      has_ci_config: true,
      has_manifest: true,
      has_env_example: true,
      sensitive_paths_detected: ['.env'],
      total_files_scanned: 14,
    },
    cached: false,
  },
  102: {
    repo_name: 'syncmind/syncmind-backend',
    branch: 'main',
    head_sha: '9f8e7d6c5b4a0123456789abcdef0123456789cd',
    truncated: false,
    total_files: 8,
    returned_files: 8,
    top_directories: ['backend'],
    languages: [
      { extension: '.py', count: 6 },
      { extension: '.txt', count: 1 },
      { extension: '.md', count: 1 },
    ],
    manifests: ['backend/requirements.txt'],
    entries: [
      { path: 'README.md', size: 1250, is_sensitive: false },
      { path: 'backend/requirements.txt', size: 248, is_sensitive: false },
      { path: 'backend/app/main.py', size: 1950, is_sensitive: false },
      { path: 'backend/app/core/config.py', size: 2100, is_sensitive: false },
      { path: 'backend/app/routers/ai.py', size: 2600, is_sensitive: false },
      { path: 'backend/app/services/github_service.py', size: 4100, is_sensitive: false },
      { path: 'backend/app/services/ai_chat_service.py', size: 4800, is_sensitive: false },
      { path: 'backend/tests/test_github.py', size: 3900, is_sensitive: false },
    ],
    health_indicators: {
      has_readme: true,
      has_tests: true,
      has_ci_config: false,
      has_manifest: true,
      has_env_example: false,
      sensitive_paths_detected: [],
      total_files_scanned: 8,
    },
    cached: false,
  },
};

export const MOCK_GITHUB_REPO_FILES: Record<number, Record<string, string>> = {
  101: {
    'README.md': '# SyncMind Web\n\nReact + TypeScript collaborative workspace for engineering teams.\n',
    'package.json': JSON.stringify(
      {
        name: 'syncmind-frontend',
        dependencies: {
          react: '^19.0.0',
          'react-router-dom': '^7.1.0',
          'lucide-react': '^0.475.0',
        },
        devDependencies: {
          typescript: '^5.7.0',
          vitest: '^3.2.0',
        },
      },
      null,
      2,
    ),
    'frontend/src/app/router.tsx':
      "import { createBrowserRouter } from 'react-router-dom';\nimport { AiWorkspacePage } from '../features/ai/pages/AiWorkspacePage';\nimport { GitHubActivityPage } from '../features/github/pages/GitHubActivityPage';\nexport const router = createBrowserRouter([]);\n",
    'frontend/src/services/apiClient.ts':
      "import { tokenStorage } from './tokenStorage';\nexport const apiClient = { get: () => Promise.resolve(null), post: () => Promise.resolve(null) };\n",
    'frontend/src/features/ai/components/AiChatPanel.tsx':
      "import { aiService } from '../services/aiService';\nexport function AiChatPanel() { return null; }\n",
  },
  102: {
    'README.md': '# SyncMind Backend\n\nFastAPI + SQLAlchemy API orchestrating team collaboration and AI workflows.\n',
    'backend/requirements.txt': 'fastapi==0.168.0\nsqlalchemy==2.1.10\nhttpx==0.29.0\npydantic==2.14.4\n',
    'backend/app/main.py':
      'from fastapi import FastAPI\nfrom app.routers import ai, github\napp = FastAPI(title="SyncMind Backend")\n',
    'backend/app/core/config.py':
      'from pydantic_settings import BaseSettings\nclass Settings(BaseSettings):\n    AI_SERVICE_URL: str = "http://localhost:8001"\n',
  },
};
