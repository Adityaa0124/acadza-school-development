import { useSelector } from '../../coaching/store/hooks';
import { EmptyState } from '@components/Coaching/ui';

export function RequireRole({ roles, children }) {
  const user = useSelector((s) => s.auth.user);
  if (!roles.includes(user?.role)) {
    return <EmptyState icon="lock" title="You do not have access to this page." />;
  }
  return children;
}
