const rawBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

export const API_BASE_URL = rawBaseUrl.trim().replace(/\/+$/, '');
export const REQUEST_TIMEOUT_MS = 15000;
export const ACCESS_TOKEN_STORAGE_KEY = 'syncmind.auth.access_token';
export const ACTIVE_TEAM_STORAGE_KEY = 'syncmind.workspace.active_team_id';
export const THEME_STORAGE_KEY = 'syncmind.theme';

/**
 * Explicit development-only mock mode flag.
 * Always false in production builds; never activates automatically on real API failure.
 */
export const IS_MOCK_MODE =
  import.meta.env.DEV && import.meta.env.VITE_USE_MOCK_API === 'true';
