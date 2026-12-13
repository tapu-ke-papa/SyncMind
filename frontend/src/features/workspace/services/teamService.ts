import { apiClient } from '../../../services/apiClient';
import type {
  TeamCreateRequest,
  TeamDetailResponse,
  TeamMemberAddRequest,
  TeamMemberResponse,
  TeamSummaryResponse,
} from '../../../types/api';

export const teamService = {
  listTeams(): Promise<TeamSummaryResponse[]> {
    return apiClient.get<TeamSummaryResponse[]>('/teams/');
  },

  createTeam(payload: TeamCreateRequest): Promise<TeamSummaryResponse> {
    return apiClient.post<TeamSummaryResponse>('/teams/', payload);
  },

  getTeamDetail(teamId: number): Promise<TeamDetailResponse> {
    return apiClient.get<TeamDetailResponse>(`/teams/${teamId}`);
  },

  addTeamMember(teamId: number, payload: TeamMemberAddRequest): Promise<TeamMemberResponse> {
    return apiClient.post<TeamMemberResponse>(`/teams/${teamId}/members`, payload);
  },

  removeTeamMember(teamId: number, userId: number): Promise<void> {
    return apiClient.delete<void>(`/teams/${teamId}/members/${userId}`);
  },
};
