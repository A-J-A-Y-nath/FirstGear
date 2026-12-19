export const appEnv = {
  appName: import.meta.env.VITE_APP_NAME || 'FirstGear',
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, ''),
  apiTimeoutMs: Number.parseInt(import.meta.env.VITE_API_TIMEOUT_MS || '15000', 10) || 15000,
};
