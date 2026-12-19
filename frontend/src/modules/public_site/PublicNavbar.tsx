import {useState} from 'react';
import {Link, NavLink} from 'react-router-dom';
import {ArrowRight, Menu, X} from 'lucide-react';
import {useAuth} from '../../auth/useAuth';
import {BrandLogo, Button} from '../../components/ui';
import {getHomePathForRole} from '../../config/roles';
import {cn} from '../../utils/cn';

const NAV_LINKS = [
  {label: 'Home', to: '/'},
  {label: 'About', to: '/about'},
  {label: 'Training', to: '/training'},
  {label: 'Services', to: '/services'},
  {label: 'Contact', to: '/contact'},
];

export function PublicNavbar() {
  const {isAuthenticated, user} = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const dashboardPath = user ? getHomePathForRole(user.role) : '/login';

  return (
    <header className="sticky top-0 z-40 border-b border-[#E8DDF0]/90 bg-white/92 backdrop-blur-md">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-6 px-6 lg:px-8">
        <Link to="/" className="shrink-0" aria-label="FirstGear home">
          <BrandLogo variant="dark" />
        </Link>

        {/* Desktop links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
          {NAV_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({isActive}) =>
                cn(
                  'rounded-lg px-3.5 py-2 text-sm font-medium transition-colors duration-150',
                  isActive
                    ? 'bg-[#F6ECFA] text-[#48235C]'
                    : 'text-[#5F4770] hover:bg-[#FAF7FC] hover:text-[#48235C]',
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Desktop auth CTAs */}
        <div className="hidden md:flex items-center gap-2.5">
          {isAuthenticated && user ? (
            <Link to={dashboardPath}>
              <Button size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
                Go to Dashboard
              </Button>
            </Link>
          ) : (
            <>
              <Link to="/login">
                <Button variant="ghost" size="sm">
                  Login
                </Button>
              </Link>
              <Link to="/signup">
                <Button size="sm">Sign Up</Button>
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          className="inline-flex md:hidden h-10 w-10 items-center justify-center rounded-lg border border-[#E8DDF0] text-[#48235C] hover:bg-[#F6ECFA] cursor-pointer"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="border-t border-[#EFE7F5] bg-white px-6 pb-5 pt-3 md:hidden shadow-lg">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({isActive}) =>
                  cn(
                    'rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[#F6ECFA] text-[#48235C]'
                      : 'text-[#5F4770] hover:bg-[#FAF7FC]',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-[#EFE7F5] pt-4">
            {isAuthenticated && user ? (
              <Link to={dashboardPath} onClick={() => setMobileOpen(false)}>
                <Button className="w-full" rightIcon={<ArrowRight className="h-4 w-4" />}>
                  Go to Dashboard
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileOpen(false)}>
                  <Button variant="outline" className="w-full">
                    Login
                  </Button>
                </Link>
                <Link to="/signup" onClick={() => setMobileOpen(false)}>
                  <Button className="w-full">Sign Up</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
