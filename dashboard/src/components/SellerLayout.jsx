import { BarChart3, LayoutDashboard, MessageSquare, Package, ShoppingBag, Shield, Star, TrendingUp, Zap } from 'lucide-react';
import useAuthStore, { ADMIN_ROLES } from '../store/auth';
import PortalLayout from './PortalLayout';

export default function SellerLayout() {
  const role = useAuthStore((state) => state.user?.role);
  const admin = ADMIN_ROLES.includes(role);
  return (
    <PortalLayout
      title="Seller"
      groups={[
        { label: 'Selling', items: [
          { to: '/seller/overview', icon: TrendingUp, label: 'Overview' },
          { to: '/seller/listings', icon: Package, label: 'My listings' },
          { to: '/seller/offers', icon: MessageSquare, label: 'Incoming offers' },
          { to: '/seller/reviews', icon: Star, label: 'Reviews' },
        ] },
        { label: 'Performance', items: [
          { to: '/seller/analytics', icon: BarChart3, label: 'Sales analytics' },
          { to: '/seller/boosts', icon: Zap, label: 'Boost history' },
          { to: '/seller/trust', icon: Shield, label: 'Trust score' },
        ] },
      ]}
      portalLinks={[
        { to: '/seller', icon: TrendingUp, label: 'Seller workspace', active: true },
        { to: '/buyer', icon: ShoppingBag, label: 'Buyer workspace' },
        ...(admin ? [{ to: role === 'superadmin' ? '/admin/overview' : '/admin/listings', icon: LayoutDashboard, label: 'Admin console' }] : []),
      ]}
    />
  );
}
