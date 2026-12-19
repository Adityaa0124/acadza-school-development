import { useDispatch, useSelector } from '../../coaching/store/hooks';
import { bootstrapAuth } from '../../coaching/store/authSlice';
import { Alert, Button } from '@components/Coaching/ui';

// Shown when the sign-in check could not reach the server. The token is kept, so Retry signs in again.
export function AuthRetry() {
  const dispatch = useDispatch();
  const error = useSelector((s) => s.auth.error);
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Alert tone="bad" role="alert" title="Could not reach the server" actions={<Button onClick={() => dispatch(bootstrapAuth())}>Retry</Button>}>
        {error?.message}
      </Alert>
    </div>
  );
}
