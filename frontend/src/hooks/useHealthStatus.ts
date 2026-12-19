import {useCallback, useEffect, useState} from 'react';
import {healthService, type CombinedHealthResult} from '../services/healthService';

export function useHealthStatus(autoRun = true) {
  const [result, setResult] = useState<CombinedHealthResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const check = useCallback(async () => {
    setIsLoading(true);
    try {
      const next = await healthService.checkAll();
      setResult(next);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (autoRun) {
      void check();
    }
  }, [autoRun, check]);

  return {result, isLoading, refresh: check};
}
