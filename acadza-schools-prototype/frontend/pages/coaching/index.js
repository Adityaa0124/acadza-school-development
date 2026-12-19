import { useEffect } from 'react';
import Shell from '@components/Coaching/Shell';
import { Spinner } from '@components/Coaching/ui';
import { useRouter } from '../../coaching/navigation';
import { useSelector } from '../../coaching/store/hooks';

// /coaching sends each coaching role to its first screen (the Shell sends signed-out visitors to /login).
const HOME = { superadmin: '/dashboard', staff: '/students', teacher: '/teaching' };

function CoachingHome() {
  const router = useRouter();
  const role = useSelector((s) => s.auth.user?.role);
  useEffect(() => { router.replace(HOME[role] || '/login'); }, [role, router]);
  return <Spinner />;
}

export default function CoachingPage() {
  return <Shell><CoachingHome /></Shell>;
}
