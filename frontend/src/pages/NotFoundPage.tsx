import {Link} from 'react-router-dom';
import {useAuth} from '../auth/useAuth';
import {Button, Card} from '../components/ui';
import {getHomePathForRole} from '../config/roles';

export function NotFoundPage() {
  const {user} = useAuth();
  const destination = user ? getHomePathForRole(user.role) : '/login';

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FAF7FC] p-4">
      <Card className="max-w-md w-full text-center p-8">
        <p className="font-mono text-sm font-medium text-[#A569BD]">404</p>
        <h1 className="mt-2 text-xl font-bold text-[#2A1438]">Page not found</h1>
        <p className="mt-2 text-sm text-[#5F4770]">
          The requested address does not exist inside this FirstGear workspace.
        </p>
        <div className="mt-6 flex justify-center">
          <Link to={destination}>
            <Button>{user ? 'Go to dashboard' : 'Go to sign in'}</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
