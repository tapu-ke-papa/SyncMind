export const ROUTES = {
  root: '/',
  login: '/login',
  register: '/register',
  overview: '/app/overview',
  tasks: '/app/tasks',
  projects: '/app/projects',
  projectDetail: (projectId: number | string) => `/app/projects/${projectId}`,
  channels: '/app/channels',
  agents: '/app/agents',
  github: '/app/github',
  knowledge: '/app/knowledge',
  settings: '/app/settings',
} as const;
