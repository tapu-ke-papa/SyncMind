import { API_BASE_URL, IS_MOCK_MODE, REQUEST_TIMEOUT_MS } from '../constants/config';
import { ApiError, parseApiErrorPayload } from '../utils/errorParser';
import { tokenStorage } from './tokenStorage';

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  authenticated?: boolean;
  timeoutMs?: number;
}

type UnauthorizedHandler = () => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;
let mockModeOverride: boolean | null = null;

export function registerUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

export function setMockModeOverride(enabled: boolean | null): void {
  mockModeOverride = enabled;
}

export function isMockModeEnabled(): boolean {
  return import.meta.env.DEV && (mockModeOverride ?? IS_MOCK_MODE);
}

function buildUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {
    body,
    authenticated = true,
    timeoutMs = REQUEST_TIMEOUT_MS,
    headers: customHeaders,
    signal: externalSignal,
    ...restInit
  } = options;

  const headers = new Headers(customHeaders);
  headers.set('Accept', 'application/json');
  if (/\.ngrok(-free)?\.(dev|app|io)\b/i.test(API_BASE_URL)) {
    headers.set('ngrok-skip-browser-warning', 'true');
  }

  let serializedBody: BodyInit | undefined;
  if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
    serializedBody = JSON.stringify(body);
  }

  if (authenticated) {
    const token = tokenStorage.getToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  // Explicit opt-in development mock transport; never triggered as a fallback on fetch failure.
  if (isMockModeEnabled()) {
    const { handleMockApiRequest } = await import('../mocks/mockApiRouter');
    return handleMockApiRequest<T>(restInit.method ?? 'GET', path, {
      headers,
      body,
      onUnauthorized: authenticated ? (unauthorizedHandler ?? undefined) : undefined,
    });
  }

  const controller = new AbortController();
  let timedOut = false;

  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', () => controller.abort(), { once: true });
    }
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path), {
      ...restInit,
      headers,
      body: serializedBody,
      signal: controller.signal,
    });
  } catch (error) {
    window.clearTimeout(timeoutId);
    if (timedOut) {
      throw new ApiError('Request timed out while waiting for the SyncMind server.', {
        status: 0,
        isTimeout: true,
      });
    }
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError('Request was cancelled.', { status: 0 });
    }
    throw new ApiError(
      'Unable to connect to the SyncMind backend. Check that the server is running.',
      { status: 0, isNetworkError: true },
    );
  } finally {
    window.clearTimeout(timeoutId);
  }

  if (response.status === 204 || response.status === 205) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') || '';
  let parsedPayload: unknown = null;

  if (contentType.includes('application/json')) {
    const text = await response.text();
    if (text.trim().length > 0) {
      try {
        parsedPayload = JSON.parse(text);
      } catch {
        parsedPayload = null;
      }
    }
  } else {
    const text = await response.text();
    if (text.trim().length > 0) {
      try {
        parsedPayload = JSON.parse(text);
      } catch {
        parsedPayload = text;
      }
    }
  }

  if (!response.ok) {
    const apiError = parseApiErrorPayload(response.status, parsedPayload);
    if (response.status === 401 && authenticated && unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw apiError;
  }

  return parsedPayload as T;
}

export const apiClient = {
  get: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'GET' }),

  post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'POST', body }),

  put: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'PUT', body }),

  delete: <T = void>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'DELETE' }),
};
