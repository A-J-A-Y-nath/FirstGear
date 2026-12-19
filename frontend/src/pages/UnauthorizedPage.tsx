import {ShieldAlert} from 'lucide-react';
import {Link} from 'react-router-dom';
import {useAuth} from '../auth/useAuth';
import {Button, Card} from '../components/ui';
import {getHomePathForRole} from '../config/roles';

export function UnauthorizedPage() {
  const {user} = useAuth();
  const homePath = user ? getHomePathForRole(user.role) : '/login';

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <Card className="max-w-md w-full text-center p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F6ECFA] text-[#6E3481]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-[#2A1438]">Access restricted</h1>
        <p className="mt-2 text-sm text-[#5F4770] leading-relaxed">
          Your current role{user ? ` (${user.role_label})` : ''} does not have permission to open
          this page. Protected routes enforce role checks on both client navigation and backend APIs.
        </p>
        <div className="mt-6 flex justify-center">
          <Link to={homePath}>
            <Button>Return to my dashboard</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
