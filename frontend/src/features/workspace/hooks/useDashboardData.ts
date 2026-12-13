import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../../hooks/useAuth';
import { useWorkspace } from '../../../hooks/useWorkspace';
import type {
  GitHubActivityResponse,
  GitHubRepositoryResponse,
  MessageResponse,
  ProjectResponse,
  TaskResponse,
  TeamSummaryResponse,
} from '../../../types/api';
import { mapWithConcurrency } from '../../../utils/concurrency';
import { getErrorMessage } from '../../../utils/errorParser';
import { githubService } from '../../github/services/githubService';
import { messageService } from '../../messages/services/messageService';
import { projectService } from '../../projects/services/projectService';
import { taskService } from '../../tasks/services/taskService';

const FETCH_CONCURRENCY = 4;

export interface TaskWithContext extends TaskResponse {
  project_name: string;
  team_id: number;
  team_name: string;
  caller_team_role: string | null;
}

export interface ProjectTaskStats {
  total: number;
  completed: number;
  inProgress: number;
  progressPercent: number | null;
}

export interface ActivityFeedItem {
  id: string;
  source: 'message' | 'github_commit' | 'github_pr';
  description: string;
  actor: string | null;
  project_id: number;
  project_name: string;
  timestamp: string | null;
}

export interface ProjectGitHubSummary {
  project: ProjectResponse;
  repo: GitHubRepositoryResponse | null;
  repoError: string | null;
  activity: GitHubActivityResponse | null;
  activityError: string | null;
}

export interface DashboardMetrics {
  totalTeams: number;
  totalProjects: number;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
}

export interface UseDashboardDataResult {
  projects: ProjectResponse[];
  teamById: Map<number, TeamSummaryResponse>;
  allTasks: TaskWithContext[];
  myTasks: TaskWithContext[];
  projectStats: Record<number, ProjectTaskStats>;
  metrics: DashboardMetrics;
  activities: ActivityFeedItem[];
  githubSummaries: ProjectGitHubSummary[];
  loading: boolean;
  projectsError: string | null;
  partialErrors: string[];
  refresh: () => void;
}

