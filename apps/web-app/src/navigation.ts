import type { Role } from './auth/roles';

export interface NavItem {
  to: string;
  label: string;
  role?: Role;
  end?: boolean;
}

export const navItems: NavItem[] = [
  { to: '/', label: 'nav.catalog', end: true },
  { to: '/seller', label: 'nav.myArticles', role: 'seller', end: true },
  { to: '/seller/new', label: 'nav.publish', role: 'seller' },
  { to: '/buyer', label: 'nav.notifications', role: 'buyer', end: true },
  { to: '/buyer/interests', label: 'nav.interests', role: 'buyer' },
];
