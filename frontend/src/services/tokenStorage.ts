import { ACCESS_TOKEN_STORAGE_KEY } from '../constants/config';

/**
 * Isolated JWT access-token storage abstraction.
 *
 * SECURITY NOTE (Hackathon Integration Fallback):
 * The current FastAPI backend issues stateless 30-minute access tokens only,
 * with no `/auth/refresh` endpoint and no `HttpOnly` cookie session support.
 * Because storing tokens in browser-readable storage (`sessionStorage`) is
 * vulnerable to XSS if untrusted scripts execute on the origin, this module
 * isolates storage behind a single interface so it can later be swapped to
 * in-memory access tokens paired with `HttpOnly` refresh cookies without
 * changing application or feature code.
 */

export interface JwtClaims {
  sub?: string;
  iat?: number;
  exp?: number;
}

export const tokenStorage = {
  getToken(): string | null {
    try {
      return window.sessionStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  },

  setToken(token: string): void {
    try {
      window.sessionStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, token);
    } catch {
      // Ignore storage quota / privacy mode failures; caller handles memory state.
    }
  },

  clearToken(): void {
    try {
      window.sessionStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    } catch {
      // Ignore storage access failures.
    }
  },

  decodeClaims(token: string): JwtClaims | null {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) {
        return null;
      }
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const json = atob(padded);
      return JSON.parse(json) as JwtClaims;
    } catch {
      return null;
    }
  },

  isTokenExpired(token: string): boolean {
    const claims = tokenStorage.decodeClaims(token);
    if (!claims || typeof claims.exp !== 'number') {
      return false;
    }
    return claims.exp * 1000 <= Date.now();
  },
};
