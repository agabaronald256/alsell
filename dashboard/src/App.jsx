import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import useAuthStore, { ADMIN_ROLES } from './store/auth';
import Login from './pages/Login';
import AuthBridge from './pages/AuthBridge';
import AdminLayout from './components/AdminLayout';
import SellerLayout from './components/SellerLayout';
import BuyerLayout from './components/BuyerLayout';

const Overview = lazy(() => import('./pages/Overview'));
const Users = lazy(() => import('./pages/Users'));
const UserDetail = lazy(() => import('./pages/UserDetail'));
const Listings = lazy(() => import('./pages/Listings'));
const Reports = lazy(() => import('./pages/Reports'));
const SellerOverview = lazy(() => import('./pages/seller/Overview'));
const SellerListings = lazy(() => import('./pages/seller/Listings'));
const SellerOffers = lazy(() => import('./pages/seller/Offers'));
const SellerReviews = lazy(() => import('./pages/seller/Reviews'));
const BuyerOverview = lazy(() => import('./pages/buyer/Overview'));
const BuyerOffers = lazy(() => import('./pages/buyer/Offers'));
const BuyerBids = lazy(() => import('./pages/buyer/Bids'));
const BuyerFavourites = lazy(() => import('./pages/buyer/Favourites'));
const AdminLog = lazy(() => import('./pages/AdminLog'));
const SellerAnalytics = lazy(() => import('./pages/seller/Analytics'));
const SellerBoosts = lazy(() => import('./pages/seller/Boosts'));
const SellerTrust = lazy(() => import('./pages/seller/Trust'));
const BuyerPurchases = lazy(() => import('./pages/buyer/Purchases'));
const BuyerReviewsGiven = lazy(() => import('./pages/buyer/ReviewsGiven'));

function RequireAuth() {
  const user = useAuthStore(s => s.user);
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

function RequireAdmin() {
  const user = useAuthStore(s => s.user);
  if (!user) return <Navigate to="/login" replace />;
  if (!ADMIN_ROLES.includes(user.role)) return <Navigate to="/seller" replace />;
  return <Outlet />;
}

function RequireSuperAdmin() {
  const user = useAuthStore(s => s.user);
  if (user?.role !== 'superadmin') return <Navigate to={ADMIN_ROLES.includes(user?.role) ? '/admin/listings' : '/seller'} replace />;
  return <Outlet />;
}

function HomeRedirect() {
  const user = useAuthStore(s => s.user);
  if (!user) return <Navigate to="/login" replace />;
  if (ADMIN_ROLES.includes(user.role)) return <Navigate to={user.role === 'superadmin' ? '/admin/overview' : '/admin/listings'} replace />;
  const canSell = useAuthStore.getState().canAccessSeller;
  if (canSell) return <Navigate to="/seller" replace />;
  return <Navigate to="/buyer" replace />;
}

export default function App() {
  const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

  return (
    <BrowserRouter basename={basename}>
      <Suspense fallback={<div role="status" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--text-muted)', background: 'var(--black)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>Loading workspace…</div>}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/auth" element={<AuthBridge />} />
        <Route element={<RequireAuth />}>
          <Route path="/" element={<HomeRedirect />} />

          {/* Admin portal */}
          <Route element={<RequireAdmin />}>
            <Route element={<AdminLayout />}>
              <Route element={<RequireSuperAdmin />}>
                <Route path="/admin/overview" element={<Overview />} />
              </Route>
              <Route path="/admin/users" element={<Users />} />
              <Route path="/admin/users/:id" element={<UserDetail />} />
              <Route path="/admin/listings" element={<Listings />} />
              <Route path="/admin/reports" element={<Reports />} />
              <Route path="/admin/log" element={<AdminLog />} />
            </Route>
          </Route>

          {/* Seller portal */}
          <Route element={<SellerLayout />}>
            <Route path="/seller" element={<Navigate to="/seller/overview" replace />} />
            <Route path="/seller/overview" element={<SellerOverview />} />
            <Route path="/seller/listings" element={<SellerListings />} />
            <Route path="/seller/offers" element={<SellerOffers />} />
            <Route path="/seller/reviews" element={<SellerReviews />} />
            <Route path="/seller/analytics" element={<SellerAnalytics />} />
            <Route path="/seller/boosts" element={<SellerBoosts />} />
            <Route path="/seller/trust" element={<SellerTrust />} />
          </Route>

          {/* Buyer portal */}
          <Route element={<BuyerLayout />}>
            <Route path="/buyer" element={<Navigate to="/buyer/overview" replace />} />
            <Route path="/buyer/overview" element={<BuyerOverview />} />
            <Route path="/buyer/offers" element={<BuyerOffers />} />
            <Route path="/buyer/bids" element={<BuyerBids />} />
            <Route path="/buyer/favourites" element={<BuyerFavourites />} />
            <Route path="/buyer/purchases" element={<BuyerPurchases />} />
            <Route path="/buyer/reviews" element={<BuyerReviewsGiven />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
