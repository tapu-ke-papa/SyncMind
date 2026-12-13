import { apiClient } from '../../../services/apiClient';
import type {
  TokenResponse,
  UserLoginRequest,
  UserRegisterRequest,
  UserResponse,
} from '../../../types/api';

export const authService = {
  register(payload: UserRegisterRequest): Promise<UserResponse> {
    return apiClient.post<UserResponse>('/auth/register', payload, {
      authenticated: false,
    });
  },

  login(payload: UserLoginRequest): Promise<TokenResponse> {
    return apiClient.post<TokenResponse>('/auth/login', payload, {
      authenticated: false,
    });
  },

  getCurrentUser(): Promise<UserResponse> {
    return apiClient.get<UserResponse>('/auth/me');
  },
};
