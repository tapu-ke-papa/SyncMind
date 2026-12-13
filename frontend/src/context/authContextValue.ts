import { createContext } from 'react';
import type { UserLoginRequest, UserRegisterRequest, UserResponse } from '../types/api';

export type AuthStatus = 'initializing' | 'authenticated' | 'unauthenticated';

export interface AuthContextValue {
  status: AuthStatus;
  user: UserResponse | null;
  sessionNotice: string | null;
  bootstrapError: string | null;
  login: (payload: UserLoginRequest) => Promise<UserResponse>;
  register: (payload: UserRegisterRequest) => Promise<UserResponse>;
  logout: () => void;
  clearSessionNotice: () => void;
  retrySessionRestore: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
