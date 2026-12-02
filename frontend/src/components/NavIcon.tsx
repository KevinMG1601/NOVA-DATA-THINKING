export type NavIconName = 'home' | 'cash' | 'day' | 'reports' | 'losses' | 'expenses' | 'products' | 'settings' | 'bell' | 'pin' | 'server';

export function NavIcon({ name }: { name: NavIconName }) {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

const paths = {
  home: (
    <>
      <rect x="3.6" y="3.6" width="6.4" height="6.4" rx="1.2" />
      <rect x="14" y="3.6" width="6.4" height="6.4" rx="1.2" />
      <rect x="3.6" y="14" width="6.4" height="6.4" rx="1.2" />
      <rect x="14" y="14" width="6.4" height="6.4" rx="1.2" />
    </>
  ),
  cash: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M9.2 9.2 14.8 14.8M14.8 9.2 9.2 14.8" />
    </>
  ),
  day: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16" />
    </>
  ),
  reports: (
    <>
      <path d="M4 19.5h16" />
      <path d="M7.5 19.5v-6M12 19.5V7M16.5 19.5v-9" />
    </>
  ),
  losses: (
    <>
      <path d="M7 8h10l.8 11.2a1.5 1.5 0 0 1-1.5 1.6H7.7a1.5 1.5 0 0 1-1.5-1.6L7 8Z" />
      <path d="M9 8V6.4A2.4 2.4 0 0 1 11.4 4h1.2A2.4 2.4 0 0 1 15 6.4V8M9.5 12h5" />
    </>
  ),
  expenses: (
    <>
      <path d="M3.6 9.2h16.8A1.6 1.6 0 0 1 22 10.8v7.6A1.6 1.6 0 0 1 20.4 20H3.6A1.6 1.6 0 0 1 2 18.4v-7.6A1.6 1.6 0 0 1 3.6 9.2Z" />
      <path d="M3.2 9.2 5.8 5.8A2 2 0 0 1 7.4 5h9.2a2 2 0 0 1 1.6.8l2.6 3.4" />
    </>
  ),
  products: (
    <>
      <path d="M12 3.4 20 8v8l-8 4.6L4 16V8l8-4.6Z" />
      <path d="M12 12v8.6M12 12 20 8M12 12 4 8" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3.1" />
      <path d="M12 3.6v2.2M12 18.2v2.2M4.9 7.1l1.6 1.6M17.5 15.3l1.6 1.6M3.6 12h2.2M18.2 12h2.2M4.9 16.9l1.6-1.6M17.5 8.7l1.6-1.6" />
    </>
  ),
  bell: (
    <>
      <path d="M6.4 9.4a5.6 5.6 0 0 1 11.2 0c0 4.4 1.4 5.6 1.4 5.6H5s1.4-1.2 1.4-5.6Z" />
      <path d="M10 18.4a2 2 0 0 0 4 0" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s6.4-5.2 6.4-10.2A6.4 6.4 0 0 0 5.6 10.8C5.6 15.8 12 21 12 21Z" />
      <circle cx="12" cy="10.6" r="2.1" />
    </>
  ),
  server: (
    <>
      <rect x="4" y="3.5" width="16" height="6" rx="1.6" />
      <rect x="4" y="14.5" width="16" height="6" rx="1.6" />
      <path d="M7.5 6.5h.1M7.5 17.5h.1M11 6.5h5.5M11 17.5h5.5" />
    </>
  ),
} as const;
