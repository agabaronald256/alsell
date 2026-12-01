import { Flag, LayoutDashboard, Package, ScrollText, Users } from 'lucide-react';
import useAuthStore from '../store/auth';
import { can } from '../store/permissions';
import PortalLayout from './PortalLayout';

export default function AdminLayout() {
  const role = useAuthStore((state) => state.user?.role);
  const items = [];
  if (can('VIEW_ANALYTICS', role)) items.push({ to: '/admin/overview', icon: LayoutDashboard, label: 'Overview' });
  if (can('VIEW_USERS', role)) items.push({ to: '/admin/users', icon: Users, label: can('MANAGE_USERS', role) ? 'Users' : 'Users · view' });
  if (can('VIEW_LISTINGS', role)) items.push({ to: '/admin/listings', icon: Package, label: can('REMOVE_LISTINGS', role) ? 'Listings' : 'Listings · view' });
  if (can('VIEW_REPORTS', role)) items.push({ to: '/admin/reports', icon: Flag, label: can('RESOLVE_REPORTS', role) ? 'Reports' : 'Reports · view' });
  if (can('VIEW_AUDIT_LOG', role)) items.push({ to: '/admin/log', icon: ScrollText, label: 'Audit log' });
  return (
    <PortalLayout
      title="Admin"
      groups={[{ label: 'Platform operations', items }]}
      portalLinks={[
        { to: role === 'superadmin' ? '/admin/overview' : '/admin/listings', icon: LayoutDashboard, label: 'Admin workspace', active: true },
        { to: '/seller', icon: Package, label: 'Seller workspace' },
        { to: '/buyer', icon: Users, label: 'Buyer workspace' },
      ]}
    />
  );
}
