import type {LucideIcon} from 'lucide-react';
import type {UserRole} from './auth';

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  section: 'Main' | 'Operations' | 'Workspace' | 'System';
  allowedRoles: UserRole[];
  description?: string;
  isPlaceholder?: boolean;
  ownerLabel?: string;
}

export interface BreadcrumbItem {
  label: string;
  path?: string;
}
