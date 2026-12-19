import {apiClient} from './apiClient';
import type {ApiResponse} from '../types/api';
import type {
  AuthUser,
  LoginRequest,
  RegisterRequest,
  SetupAdminRequest,
  SetupStatus,
  TokenResponse,
} from '../types/auth';

export const authService = {
  async getSetupStatus(): Promise<SetupStatus> {
    const response = await apiClient.get<ApiResponse<SetupStatus>>('/auth/setup-status');
    return response.data.data;
  },

  async setupInitialAdmin(payload: SetupAdminRequest): Promise<AuthUser> {
    const response = await apiClient.post<ApiResponse<AuthUser>>('/auth/setup-admin', payload);
    return response.data.data;
  },

  async register(payload: RegisterRequest): Promise<TokenResponse> {
    const response = await apiClient.post<ApiResponse<TokenResponse>>('/auth/register', payload);
    return response.data.data;
  },

  async login(payload: LoginRequest): Promise<TokenResponse> {
    const response = await apiClient.post<ApiResponse<TokenResponse>>('/auth/login', payload);
    return response.data.data;
  },

  async getCurrentUser(): Promise<AuthUser> {
    const response = await apiClient.get<ApiResponse<AuthUser>>('/auth/me');
    return response.data.data;
  },

  async logout(): Promise<void> {
    await apiClient.post<ApiResponse<{revoked: boolean}>>('/auth/logout');
  },
};
