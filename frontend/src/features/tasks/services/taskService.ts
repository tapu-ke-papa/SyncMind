import { apiClient } from '../../../services/apiClient';
import type {
  TaskCreateRequest,
  TaskResponse,
  TaskStatus,
  TaskUpdateRequest,
} from '../../../types/api';

export interface ListTasksParams {
  status?: TaskStatus;
  assigned_to?: number;
}

export const taskService = {
  listProjectTasks(projectId: number, params?: ListTasksParams): Promise<TaskResponse[]> {
    const search = new URLSearchParams();
    if (params?.status) {
      search.set('status', params.status);
    }
    if (params?.assigned_to) {
      search.set('assigned_to', String(params.assigned_to));
    }
    const query = search.toString();
    return apiClient.get<TaskResponse[]>(
      `/projects/${projectId}/tasks${query ? `?${query}` : ''}`,
    );
  },

  createTask(projectId: number, payload: TaskCreateRequest): Promise<TaskResponse> {
    return apiClient.post<TaskResponse>(`/projects/${projectId}/tasks`, payload);
  },

  updateTask(
    projectId: number,
    taskId: number,
    payload: TaskUpdateRequest,
  ): Promise<TaskResponse> {
    return apiClient.put<TaskResponse>(`/projects/${projectId}/tasks/${taskId}`, payload);
  },

  deleteTask(projectId: number, taskId: number): Promise<void> {
    return apiClient.delete<void>(`/projects/${projectId}/tasks/${taskId}`);
  },
};
