import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { authService } from '../features/auth/services/authService';
import { registerUnauthorizedHandler } from '../services/apiClient';
import { tokenStorage } from '../services/tokenStorage';
import type { UserLoginRequest, UserRegisterRequest, UserResponse } from '../types/api';
import { ApiError, getErrorMessage } from '../utils/errorParser';
import { AuthContext, type AuthContextValue, type AuthStatus } from './authContextValue';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('initializing');
  const [user, setUser] = useState<UserResponse | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);

  const handleUnauthorized = useCallback(() => {
    tokenStorage.clearToken();
    setUser(null);
    setStatus('unauthenticated');
    setBootstrapError(null);
    setSessionNotice('Your session expired or is no longer valid. Please sign in again.');
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(handleUnauthorized);
    return () => registerUnauthorizedHandler(null);
  }, [handleUnauthorized]);

  const restoreSession = useCallback(async () => {
    const token = tokenStorage.getToken();
    if (!token) {
      setUser(null);
      setBootstrapError(null);
      setStatus('unauthenticated');
      return;
    }

    if (tokenStorage.isTokenExpired(token)) {
      tokenStorage.clearToken();
      setUser(null);
      setBootstrapError(null);
      setSessionNotice('Your 30-minute session expired. Please sign in again.');
      setStatus('unauthenticated');
      return;
    }

    setStatus('initializing');
    setBootstrapError(null);

    try {
      const currentUser = await authService.getCurrentUser();
      setUser(currentUser);
      setStatus('authenticated');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        // Unauthorized callback already cleared state and set sessionNotice.
        return;
      }
      setBootstrapError(getErrorMessage(error));
      setStatus('unauthenticated');
    }
  }, []);

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  const login = useCallback(async (payload: UserLoginRequest): Promise<UserResponse> => {
    setSessionNotice(null);
    setBootstrapError(null);
    const tokenResponse = await authService.login(payload);
    tokenStorage.setToken(tokenResponse.access_token);

    try {
      const currentUser = await authService.getCurrentUser();
      setUser(currentUser);
      setStatus('authenticated');
      return currentUser;
    } catch (error) {
      tokenStorage.clearToken();
      setUser(null);
      setStatus('unauthenticated');
      throw error;
    }
  }, []);

  const register = useCallback(async (payload: UserRegisterRequest): Promise<UserResponse> => {
    return authService.register(payload);
  }, []);

  const logout = useCallback(() => {
    // Client-side logout only; backend issues stateless JWTs with no revocation endpoint.
    tokenStorage.clearToken();
    setUser(null);
    setBootstrapError(null);
    setSessionNotice(null);
    setStatus('unauthenticated');
  }, []);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      sessionNotice,
      bootstrapError,
      login,
      register,
      logout,
      clearSessionNotice,
      retrySessionRestore: restoreSession,
    }),
    [
      status,
      user,
      sessionNotice,
      bootstrapError,
      login,
      register,
      logout,
      clearSessionNotice,
      restoreSession,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
