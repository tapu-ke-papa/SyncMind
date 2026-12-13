import { createContext } from 'react';
import type {
  ProjectResponse,
  TeamDetailResponse,
  TeamSummaryResponse,
} from '../types/api';

export interface WorkspaceContextValue {
  teams: TeamSummaryResponse[];
  teamsLoading: boolean;
  teamsError: string | null;

  activeTeamId: number | null;
  activeTeam: TeamSummaryResponse | null;
  activeTeamDetail: TeamDetailResponse | null;
  teamDetailLoading: boolean;
  teamDetailError: string | null;

  projects: ProjectResponse[];
  projectsLoading: boolean;
  projectsError: string | null;

  selectTeam: (teamId: number) => void;
  refreshTeams: () => Promise<void>;
  refreshActiveTeamDetail: () => Promise<void>;
  refreshProjects: () => Promise<void>;
  dataVersion: number;
  notifyDataChanged: () => void;
  handleTeamCreated: (team: TeamSummaryResponse) => void;
  handleProjectCreated: (project: ProjectResponse) => void;
  handleProjectUpdated: (project: ProjectResponse) => void;
  handleProjectDeleted: (projectId: number) => void;
}

export const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
