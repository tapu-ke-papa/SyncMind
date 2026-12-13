import type { FastAPIErrorBody, FastAPIValidationIssue } from '../types/api';

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string>;
  readonly isNetworkError: boolean;
  readonly isTimeout: boolean;

  constructor(
    message: string,
    options: {
      status: number;
      fieldErrors?: Record<string, string>;
      isNetworkError?: boolean;
      isTimeout?: boolean;
    },
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status;
    this.fieldErrors = options.fieldErrors ?? {};
    this.isNetworkError = options.isNetworkError ?? false;
    this.isTimeout = options.isTimeout ?? false;
  }
}

function formatValidationField(issue: FastAPIValidationIssue): string | null {
  if (!issue.loc || issue.loc.length === 0) {
    return null;
  }
  const relevant = issue.loc.filter((segment) => segment !== 'body' && segment !== 'query' && segment !== 'path');
  const last = relevant[relevant.length - 1] ?? issue.loc[issue.loc.length - 1];
  return typeof last === 'string' || typeof last === 'number' ? String(last) : null;
}

export function parseApiErrorPayload(status: number, payload: unknown): ApiError {
  if (payload && typeof payload === 'object' && 'detail' in payload) {
    const detail = (payload as FastAPIErrorBody).detail;

    if (typeof detail === 'string' && detail.trim()) {
      return new ApiError(detail.trim(), { status });
    }

    if (Array.isArray(detail) && detail.length > 0) {
      const fieldErrors: Record<string, string> = {};
      const messages: string[] = [];

      for (const issue of detail) {
        if (!issue || typeof issue !== 'object') {
          continue;
        }
        const msg = typeof issue.msg === 'string' ? issue.msg.replace(/^Value error,\s*/i, '').trim() : '';
        const field = formatValidationField(issue);
        if (field && msg && !fieldErrors[field]) {
          fieldErrors[field] = msg;
        }
        if (msg) {
          messages.push(field ? `${field}: ${msg}` : msg);
        }
      }

      if (messages.length > 0) {
        return new ApiError(messages.join(' • '), { status, fieldErrors });
      }
    }
  }

  return new ApiError(getDefaultStatusMessage(status), { status });
}

export function getDefaultStatusMessage(status: number): string {
  switch (status) {
    case 400:
      return 'The request could not be processed. Please review your input.';
    case 401:
      return 'Your session is invalid or has expired. Please sign in again.';
    case 403:
      return 'You do not have permission to perform this action.';
    case 404:
      return 'The requested resource was not found.';
    case 409:
      return 'This resource already exists or conflicts with current data.';
    case 422:
      return 'Please check the highlighted fields and try again.';
    case 429:
      return 'Rate limit exceeded. Too many upstream requests were sent — please wait a moment and try again.';
    case 502:
      return 'Upstream service error (HTTP 502). GitHub or the AI microservice returned an invalid response.';
    case 503:
      return 'Service unavailable (HTTP 503). The backend database (PostgreSQL) or AI microservice is currently unavailable.';
    case 504:
      return 'Gateway timeout (HTTP 504). An upstream service took too long to respond. Please retry.';
    default:
      if (status >= 500) {
        return 'The server encountered an unexpected error. Please try again.';
      }
      return `Request failed with status ${status}.`;
  }
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return 'An unexpected error occurred.';
}
