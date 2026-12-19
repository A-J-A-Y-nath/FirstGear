import {apiClient} from './apiClient';
import type {ApiResponse, DatabaseHealthData, HealthData} from '../types/api';

export interface CombinedHealthResult {
  api: HealthData | null;
  apiReachable: boolean;
  db: DatabaseHealthData | null;
  dbConnected: boolean;
  checkedAt: string;
}

export const healthService = {
  async checkApi(): Promise<HealthData> {
    const response = await apiClient.get<ApiResponse<HealthData>>('/health');
    return response.data.data;
  },

  async checkDatabase(): Promise<{data: DatabaseHealthData; connected: boolean}> {
    try {
      const response = await apiClient.get<ApiResponse<DatabaseHealthData>>('/health/db', {
        validateStatus: (status) => status === 200 || status === 503,
      });
      return {
        data: response.data.data,
        connected: response.status === 200 && response.data.data.status === 'connected',
      };
    } catch {
      return {
        data: {
          status: 'unavailable',
          database: 'postgresql',
          mode: 'unreachable',
          detail: 'Could not reach the database health endpoint.',
        },
        connected: false,
      };
    }
  },

  async checkAll(): Promise<CombinedHealthResult> {
    const checkedAt = new Date().toISOString();
    let api: HealthData | null = null;
    let apiReachable = false;

    try {
      api = await this.checkApi();
      apiReachable = api.status === 'ok';
    } catch {
      apiReachable = false;
    }

    const dbResult = apiReachable
      ? await this.checkDatabase()
      : {
          data: {
            status: 'unavailable',
            database: 'postgresql',
            mode: 'unreachable',
            detail: 'API server must be reachable before verifying database connectivity.',
          },
          connected: false,
        };

    return {
      api,
      apiReachable,
      db: dbResult.data,
      dbConnected: dbResult.connected,
      checkedAt,
    };
  },
};
