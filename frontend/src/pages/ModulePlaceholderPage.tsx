import {ArrowLeft, Layers} from 'lucide-react';
import {Link} from 'react-router-dom';
import {Button, Card, EmptyState, PageHeader} from '../components/ui';

interface ModulePlaceholderPageProps {
  title: string;
  description: string;
  owner: string;
  modulePath: string;
  backPath: string;
}

export function ModulePlaceholderPage({
  title,
  description,
  owner,
  modulePath,
  backPath,
}: ModulePlaceholderPageProps) {
  return (
    <div className="space-y-6">
      <PageHeader
        meta={`${owner} · Reserved Module Route`}
        title={title}
        description={description}
        actions={
          <Link to={backPath}>
            <Button variant="outline" size="sm" leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}>
              Back to dashboard
            </Button>
          </Link>
        }
      />

      <Card>
        <EmptyState
          icon={<Layers className="h-5 w-5" />}
          title="Module foundation ready for extension"
          description={`This business workflow is intentionally excluded from the initial skeleton. Implement it inside ${modulePath} using the shared Axios client, auth context, and UI component library.`}
        />
      </Card>
    </div>
  );
}
