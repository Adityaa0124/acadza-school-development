import { useRouter } from 'next/router';
import { Button } from '@components/Coaching/ui';

// Shown when a school account opens /coaching. School and coaching accounts are separate, and sending
// this visitor to /login would only bounce them back to the school admin page (the login page skips
// anyone who is already signed in), so they would see the page reload and nothing else.
export function SchoolSessionNotice({ onSwitch }) {
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
      <div className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-6 text-center shadow-sm">
        <h1 className="text-lg font-bold text-black">This area needs a coaching account</h1>
        <p className="mt-2 text-sm text-muted">
          You are signed in with a school account. Coaching centres use their own accounts, which the coaching owner creates.
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button onClick={onSwitch}>Sign out and use a coaching account</Button>
          <Button variant="secondary" onClick={() => router.push('/admin')}>Back to admin</Button>
        </div>
      </div>
    </div>
  );
}
