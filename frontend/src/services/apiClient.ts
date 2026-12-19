import axios, {type AxiosError, type AxiosInstance} from 'axios';
import {appEnv} from '../config/env';
import type {ApiErrorResponse, NormalizedApiError} from '../types/api';
import {authTokenStore} from '../utils/storage';

let unauthorizedHandler: (() => void) | null = null;

export function registerUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

/**
 * Centralized Axios client shared by all four developer modules.
 * Never instantiate a separate competing Axios instance inside a feature module.
 */
export const apiClient: AxiosInstance = axios.create({
  baseURL: appEnv.apiBaseUrl,
  timeout: appEnv.apiTimeoutMs,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = authTokenStore.get();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiErrorResponse>) => {
    const status = error.response?.status ?? 0;
    const isAuthRoute = error.config?.url?.includes('/auth/login') || error.config?.url?.includes('/auth/setup-admin');
    if (status === 401 && !isAuthRoute && authTokenStore.get()) {
      unauthorizedHandler?.();
    }
    return Promise.reject(normalizeApiError(error));
  },
);

export function normalizeApiError(error: unknown): NormalizedApiError {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const status = error.response?.status ?? 0;
    const payload = error.response?.data;

    if (!error.response) {
      return {
        status: 0,
        code: 'NETWORK_UNAVAILABLE',
        message: 'Unable to reach the FirstGear API server. Check that the backend is running.',
        isNetworkError: true,
      };
    }

    if (payload && typeof payload === 'object' && 'error' in payload && payload.error) {
      return {
        status,
        code: payload.error.code || `HTTP_${status}`,
        message: payload.error.message || 'Request failed.',
        details: payload.error.details ?? null,
        isNetworkError: false,
      };
    }

    return {
      status,
      code: `HTTP_${status}`,
      message: error.message || 'An unexpected API error occurred.',
      isNetworkError: false,
    };
  }

  if (typeof error === 'object' && error !== null && 'code' in error && 'message' in error) {
    return error as NormalizedApiError;
  }

  return {
    status: 0,
    code: 'UNKNOWN_ERROR',
    message: error instanceof Error ? error.message : 'An unexpected error occurred.',
    isNetworkError: false,
  };
}
