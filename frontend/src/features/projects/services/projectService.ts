import { apiClient } from '../../../services/apiClient';
import type {
  ProjectCreateRequest,
  ProjectDetailResponse,
  ProjectResponse,
  ProjectUpdateRequest,
} from '../../../types/api';

export const projectService = {
  listProjects(teamId?: number | null): Promise<ProjectResponse[]> {
    const query = teamId ? `?team_id=${encodeURIComponent(String(teamId))}` : '';
    return apiClient.get<ProjectResponse[]>(`/projects/${query}`);
  },

  createProject(payload: ProjectCreateRequest): Promise<ProjectResponse> {
    return apiClient.post<ProjectResponse>('/projects/', payload);
  },

  getProjectDetail(projectId: number): Promise<ProjectDetailResponse> {
    return apiClient.get<ProjectDetailResponse>(`/projects/${projectId}`);
  },

  updateProject(projectId: number, payload: ProjectUpdateRequest): Promise<ProjectResponse> {
    return apiClient.put<ProjectResponse>(`/projects/${projectId}`, payload);
  },

  deleteProject(projectId: number): Promise<void> {
    return apiClient.delete<void>(`/projects/${projectId}`);
  },
};
