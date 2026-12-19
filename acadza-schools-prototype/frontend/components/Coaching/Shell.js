import { useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import { useRouter as useNextRouter } from 'next/router';
import Loader2 from '@components/Custom/Loader2';
import Link from '@components/Coaching/Link';
import { Icon } from '@components/Coaching/Icon';
import { Avatar } from '@components/Coaching/ui';
import { BrandMark } from '@components/Coaching/BrandMark';
import { AuthRetry } from '@components/Coaching/AuthRetry';
import { SchoolSessionNotice } from '@components/Coaching/SchoolSessionNotice';
import { useAuth } from '@context/auth/authContext';
import { useDispatch, useSelector } from '../../coaching/store/hooks';
import { bootstrapAuth, loadSettings, logoutUser } from '../../coaching/store/authSlice';
import { usePathname, useRouter } from '../../coaching/navigation';
import { ROLE_LABEL } from '../../coaching/utils/format';

// The coaching area's frame: the school admin header look (white sticky bar, "Acadza" wordmark
// and a pill naming the module) with the LMS role-based menu on the left. Every coaching page
// renders its screen inside <Shell>, which mounts the screen only after the coaching sign-in
// check and router.isReady, so screens can read their [id] and ?query on first render.
export const MENU = {
  superadmin: [
    ['Dashboard', '/dashboard', 'dashboard'],
    ['Students', '/students', 'students'],
    ['New admission', '/students/new', 'admission'],
    ['Fees', '/fees', 'fees'],
    ['Classes', '/teaching', 'book'],
    ['Parent updates', '/parent-updates', 'calendar'],
    ['Targets', '/targets', 'targets'],
    ['Centres and batches', '/setup', 'centres'],
    ['Staff accounts', '/staff', 'staff'],
    ['Settings', '/settings', 'settings'],
  ],
  staff: [
    ['Students', '/students', 'students'],
    ['New admission', '/students/new', 'admission'],
    ['Fees', '/fees', 'fees'],
    ['Classes', '/teaching', 'book'],
    ['Parent updates', '/parent-updates', 'calendar'],
  ],
  teacher: [
    ['My batches', '/teaching', 'book'],
  ],
};

// The longest menu link that the current page sits under is the active one.
function activeHref(links, pathname) {
  return links
    .map(([, href]) => href)
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];
}

let settingsRequested = false;

function Menu({ links, active, onPick }) {
  return links.map(([label, href, icon]) => {
    const isActive = href === active;
    return (
      <Link
        key={href}
        href={href}
        onClick={onPick}
        aria-current={isActive ? 'page' : undefined}
        className={`group flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-sm transition-colors ${isActive ? 'bg-primary-8 font-bold text-primary' : 'font-semibold text-black/80 hover:bg-hotlightgreen hover:text-primary'}`}
      >
        <Icon name={icon} className={`h-5 w-5 ${isActive ? 'text-primary' : 'text-gray group-hover:text-primary'}`} />
        <span className="truncate">{label}</span>
      </Link>
    );
  });
}

