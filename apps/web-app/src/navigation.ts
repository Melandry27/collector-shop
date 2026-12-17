import type { Role } from './auth/roles';

export interface NavItem {
  to: string;
  label: string;
  role?: Role;
  end?: boolean;
}

export const navItems: NavItem[] = [
  { to: '/', label: 'nav.home', end: true },
  { to: '/seller', label: 'nav.seller', role: 'seller' },
  { to: '/buyer', label: 'nav.buyer', role: 'buyer' },
];
