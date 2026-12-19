import {ChevronDown, ChevronRight, LogOut, Menu, Search, UserCircle} from 'lucide-react';
import {Link} from 'react-router-dom';
import {DropdownMenu, NotificationPanel} from '../components/ui';
import type {AuthUser} from '../types/auth';
import type {BreadcrumbItem} from '../types/navigation';
import {getInitials} from '../utils/format';

interface TopHeaderProps {
  user: AuthUser;
  breadcrumbs: BreadcrumbItem[];
  onOpenMobileMenu: () => void;
  onOpenSearch: () => void;
  onRequestLogout: () => void;
}

export function TopHeader({
  user,
  breadcrumbs,
  onOpenMobileMenu,
  onOpenSearch,
  onRequestLogout,
}: TopHeaderProps) {
  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#E8DDF0] bg-white px-4 sm:px-6">
      {/* Left: mobile menu toggle + breadcrumbs */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E8DDF0] text-[#48235C] hover:bg-[#F6ECFA] lg:hidden cursor-pointer"
        >
          <Menu className="h-[18px] w-[18px]" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0 overflow-hidden">
          {breadcrumbs.map((crumb, index) => {
            const isLast = index === breadcrumbs.length - 1;
            return (
              <div key={`${crumb.label}-${index}`} className="flex items-center gap-1.5 min-w-0">
                {index > 0 && (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#B8A2C9]" aria-hidden="true" />
                )}
                {crumb.path && !isLast ? (
                  <Link
                    to={crumb.path}
                    className="truncate text-[#6E5780] hover:text-[#48235C] transition-colors whitespace-nowrap"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span
                    className={
                      isLast
                        ? 'truncate font-semibold text-[#2A1438] whitespace-nowrap'
                        : 'truncate text-[#6E5780] whitespace-nowrap'
                    }
                  >
                    {crumb.label}
                  </span>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Right: search trigger, notifications, user profile dropdown */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenSearch}
          className="flex h-9 items-center gap-2 rounded-lg border border-[#E8DDF0] bg-[#FAF7FC] px-3 text-xs text-[#6E5780] hover:border-[#A569BD] hover:text-[#48235C] transition-colors cursor-pointer"
          aria-label="Search workspace"
        >
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden md:inline whitespace-nowrap">Search pages...</span>
        </button>

        <NotificationPanel />

        <div className="h-6 w-px bg-[#E8DDF0] mx-1 hidden sm:block" aria-hidden="true" />

        <DropdownMenu
          align="right"
          panelClassName="w-[250px]"
          trigger={
            <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-[#F6ECFA] transition-colors">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#48235C] text-xs font-semibold text-white">
                {getInitials(user.full_name)}
              </span>
              <div className="hidden sm:flex flex-col text-left leading-tight max-w-[140px]">
                <span className="truncate text-xs font-semibold text-[#2A1438]">
                  {user.full_name}
                </span>
                <span className="truncate text-[11px] text-[#7E668F]">
                  {user.role_label}
                </span>
              </div>
              <ChevronDown className="hidden sm:block h-3.5 w-3.5 text-[#7E668F] shrink-0" />
            </div>
          }
        >
          {(close) => (
            <div className="space-y-1">
              <div className="px-3 py-2 border-b border-[#EFE7F5]">
                <p className="text-sm font-semibold text-[#2A1438] truncate">{user.full_name}</p>
                <p className="text-xs text-[#6E5780] truncate">{user.email}</p>
                <p className="mt-1 text-[11px] font-medium text-[#6E3481]">{user.role_label}</p>
              </div>
              <Link
                to="/account"
                onClick={close}
                role="menuitem"
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[#3A1B4C] hover:bg-[#F6ECFA] transition-colors"
              >
                <UserCircle className="h-4 w-4 text-[#6E3481]" />
                <span>Account & Health</span>
              </Link>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  close();
                  onRequestLogout();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[#991B1B] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign out</span>
              </button>
            </div>
          )}
        </DropdownMenu>
      </div>
    </header>
  );
}