function ProfileMenu({ user, onSignOut }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Profile menu"
        className="flex items-center gap-1 rounded-full p-0.5 hover:bg-hotlightgreen"
      >
        <Avatar name={user?.name} size="sm" />
        <Icon name="chevronDown" className="h-4 w-4 text-muted" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-disabled bg-white p-2 shadow-[0_12px_32px_rgba(16,24,40,0.14)]">
          <div className="flex items-center gap-3 border-b border-disabled px-3 pb-3 pt-2">
            <Avatar name={user?.name} />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-black">{user?.name}</p>
              <p className="text-xs text-muted">{ROLE_LABEL[user?.role]}</p>
            </div>
          </div>
          <Link role="menuitem" href="/account" onClick={() => setOpen(false)} className="mt-2 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold text-black hover:bg-hotlightgreen">
            <Icon name="user" className="h-[18px] w-[18px] text-muted" />
            Account
          </Link>
          <button role="menuitem" type="button" onClick={onSignOut} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-semibold text-red hover:bg-red/10">
            <Icon name="logout" className="h-[18px] w-[18px]" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export default function Shell({ children }) {
  const dispatch = useDispatch();
  const nextRouter = useNextRouter();
  const router = useRouter();
  const pathname = usePathname();
  const { user, status, settings } = useSelector((s) => s.auth);
  const school = useAuth();
  const schoolSignedIn = Boolean(school?.authenticToken);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (status === 'idle') dispatch(bootstrapAuth());
    if (!settingsRequested) {
      settingsRequested = true;
      dispatch(loadSettings());
    }
  }, [dispatch, status]);

  useEffect(() => {
    if (status === 'ready' && !user && !schoolSignedIn) router.replace('/login');
  }, [status, user, schoolSignedIn, router]);

  // A tap on a link goes to a new page, so the phone drawer closes.
  useEffect(() => { setDrawerOpen(false); }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setDrawerOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  if (status === 'error') return <AuthRetry />;
  if (status === 'ready' && !user && schoolSignedIn) {
    return <SchoolSessionNotice onSwitch={() => { school.logout(); router.replace('/login'); }} />;
  }
  if (status !== 'ready' || !user || !nextRouter.isReady) return <Loader2 />;

  const links = MENU[user.role] || [];
  const active = activeHref(links, pathname);
  const name = settings?.coachingName || 'Coaching';
  const isTeacher = user.role === 'teacher';

  const signOut = () => {
    dispatch(logoutUser());
    router.replace('/login');
  };

  const onSearchKey = (e) => {
    if (e.key === 'Enter') router.push(`/students?q=${encodeURIComponent(query)}`);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <Head>
        <title>{`${name} · Acadza Coaching`}</title>
      </Head>
      <header className="sticky top-0 z-40 border-b border-disabled bg-white px-4 py-3 shadow-sm sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-black/80 hover:bg-hotlightgreen md:hidden"
          >
            <Icon name="menu" className="h-6 w-6" />
          </button>
          <Link href="/" className="flex min-w-0 items-center gap-2">
            <span className="text-lg font-black tracking-tight text-primary">Acadza</span>
            <span className="rounded-full bg-primary-16 px-2 py-0.5 text-xs font-semibold text-primary">Coaching</span>
          </Link>
          <span className="hidden h-6 w-px bg-disabled sm:block" aria-hidden="true" />
          <span className="hidden min-w-0 items-center gap-2 sm:flex">
            <BrandMark name={name} hasLogo={settings?.hasLogo} size={30} />
            <span className="max-w-[16rem] truncate text-sm font-bold text-black">{name}</span>
          </span>

          <div className="ml-auto flex items-center gap-2.5">
            {!isTeacher && (
              <>
                <label className="relative hidden md:block">
                  <span className="sr-only">Search students</span>
                  <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
                  <input
                    type="search"
                    placeholder="Search name, reg. no. or mobile"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={onSearchKey}
                    className="h-10 w-64 rounded-lg border border-disabled bg-white pl-10 pr-3 text-sm placeholder:text-muted/80 focus:border-primary focus:outline-none focus:ring focus:ring-primary/15 lg:w-80"
                  />
                </label>
                <Link
                  href="/students/new"
                  aria-label="New admission"
                  title="New admission"
                  className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-white hover:bg-primary-64"
                >
                  <Icon name="plusCircle" className="h-[22px] w-[22px]" />
                </Link>
              </>
            )}
            <ProfileMenu user={user} onSignOut={signOut} />
          </div>
        </div>
      </header>

      <div className="flex">
        <aside className="hidden min-h-[calc(100vh-4rem)] w-60 shrink-0 border-r border-disabled bg-white md:block">
          <nav aria-label="Coaching" className="sticky top-16 flex flex-col gap-1 p-3">
            <Menu links={links} active={active} />
          </nav>
        </aside>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            <button type="button" aria-label="Close menu" onClick={() => setDrawerOpen(false)} className="absolute inset-0 bg-black/40" />
            <nav aria-label="Coaching" className="absolute left-0 top-0 flex h-full w-72 max-w-[85vw] flex-col gap-1 overflow-y-auto bg-white p-3">
              <Menu links={links} active={active} onPick={() => setDrawerOpen(false)} />
            </nav>
          </div>
        )}
        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
