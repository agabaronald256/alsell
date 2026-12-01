import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ExternalLink, LogOut } from 'lucide-react';
import toast from 'react-hot-toast';
import useAuthStore from '../store/auth';
import NavItem from './NavItem';
import ShowcaseNotice from './ShowcaseNotice';

const CLIENT_URL = import.meta.env.VITE_CLIENT_URL || 'https://alsel.netivon.com';

export default function PortalLayout({ title, groups, portalLinks }) {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const handleLogout = () => {
    logout();
    toast.success('Signed out');
    navigate('/login');
  };

  return (
    <div className="dashboard-shell">
      <button
        className="dashboard-mobile-toggle"
        type="button"
        aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'}
        aria-expanded={sidebarOpen}
        onClick={() => setSidebarOpen((open) => !open)}
      >
        <span aria-hidden="true">{sidebarOpen ? '×' : '☰'}</span>
      </button>
      {sidebarOpen && <button className="dashboard-sidebar-backdrop" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}

      <aside className={`dashboard-sidebar${sidebarOpen ? ' is-open' : ''}`}>
        <div className="dashboard-brand-block">
          <NavLink to="/" className="dashboard-brand" aria-label="AlSell workspace home">
            <span>al</span>sell
          </NavLink>
          <div className="dashboard-brand-caption">{title} workspace</div>
        </div>

        <nav className="dashboard-navigation" aria-label={`${title} navigation`} onClick={(event) => {
          if (event.target.closest('a')) setSidebarOpen(false);
        }}>
          {groups.map((group) => (
            <div className="dashboard-nav-group" key={group.label}>
              <div className="dashboard-nav-heading">{group.label}</div>
              {group.items.map((item) => <NavItem key={item.to} {...item} />)}
            </div>
          ))}

          <div className="dashboard-nav-group dashboard-portal-group">
            <div className="dashboard-nav-heading">Switch workspace</div>
            {portalLinks.map((portal) => portal.active ? (
              <div className="dashboard-portal-active" key={portal.to} aria-current="page">
                {portal.icon ? <portal.icon size={17} aria-hidden="true" /> : null}
                <span>{portal.label}</span>
                <span className="dashboard-active-indicator" />
              </div>
            ) : <NavItem key={portal.to} {...portal} />)}
          </div>

          <a className="dashboard-marketplace-link" href={CLIENT_URL}>
            <ExternalLink size={16} aria-hidden="true" />
            <span>Back to marketplace</span>
          </a>
        </nav>

        <div className="dashboard-account">
          <div className="dashboard-account-avatar">{user?.username?.slice(0, 2).toUpperCase() || 'AL'}</div>
          <div className="dashboard-account-copy">
            <div className="dashboard-account-name">{user?.username || 'AlSell account'}</div>
            <div className="dashboard-account-role">{user?.role || 'Member'}</div>
          </div>
          <button className="dashboard-signout" type="button" onClick={handleLogout} aria-label="Sign out" title="Sign out">
            <LogOut size={16} aria-hidden="true" />
          </button>
        </div>
      </aside>

      <div className="dashboard-main">
        <header className="dashboard-topbar">
          <div>
            <div className="dashboard-topbar-eyebrow">AlSell workspace</div>
            <div className="dashboard-topbar-title">{title}</div>
          </div>
          <a className="dashboard-topbar-link" href={CLIENT_URL}>
            View marketplace <ExternalLink size={15} aria-hidden="true" />
          </a>
        </header>
        <main className="dashboard-content">
          {user?.is_showcase && <ShowcaseNotice />}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
