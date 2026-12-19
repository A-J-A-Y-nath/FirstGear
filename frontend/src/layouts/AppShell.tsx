import {useMemo, useState} from 'react';
import {Outlet, useLocation, useNavigate} from 'react-router-dom';
import {useAuth} from '../auth/useAuth';
import {ConfirmDialog, GlobalSearchModal} from '../components/ui';
import {getNavigationForRole} from '../config/navigation';
import {getHomePathForRole, ROLE_METADATA} from '../config/roles';
import {useSidebar} from '../hooks/useSidebar';
import type {BreadcrumbItem} from '../types/navigation';
import {Sidebar} from './Sidebar';
import {TopHeader} from './TopHeader';

function buildBreadcrumbs(pathname: string, roleLabel: string, homePath: string, navLabel?: string): BreadcrumbItem[] {
  const base: BreadcrumbItem[] = [{label: 'FirstGear', path: homePath}];
  if (pathname === '/account') {
    return [...base, {label: 'Account & Health'}];
  }
  if (pathname === '/unauthorized') {
    return [...base, {label: 'Access Restricted'}];
  }
  if (navLabel) {
    return [...base, {label: roleLabel, path: homePath}, {label: navLabel}];
  }
  return [...base, {label: roleLabel}];
}

export function AppShell() {
  const {user, logout} = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const sidebar = useSidebar();
  const [searchOpen, setSearchOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const navItems = useMemo(() => (user ? getNavigationForRole(user.role) : []), [user]);

  const activeNavItem = useMemo(
    () => navItems.find((item) => item.path === location.pathname),
    [navItems, location.pathname],
  );

  if (!user) return null;

  const roleMeta = ROLE_METADATA[user.role];
  const breadcrumbs = buildBreadcrumbs(
    location.pathname,
    roleMeta.label,
    getHomePathForRole(user.role),
    activeNavItem?.label,
  );

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      navigate('/login', {replace: true});
    } finally {
      setIsLoggingOut(false);
      setLogoutOpen(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#FAF7FC]">
      <Sidebar
        items={navItems}
        roleLabel={roleMeta.label}
        isCollapsed={sidebar.isCollapsed}
        isMobileOpen={sidebar.isMobileOpen}
        onToggleCollapse={sidebar.toggleCollapse}
        onCloseMobile={sidebar.closeMobile}
      />

      <div className="flex flex-1 flex-col min-w-0">
        <TopHeader
          user={user}
          breadcrumbs={breadcrumbs}
          onOpenMobileMenu={sidebar.openMobile}
          onOpenSearch={() => setSearchOpen(true)}
          onRequestLogout={() => setLogoutOpen(true)}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1360px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <GlobalSearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        navItems={navItems}
      />

      <ConfirmDialog
        isOpen={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={handleConfirmLogout}
        title="Sign out of FirstGear?"
        description="Your current session token will be revoked on the server and you will be returned to the sign-in screen."
        confirmLabel="Sign out"
        isLoading={isLoggingOut}
      />
    </div>
  );
}
