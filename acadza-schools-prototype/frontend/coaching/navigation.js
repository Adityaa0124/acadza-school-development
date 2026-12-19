import { useMemo } from 'react';
import Router, { useRouter as useNextRouter } from 'next/router';

// The LMS screens were written for the app router at the site root ('/students', '/teaching').
// Here they live under /coaching in the pages router. These hooks keep the LMS call shapes
// (useRouter().push, useParams, useSearchParams, usePathname) on top of next/router, and add or
// strip the /coaching prefix, so screen code keeps its own short paths.
export const BASE = '/coaching';
// Only the shared sign-in page lives outside; every other LMS path ('/dashboard' too) is a coaching path.
const OUTSIDE = ['/login'];

export function toAppPath(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return path;
  if (path === BASE || path.startsWith(`${BASE}/`) || path.startsWith(`${BASE}?`)) return path;
  if (OUTSIDE.some((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`))) return path;
  return path === '/' ? BASE : `${BASE}${path}`;
}

export function fromAppPath(asPath) {
  const clean = String(asPath || '').split(/[?#]/)[0];
  if (clean === BASE) return '/';
  return clean.startsWith(`${BASE}/`) ? clean.slice(BASE.length) : clean;
}

const compat = {
  push: (href, opts) => Router.push(toAppPath(href), undefined, opts),
  replace: (href, opts) => Router.replace(toAppPath(href), undefined, opts),
  back: () => Router.back(),
  refresh: () => Router.replace(Router.asPath, undefined, { scroll: false }),
};

export const useRouter = () => compat;

export function usePathname() {
  return fromAppPath(useNextRouter().asPath);
}

// Only the dynamic segments ([id], [testId]); the Shell mounts screens after router.isReady.
export function useParams() {
  const { query, pathname } = useNextRouter();
  return useMemo(() => {
    const names = [...pathname.matchAll(/\[(\w+)\]/g)].map((m) => m[1]);
    return Object.fromEntries(names.map((n) => [n, query[n]]));
  }, [query, pathname]);
}

export function useSearchParams() {
  const { asPath } = useNextRouter();
  const search = String(asPath || '').split('#')[0].split('?')[1] || '';
  return useMemo(() => new URLSearchParams(search), [search]);
}
