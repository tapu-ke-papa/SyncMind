import { apiClient } from '../../../services/apiClient';
import type {
  AIChatRequest,
  AIChatResponse,
  AICodeChangeExplanationResponse,
  AIDiscussionSummaryResponse,
  AIExplainCodeChangesRequest,
  AIGenerateTasksRequest,
  AIHealthResponse,
  AIMissingComponentsResponse,
  AIProgressAnalysisResponse,
  AIRepositoryAnalysisResponse,
  AIRepositoryAnalyzeRequest,
  AISummarizeRequest,
  AISyncContextRequest,
  AISyncContextResponse,
  AITaskSuggestionResponse,
} from '../../../types/api';

const AI_TIMEOUT_MS = 35000;

export const aiService = {
  getAiHealth(): Promise<AIHealthResponse> {
    return apiClient.get<AIHealthResponse>('/ai/health');
  },

  syncContext(
    projectId: number,
    payload?: AISyncContextRequest,
  ): Promise<AISyncContextResponse> {
    return apiClient.post<AISyncContextResponse>(
      `/projects/${projectId}/ai/context`,
      payload,
      { timeoutMs: AI_TIMEOUT_MS },
    );
  },

  sendChat(projectId: number, payload: AIChatRequest): Promise<AIChatResponse> {
    return apiClient.post<AIChatResponse>(
      `/projects/${projectId}/ai/chat`,
      payload,
      { timeoutMs: AI_TIMEOUT_MS },
    );
  },

  generateTasks(
    projectId: number,
    payload?: AIGenerateTasksRequest,
  ): Promise<AITaskSuggestionResponse> {
    return apiClient.post<AITaskSuggestionResponse>(
      `/projects/${projectId}/ai/tasks/generate`,
      payload,
      { timeoutMs: AI_TIMEOUT_MS },
    );
  },

  analyzeProjectProgress(projectId: number): Promise<AIProgressAnalysisResponse> {
    return apiClient.post<AIProgressAnalysisResponse>(
      `/projects/${projectId}/ai/progress`,
      undefined,
      { timeoutMs: AI_TIMEOUT_MS },
    );
  },

  summarizeDiscussions(
    projectId: number,
    payload?: AISummarizeRequest,
  ): Promise<AIDiscussionSummaryResponse> {
    return apiClient.post<AIDiscussionSummaryResponse>(
      `/projects/${projectId}/ai/summarize`,
      payload,
      { timeoutMs: AI_TIMEOUT_MS },
    );
  },

  detectGaps(projectId: number): Promise<AIMissingComponentsResponse> {
    return apiClient.post<AIMissingComponentsResponse>(
      `/projects/${projectId}/ai/gaps`,
      undefined,
      { timeoutMs: AI_TIMEOUT_MS },
    );
  },

  explainGitHubChanges(
    projectId: number,
    payload?: AIExplainCodeChangesRequest,
  ): Promise<AICodeChangeExplanationResponse> {
    return apiClient.post<AICodeChangeExplanationResponse>(
      `/projects/${projectId}/ai/github/explain`,
      payload,
      { timeoutMs: AI_TIMEOUT_MS },
    );
  },

  analyzeRepository(
    projectId: number,
    payload?: AIRepositoryAnalyzeRequest,
  ): Promise<AIRepositoryAnalysisResponse> {
    return apiClient.post<AIRepositoryAnalysisResponse>(
      `/projects/${projectId}/ai/repository/analyze`,
      payload,
      { timeoutMs: AI_TIMEOUT_MS },
    );
  },
};
