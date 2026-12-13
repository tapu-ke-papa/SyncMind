import { apiClient } from '../../../services/apiClient';
import type {
  GitHubActivityResponse,
  GitHubRepoFileResponse,
  GitHubRepositoryResponse,
  GitHubRepoTreeResponse,
} from '../../../types/api';

export const githubService = {
  getProjectGitHubInfo(projectId: number): Promise<GitHubRepositoryResponse> {
    return apiClient.get<GitHubRepositoryResponse>(`/projects/${projectId}/github`);
  },

  getProjectGitHubActivity(
    projectId: number,
    limit = 10,
  ): Promise<GitHubActivityResponse> {
    return apiClient.get<GitHubActivityResponse>(
      `/projects/${projectId}/github/activity?limit=${encodeURIComponent(String(limit))}`,
    );
  },

  getProjectRepoTree(
    projectId: number,
    refresh = false,
  ): Promise<GitHubRepoTreeResponse> {
    return apiClient.get<GitHubRepoTreeResponse>(
      `/projects/${projectId}/github/tree?refresh=${refresh ? 'true' : 'false'}`,
    );
  },

  getProjectRepoFile(
    projectId: number,
    path: string,
  ): Promise<GitHubRepoFileResponse> {
    return apiClient.get<GitHubRepoFileResponse>(
      `/projects/${projectId}/github/file?path=${encodeURIComponent(path)}`,
    );
  },
};
