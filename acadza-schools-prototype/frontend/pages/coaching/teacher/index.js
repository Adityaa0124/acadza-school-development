import { useEffect } from 'react';
import { useRouter } from '../../../coaching/navigation';
import { Spinner } from '@components/Coaching/ui';
import Shell from '@components/Coaching/Shell';

function TeacherPage() {
  const router = useRouter();
  useEffect(() => { router.replace('/teaching'); }, [router]);
  return <div className="flex min-h-[40vh] items-center justify-center"><Spinner /></div>;
}

export default function CoachingPage() {
  return <Shell><TeacherPage /></Shell>;
}
