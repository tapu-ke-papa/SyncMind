import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { SkeletonList } from '../components/ui/Skeleton';
import { ROUTES } from '../constants/routes';
import { ProtectedRoute } from '../features/auth/components/ProtectedRoute';
import { PublicOnlyRoute } from '../features/auth/components/PublicOnlyRoute';

const LoginPage = lazy(() =>
  import('../features/auth/pages/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = lazy(() =>
  import('../features/auth/pages/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const OverviewPage = lazy(() =>
  import('../features/workspace/pages/OverviewPage').then((m) => ({ default: m.OverviewPage })),
);
const MyTasksPage = lazy(() =>
  import('../features/tasks/pages/MyTasksPage').then((m) => ({ default: m.MyTasksPage })),
);
const ProjectsPage = lazy(() =>
  import('../features/projects/pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage })),
);
const ProjectDetailPage = lazy(() =>
  import('../features/projects/pages/ProjectDetailPage').then((m) => ({
    default: m.ProjectDetailPage,
  })),
);
const TeamSettingsPage = lazy(() =>
  import('../features/workspace/pages/TeamSettingsPage').then((m) => ({
    default: m.TeamSettingsPage,
  })),
);
const TeamChannelsPage = lazy(() =>
  import('../features/workspace/pages/TeamChannelsPage').then((m) => ({
    default: m.TeamChannelsPage,
  })),
);
const AiWorkspacePage = lazy(() =>
  import('../features/ai/pages/AiWorkspacePage').then((m) => ({ default: m.AiWorkspacePage })),
);
const GitHubActivityPage = lazy(() =>
  import('../features/github/pages/GitHubActivityPage').then((m) => ({
    default: m.GitHubActivityPage,
  })),
);
const KnowledgeBasePage = lazy(() =>
  import('../features/workspace/pages/KnowledgeBasePage').then((m) => ({
    default: m.KnowledgeBasePage,
  })),
);

function withRouteSuspense(element: ReactNode) {
  return (
    <Suspense fallback={<SkeletonList rows={4} label="Loading view..." />}>
      {element}
    </Suspense>
  );
}

export const router = createBrowserRouter([
  {
    path: ROUTES.root,
    element: <Navigate to={ROUTES.overview} replace />,
  },
  {
    element: <PublicOnlyRoute />,
    children: [
      { path: ROUTES.login, element: withRouteSuspense(<LoginPage />) },
      { path: ROUTES.register, element: withRouteSuspense(<RegisterPage />) },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: ROUTES.overview, element: withRouteSuspense(<OverviewPage />) },
          { path: ROUTES.tasks, element: withRouteSuspense(<MyTasksPage />) },
          { path: ROUTES.projects, element: withRouteSuspense(<ProjectsPage />) },
          { path: '/app/projects/:projectId', element: withRouteSuspense(<ProjectDetailPage />) },
          { path: ROUTES.settings, element: withRouteSuspense(<TeamSettingsPage />) },
          { path: ROUTES.channels, element: withRouteSuspense(<TeamChannelsPage />) },
          { path: ROUTES.agents, element: withRouteSuspense(<AiWorkspacePage />) },
          { path: ROUTES.github, element: withRouteSuspense(<GitHubActivityPage />) },
          { path: ROUTES.knowledge, element: withRouteSuspense(<KnowledgeBasePage />) },
        ],
      },
    ],
  },
  {
    path: '*',
    element: <Navigate to={ROUTES.overview} replace />,
  },
]);
