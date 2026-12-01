import { CreditCard, Gavel, Heart, LayoutDashboard, ShoppingBag, ShoppingCart, Star, TrendingUp } from 'lucide-react';
import useAuthStore, { ADMIN_ROLES } from '../store/auth';
import PortalLayout from './PortalLayout';

export default function BuyerLayout() {
  const role = useAuthStore((state) => state.user?.role);
  const admin = ADMIN_ROLES.includes(role);
  return (
    <PortalLayout
      title="Buyer"
      groups={[
        { label: 'Shopping', items: [
          { to: '/buyer/overview', icon: ShoppingBag, label: 'Overview' },
          { to: '/buyer/offers', icon: ShoppingCart, label: 'My offers' },
          { to: '/buyer/bids', icon: Gavel, label: 'Auction bids' },
          { to: '/buyer/favourites', icon: Heart, label: 'Saved listings' },
        ] },
        { label: 'Activity', items: [
          { to: '/buyer/purchases', icon: CreditCard, label: 'Purchase history' },
          { to: '/buyer/reviews', icon: Star, label: 'Reviews given' },
        ] },
      ]}
      portalLinks={[
        { to: '/buyer', icon: ShoppingBag, label: 'Buyer workspace', active: true },
        { to: '/seller', icon: TrendingUp, label: 'Seller workspace' },
        ...(admin ? [{ to: role === 'superadmin' ? '/admin/overview' : '/admin/listings', icon: LayoutDashboard, label: 'Admin console' }] : []),
      ]}
    />
  );
}
