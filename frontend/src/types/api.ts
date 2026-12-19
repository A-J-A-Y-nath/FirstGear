export interface ResponseMeta {
  timestamp: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string | null;
  meta: ResponseMeta;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: Array<{field?: string; message?: string}> | Record<string, unknown> | null;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorDetail;
  meta: ResponseMeta;
}

export interface NormalizedApiError {
  status: number;
  code: string;
  message: string;
  details?: Array<{field?: string; message?: string}> | Record<string, unknown> | null;
  isNetworkError: boolean;
}

export interface PaginatedData<T> {
  page: number;
  page_size: number;
  total: number;
  items: T[];
}

export interface HealthData {
  status: string;
  service: string;
  version: string;
  environment: string;
}

export interface DatabaseHealthData {
  status: 'connected' | 'unavailable' | string;
  database: string;
  mode: 'postgresql' | 'preview_memory_adapter' | string;
  detail: string;
}
