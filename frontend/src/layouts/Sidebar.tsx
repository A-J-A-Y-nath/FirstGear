import {NavLink} from 'react-router-dom';
import {ChevronLeft, ChevronRight, X} from 'lucide-react';
import {BrandLogo} from '../components/ui/BrandLogo';
import type {NavItem} from '../types/navigation';
import {cn} from '../utils/cn';

interface SidebarProps {
  items: NavItem[];
  roleLabel: string;
  isCollapsed: boolean;
  isMobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
}

const SECTION_ORDER: Array<NavItem['section']> = ['Main', 'Operations', 'Workspace', 'System'];

export function Sidebar({
  items,
  roleLabel,
  isCollapsed,
  isMobileOpen,
  onToggleCollapse,
  onCloseMobile,
}: SidebarProps) {
  const grouped = SECTION_ORDER.map((section) => ({
    section,
    items: items.filter((item) => item.section === section),
  })).filter((group) => group.items.length > 0);

  const renderContent = (collapsed: boolean, mobile: boolean) => (
    <div className="flex h-full flex-col bg-[#48235C] text-white">
      {/* Brand header */}
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-white/10',
          collapsed ? 'justify-center px-3' : 'justify-between px-5',
        )}
      >
        <BrandLogo variant="light" collapsed={collapsed} />
        {mobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-[#E8DDF0] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Role context caption */}
      {!collapsed && (
        <div className="px-5 pt-4 pb-1">
          <p className="text-xs font-medium text-[#D7C3E4] truncate">{roleLabel}</p>
        </div>
      )}

      {/* Navigation groups */}
      <nav
        aria-label="Primary navigation"
        className={cn('sidebar-scroll flex-1 overflow-y-auto py-3 space-y-5', collapsed ? 'px-2.5' : 'px-3')}
      >
        {grouped.map((group) => (
          <div key={group.section} className="space-y-1">
            {!collapsed && (
              <p className="px-2.5 pb-1 text-[11px] font-medium text-[#C5A9D6]">
                {group.section}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.id}
                  to={item.path}
                  onClick={mobile ? onCloseMobile : undefined}
                  title={collapsed ? item.label : undefined}
                  className={({isActive}) =>
                    cn(
                      'group flex items-center rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap',
                      collapsed ? 'justify-center h-10 w-10 mx-auto' : 'gap-3 px-3 py-2.5',
                      isActive
                        ? 'bg-[#6E3481] text-white shadow-[0_1px_2px_rgba(0,0,0,0.16)]'
                        : 'text-[#EDE2F5] hover:bg-[#5A2C70] hover:text-white',
                    )
                  }
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  {!collapsed && (
                    <span className="truncate flex-1">{item.label}</span>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Desktop collapse toggle */}
      {!mobile && (
        <div className="shrink-0 border-t border-white/10 p-3">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'flex w-full items-center rounded-lg py-2 text-xs font-medium text-[#E8DDF0] hover:bg-[#5A2C70] hover:text-white transition-colors cursor-pointer',
              collapsed ? 'justify-center px-0' : 'gap-2.5 px-3',
            )}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4 shrink-0" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">Collapse sidebar</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className={cn(
          'hidden lg:block shrink-0 transition-[width] duration-200 ease-out h-screen sticky top-0',
          isCollapsed ? 'w-[76px]' : 'w-[256px]',
        )}
      >
        {renderContent(isCollapsed, false)}
      </aside>

      {/* Mobile slide-out navigation drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#2A1438]/55 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[268px] max-w-[85vw] shadow-2xl">
            {renderContent(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}
