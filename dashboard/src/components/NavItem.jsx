import { NavLink } from 'react-router-dom';

const NavItem = ({ to, icon: Icon, label, badge }) => (
  <NavLink to={to} className={({ isActive }) => `dashboard-nav-item${isActive ? ' is-active' : ''}`}>
    {Icon && <Icon size={16} aria-hidden="true" />}
    <span className="dashboard-nav-label">{label}</span>
    {badge > 0 && <span className="dashboard-nav-badge">{badge}</span>}
  </NavLink>
);

export default NavItem;
