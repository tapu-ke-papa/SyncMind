import { apiClient } from '../../../services/apiClient';
import type { MessageResponse } from '../../../types/api';

export const messageService = {
  listProjectMessages(
    projectId: number,
    options: { limit?: number; offset?: number } = {},
  ): Promise<MessageResponse[]> {
    const limit = options.limit ?? 50;
    const offset = options.offset ?? 0;
    return apiClient.get<MessageResponse[]>(
      `/projects/${projectId}/messages?limit=${encodeURIComponent(String(limit))}&offset=${encodeURIComponent(String(offset))}`,
    );
  },
};
