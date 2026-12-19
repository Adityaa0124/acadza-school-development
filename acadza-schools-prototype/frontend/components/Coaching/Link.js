import NextLink from 'next/link';
import { forwardRef } from 'react';
import { toAppPath } from '../../coaching/navigation';

// next/link that adds the /coaching prefix to the short LMS paths ('/students' -> '/coaching/students').
const Link = forwardRef(function CoachingLink({ href, ...props }, ref) {
  const to = typeof href === 'string' ? toAppPath(href) : href && { ...href, pathname: toAppPath(href.pathname) };
  return <NextLink ref={ref} href={to} {...props} />;
});

export default Link;
