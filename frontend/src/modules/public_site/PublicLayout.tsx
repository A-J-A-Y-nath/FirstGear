import {useEffect} from 'react';
import {Outlet, useLocation} from 'react-router-dom';
import {PublicFooter} from './PublicFooter';
import {PublicNavbar} from './PublicNavbar';

export function PublicLayout() {
  const {pathname} = useLocation();

  useEffect(() => {
    window.scrollTo({top: 0, behavior: 'auto'});
  }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF7FC] text-[#2A1438]">
      <PublicNavbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <PublicFooter />
    </div>
  );
}
