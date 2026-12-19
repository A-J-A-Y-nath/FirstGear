import {Navigate} from 'react-router-dom';
import type {ReactNode} from 'react';
import type {UserRole} from '../types/auth';
import {useAuth} from './useAuth';

interface RoleGuardProps {
  allowedRoles: UserRole[];
  children: ReactNode;
}

export function RoleGuard({allowedRoles, children}: RoleGuardProps) {
  const {user} = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <>{children}</>;
}
