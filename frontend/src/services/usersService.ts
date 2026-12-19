import {apiClient} from './apiClient';
import type {ApiResponse, PaginatedData} from '../types/api';
import type {CreateUserRequest, UserRole, UserSummary} from '../types/auth';

export interface ListUsersParams {
  page?: number;
  page_size?: number;
  role?: UserRole | '';
  search?: string;
}

export const usersService = {
  async listUsers(params: ListUsersParams = {}): Promise<PaginatedData<UserSummary>> {
    const query: Record<string, string | number> = {
      page: params.page ?? 1,
      page_size: params.page_size ?? 20,
    };
    if (params.role) query.role = params.role;
    if (params.search?.trim()) query.search = params.search.trim();

    const response = await apiClient.get<ApiResponse<PaginatedData<UserSummary>>>('/admin/users', {
      params: query,
    });
    return response.data.data;
  },

  async createUser(payload: CreateUserRequest): Promise<UserSummary> {
    const response = await apiClient.post<ApiResponse<UserSummary>>('/admin/users', payload);
    return response.data.data;
  },
};
