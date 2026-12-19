import {Navigate, useLocation} from 'react-router-dom';
import {LoadingState} from '../components/ui/LoadingState';
import {useAuth} from './useAuth';
import type {ReactNode} from 'react';

export function ProtectedRoute({children}: {children: ReactNode}) {
  const {isAuthenticated, isInitializing} = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF7FC]">
        <LoadingState label="Verifying your session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        state={{from: `${location.pathname}${location.search}`}}
        replace
      />
    );
  }

  return <>{children}</>;
}
