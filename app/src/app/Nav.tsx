// Phone and tablet navigation: a tab bar along the bottom of the main screens
// (desktop has the side rail). Path, Explore, Library, Progress and Settings are always
// one tap away; inside a lesson, review, drill or conversation it stays out of
// the way.

import { Link } from './router';
import './nav.css';

const TABS = [
  { to: '/', label: 'Path', icon: 'M8.5 21c2 0 2.6-1.8 2.3-4-.3-2.400-.2-3.400.2-5.200.5-2.400-.6-4.800-2.700-4.800S4.800 9.200 5 12c.2 2.200 1 3.200 1.100 5.200C6.200 19.600 6.800 21 8.500 21zM15.500 13.500c-1.700 0-2.300-1.400-2.300-2.800M18.800 9.500c.3-2.900-1-5.500-3-5.500s-3.200 2.300-2.700 4.600c.4 1.700.4 2.600.2 4.500-.2 1.900.4 3.400 2.200 3.400 1.700 0 2.200-1.300 2.300-3.200.1-1.500.8-2.200 1-3.800z' },
  { to: '/explore', label: 'Explore', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.500 8.500l-2 5-5 2 2-5z' },
  { to: '/library', label: 'Library', icon: 'M5 4h4v16H5zM10 4h4v16h-4zM15.5 5.2l3.7-1 3.6 15.4-3.7 1z' },
  { to: '/progress', label: 'Progress', icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
  { to: '/settings', label: 'Settings', icon: 'M15.2 12a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 0 1 6.4 0zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1' },
] as const;

/** The screens that show the tab bar on phone and tablet. */
export const TAB_ROUTES = ['/', '/path', '/explore', '/library', '/progress', '/readiness', '/settings', '/cast'];

export function TabBar({ path }: { path: string }) {
  const on = (to: string) => (to === '/' ? path === '/' || path === '/path' : path === to || (to === '/explore' && path === '/cast') || (to === '/progress' && path === '/readiness'));
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map((t) => (
        <Link key={t.to} to={t.to} className="tab" aria-current={on(t.to) ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d={t.icon} />
          </svg>
          <span>{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}
