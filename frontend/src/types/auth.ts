/**
 * Shared authentication types aligned with backend Pydantic schemas.
 * Note: Learner and Parent intentionally share one single role (`learner_parent`).
 */
export enum UserRole {
  ADMIN_OWNER = 'admin_owner',
  OFFICE_STAFF = 'office_staff',
  INSTRUCTOR = 'instructor',
  LEARNER_PARENT = 'learner_parent',
}

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  role_label: string;
  permissions: string[];
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserSummary {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  role_label: string;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: AuthUser;
}

export interface SetupStatus {
  requires_initial_admin: boolean;
  setup_enabled: boolean;
}

export interface SetupAdminRequest {
  full_name: string;
  email: string;
  password: string;
}

export interface RegisterRequest {
  full_name: string;
  email: string;
  password: string;
}

export interface CreateUserRequest {
  full_name: string;
  email: string;
  password: string;
  role: UserRole;
}