export function useDashboardData(): UseDashboardDataResult {
  const { status, user } = useAuth();
  const { teams, teamsLoading, dataVersion } = useWorkspace();

  const [projects, setProjects] = useState<ProjectResponse[]>([]);
  const [tasksByProject, setTasksByProject] = useState<Record<number, TaskResponse[]>>({});
  const [messagesByProject, setMessagesByProject] = useState<Record<number, MessageResponse[]>>({});
  const [githubSummaries, setGithubSummaries] = useState<ProjectGitHubSummary[]>([]);

  const [loading, setLoading] = useState(false);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [partialErrors, setPartialErrors] = useState<string[]>([]);
  const [manualTick, setManualTick] = useState(0);

  const requestSeqRef = useRef(0);

  const refresh = useCallback(() => {
    setManualTick((prev) => prev + 1);
  }, []);

  const teamById = useMemo(() => {
    const map = new Map<number, TeamSummaryResponse>();
    for (const team of teams) {
      map.set(team.id, team);
    }
    return map;
  }, [teams]);

  useEffect(() => {
    if (status !== 'authenticated') {
      setProjects([]);
      setTasksByProject({});
      setMessagesByProject({});
      setGithubSummaries([]);
      setProjectsError(null);
      setPartialErrors([]);
      setLoading(false);
      return;
    }

    if (teamsLoading && teams.length === 0) {
      return;
    }

    if (teams.length === 0) {
      setProjects([]);
      setTasksByProject({});
      setMessagesByProject({});
      setGithubSummaries([]);
      setProjectsError(null);
      setPartialErrors([]);
      setLoading(false);
      return;
    }

    const currentSeq = ++requestSeqRef.current;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setProjectsError(null);
      setPartialErrors([]);

      let fetchedProjects: ProjectResponse[] = [];
      try {
        fetchedProjects = await projectService.listProjects();
      } catch (error) {
        if (!cancelled && currentSeq === requestSeqRef.current) {
          setProjects([]);
          setTasksByProject({});
          setMessagesByProject({});
          setGithubSummaries([]);
          setProjectsError(getErrorMessage(error));
          setLoading(false);
        }
        return;
      }

      if (cancelled || currentSeq !== requestSeqRef.current) {
        return;
      }

      setProjects(fetchedProjects);

      const collectedErrors: string[] = [];

      const taskResults = await mapWithConcurrency(
        fetchedProjects,
        FETCH_CONCURRENCY,
        (project) => taskService.listProjectTasks(project.id),
      );

      const nextTasksByProject: Record<number, TaskResponse[]> = {};
      fetchedProjects.forEach((project, idx) => {
        const res = taskResults[idx];
        if (res.status === 'fulfilled') {
          nextTasksByProject[project.id] = res.value;
        } else {
          nextTasksByProject[project.id] = [];
          collectedErrors.push(
            `Tasks unavailable for "${project.name}": ${getErrorMessage(res.reason)}`,
          );
        }
      });

      const messageProjects = fetchedProjects.slice(0, 8);
      const messageResults = await mapWithConcurrency(
        messageProjects,
        FETCH_CONCURRENCY,
        (project) => messageService.listProjectMessages(project.id, { limit: 15, offset: 0 }),
      );

      const nextMessagesByProject: Record<number, MessageResponse[]> = {};
      messageProjects.forEach((project, idx) => {
        const res = messageResults[idx];
        if (res.status === 'fulfilled') {
          nextMessagesByProject[project.id] = res.value;
        } else {
          nextMessagesByProject[project.id] = [];
          collectedErrors.push(
            `Messages unavailable for "${project.name}": ${getErrorMessage(res.reason)}`,
          );
        }
      });

      const githubProjects = fetchedProjects.filter((p) => Boolean(p.github_repo_url));
      const githubResults = await mapWithConcurrency(
        githubProjects,
        FETCH_CONCURRENCY,
        async (project): Promise<ProjectGitHubSummary> => {
          const [repoRes, activityRes] = await Promise.allSettled([
            githubService.getProjectGitHubInfo(project.id),
            githubService.getProjectGitHubActivity(project.id, 5),
          ]);

          return {
            project,
            repo: repoRes.status === 'fulfilled' ? repoRes.value : null,
            repoError: repoRes.status === 'rejected' ? getErrorMessage(repoRes.reason) : null,
            activity: activityRes.status === 'fulfilled' ? activityRes.value : null,
            activityError:
              activityRes.status === 'rejected' ? getErrorMessage(activityRes.reason) : null,
          };
        },
      );

      const nextGithubSummaries: ProjectGitHubSummary[] = [];
      githubProjects.forEach((project, idx) => {
        const res = githubResults[idx];
        if (res.status === 'fulfilled') {
          nextGithubSummaries.push(res.value);
        } else {
          nextGithubSummaries.push({
            project,
            repo: null,
            repoError: getErrorMessage(res.reason),
            activity: null,
            activityError: null,
          });
        }
      });

      if (cancelled || currentSeq !== requestSeqRef.current) {
        return;
      }

      setTasksByProject(nextTasksByProject);
      setMessagesByProject(nextMessagesByProject);
      setGithubSummaries(nextGithubSummaries);
      setPartialErrors(collectedErrors);
      setLoading(false);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [status, teams, teamsLoading, dataVersion, manualTick]);

  const allTasks = useMemo<TaskWithContext[]>(() => {
    const items: TaskWithContext[] = [];
    for (const project of projects) {
      const team = teamById.get(project.team_id);
      const tasks = tasksByProject[project.id] ?? [];
      for (const task of tasks) {
        items.push({
          ...task,
          project_name: project.name,
          team_id: project.team_id,
          team_name: team?.name ?? `Team #${project.team_id}`,
          caller_team_role: team?.role ?? null,
        });
      }
    }
    return items;
  }, [projects, tasksByProject, teamById]);

  const myTasks = useMemo(() => {
    if (!user) return [];
    return allTasks.filter((task) => task.assigned_to === user.id);
  }, [allTasks, user]);

  const projectStats = useMemo<Record<number, ProjectTaskStats>>(() => {
    const stats: Record<number, ProjectTaskStats> = {};
    for (const project of projects) {
      const tasks = tasksByProject[project.id] ?? [];
      const total = tasks.length;
      const completed = tasks.filter((t) => t.status === 'done').length;
      const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
      stats[project.id] = {
        total,
        completed,
        inProgress,
        progressPercent: total > 0 ? Math.round((completed / total) * 100) : null,
      };
    }
    return stats;
  }, [projects, tasksByProject]);

  const metrics = useMemo<DashboardMetrics>(() => {
    let totalTasks = 0;
    let completedTasks = 0;
    let inProgressTasks = 0;

    for (const stat of Object.values(projectStats)) {
      totalTasks += stat.total;
      completedTasks += stat.completed;
      inProgressTasks += stat.inProgress;
    }

    return {
      totalTeams: teams.length,
      totalProjects: projects.length,
      totalTasks,
      completedTasks,
      inProgressTasks,
    };
  }, [teams.length, projects.length, projectStats]);

  const activities = useMemo<ActivityFeedItem[]>(() => {
    const items: ActivityFeedItem[] = [];
    const projectMap = new Map<number, ProjectResponse>();
    for (const project of projects) {
      projectMap.set(project.id, project);
    }

    for (const [projectIdStr, msgs] of Object.entries(messagesByProject)) {
      const projectId = Number(projectIdStr);
      const projectName = projectMap.get(projectId)?.name ?? `Project #${projectId}`;
      for (const msg of msgs) {
        items.push({
          id: `msg-${msg.id}`,
          source: 'message',
          description: msg.content,
          actor: msg.user.username,
          project_id: projectId,
          project_name: projectName,
          timestamp: msg.created_at,
        });
      }
    }

    for (const gh of githubSummaries) {
      if (!gh.activity) continue;
      for (const commit of gh.activity.commits) {
        items.push({
          id: `commit-${gh.project.id}-${commit.sha}`,
          source: 'github_commit',
          description: `Commit ${commit.sha.slice(0, 7)}: ${commit.message}`,
          actor: commit.author,
          project_id: gh.project.id,
          project_name: gh.project.name,
          timestamp: commit.timestamp,
        });
      }
      for (const pr of gh.activity.pull_requests) {
        items.push({
          id: `pr-${gh.project.id}-${pr.number}`,
          source: 'github_pr',
          description: `PR #${pr.number} (${pr.state}): ${pr.title}`,
          actor: pr.author,
          project_id: gh.project.id,
          project_name: gh.project.name,
          timestamp: null,
        });
      }
    }

    items.sort((a, b) => {
      const timeA = a.timestamp ? Date.parse(a.timestamp) : 0;
      const timeB = b.timestamp ? Date.parse(b.timestamp) : 0;
      return timeB - timeA;
    });

    return items.slice(0, 20);
  }, [projects, messagesByProject, githubSummaries]);

  return {
    projects,
    teamById,
    allTasks,
    myTasks,
    projectStats,
    metrics,
    activities,
    githubSummaries,
    loading,
    projectsError,
    partialErrors,
    refresh,
  };
}
