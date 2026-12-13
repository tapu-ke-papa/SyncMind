import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ACTIVE_TEAM_STORAGE_KEY } from '../constants/config';
import { projectService } from '../features/projects/services/projectService';
import { teamService } from '../features/workspace/services/teamService';
import { useAuth } from '../hooks/useAuth';
import type {
  ProjectResponse,
  TeamDetailResponse,
  TeamSummaryResponse,
} from '../types/api';
import { getErrorMessage } from '../utils/errorParser';
import { WorkspaceContext, type WorkspaceContextValue } from './workspaceContextValue';

function readStoredTeamId(): number | null {
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_TEAM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function storeTeamId(teamId: number | null): void {
  try {
    if (teamId === null) {
      window.sessionStorage.removeItem(ACTIVE_TEAM_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(ACTIVE_TEAM_STORAGE_KEY, String(teamId));
    }
  } catch {
    // Ignore storage access failures.
  }
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth();

  const [teams, setTeams] = useState<TeamSummaryResponse[]>([]);
  const [teamsLoading, setTeamsLoading] = useState(false);
  const [teamsError, setTeamsError] = useState<string | null>(null);

  const [activeTeamId, setActiveTeamId] = useState<number | null>(() => readStoredTeamId());
  const [activeTeamDetail, setActiveTeamDetail] = useState<TeamDetailResponse | null>(null);
  const [teamDetailLoading, setTeamDetailLoading] = useState(false);
  const [teamDetailError, setTeamDetailError] = useState<string | null>(null);

  const [projects, setProjects] = useState<ProjectResponse[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [dataVersion, setDataVersion] = useState(0);

  const notifyDataChanged = useCallback(() => {
    setDataVersion((prev) => prev + 1);
  }, []);

  const refreshTeams = useCallback(async () => {
    if (status !== 'authenticated') {
      return;
    }
    setTeamsLoading(true);
    setTeamsError(null);
    try {
      const list = await teamService.listTeams();
      setTeams(list);
      setActiveTeamId((current) => {
        if (current !== null && list.some((t) => t.id === current)) {
          return current;
        }
        const stored = readStoredTeamId();
        if (stored !== null && list.some((t) => t.id === stored)) {
          return stored;
        }
        const nextId = list[0]?.id ?? null;
        storeTeamId(nextId);
        return nextId;
      });
    } catch (error) {
      setTeamsError(getErrorMessage(error));
    } finally {
      setTeamsLoading(false);
    }
  }, [status]);

  const refreshActiveTeamDetail = useCallback(async () => {
    if (status !== 'authenticated' || activeTeamId === null) {
      setActiveTeamDetail(null);
      setTeamDetailError(null);
      return;
    }
    setTeamDetailLoading(true);
    setTeamDetailError(null);
    try {
      const detail = await teamService.getTeamDetail(activeTeamId);
      setActiveTeamDetail(detail);
    } catch (error) {
      setActiveTeamDetail(null);
      setTeamDetailError(getErrorMessage(error));
    } finally {
      setTeamDetailLoading(false);
    }
  }, [status, activeTeamId]);

  const refreshProjects = useCallback(async () => {
    if (status !== 'authenticated' || activeTeamId === null) {
      setProjects([]);
      setProjectsError(null);
      return;
    }
    setProjectsLoading(true);
    setProjectsError(null);
    try {
      const list = await projectService.listProjects(activeTeamId);
      setProjects(list);
    } catch (error) {
      setProjects([]);
      setProjectsError(getErrorMessage(error));
    } finally {
      setProjectsLoading(false);
    }
  }, [status, activeTeamId]);

  useEffect(() => {
    if (status === 'authenticated') {
      void refreshTeams();
    } else if (status === 'unauthenticated') {
      setTeams([]);
      setActiveTeamId(null);
      storeTeamId(null);
      setActiveTeamDetail(null);
      setProjects([]);
      setTeamsError(null);
      setTeamDetailError(null);
      setProjectsError(null);
    }
  }, [status, refreshTeams]);

  useEffect(() => {
    if (status === 'authenticated' && activeTeamId !== null) {
      void refreshActiveTeamDetail();
      void refreshProjects();
    } else if (activeTeamId === null) {
      setActiveTeamDetail(null);
      setProjects([]);
    }
  }, [status, activeTeamId, refreshActiveTeamDetail, refreshProjects]);

  const selectTeam = useCallback((teamId: number) => {
    setActiveTeamId(teamId);
    storeTeamId(teamId);
  }, []);

  const handleTeamCreated = useCallback((team: TeamSummaryResponse) => {
    setTeams((prev) => [team, ...prev.filter((item) => item.id !== team.id)]);
    setActiveTeamId(team.id);
    storeTeamId(team.id);
    setDataVersion((prev) => prev + 1);
  }, []);

  const handleProjectCreated = useCallback(
    (project: ProjectResponse) => {
      if (project.team_id === activeTeamId) {
        setProjects((prev) => [project, ...prev.filter((item) => item.id !== project.id)]);
      } else {
        selectTeam(project.team_id);
      }
      setDataVersion((prev) => prev + 1);
    },
    [activeTeamId, selectTeam],
  );

  const handleProjectUpdated = useCallback((project: ProjectResponse) => {
    setProjects((prev) => prev.map((item) => (item.id === project.id ? project : item)));
    setDataVersion((prev) => prev + 1);
  }, []);

  const handleProjectDeleted = useCallback((projectId: number) => {
    setProjects((prev) => prev.filter((item) => item.id !== projectId));
    setDataVersion((prev) => prev + 1);
  }, []);

  const activeTeam = useMemo(
    () => teams.find((team) => team.id === activeTeamId) ?? null,
    [teams, activeTeamId],
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      teams,
      teamsLoading,
      teamsError,
      activeTeamId,
      activeTeam,
      activeTeamDetail,
      teamDetailLoading,
      teamDetailError,
      projects,
      projectsLoading,
      projectsError,
      selectTeam,
      refreshTeams,
      refreshActiveTeamDetail,
      refreshProjects,
      dataVersion,
      notifyDataChanged,
      handleTeamCreated,
      handleProjectCreated,
      handleProjectUpdated,
      handleProjectDeleted,
    }),
    [
      teams,
      teamsLoading,
      teamsError,
      activeTeamId,
      activeTeam,
      activeTeamDetail,
      teamDetailLoading,
      teamDetailError,
      projects,
      projectsLoading,
      projectsError,
      selectTeam,
      refreshTeams,
      refreshActiveTeamDetail,
      refreshProjects,
      dataVersion,
      notifyDataChanged,
      handleTeamCreated,
      handleProjectCreated,
      handleProjectUpdated,
      handleProjectDeleted,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
