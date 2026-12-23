import { Link, NavLink, Outlet } from 'react-router';
import SignOutButton from '../components/SignOutButton.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { adminSections } from '../routes/adminSections.js';

export default function AdminLayout() {
  const { user } = useAuth();

  return (
    <div className="admin-workspace mx-auto">
      <a className="visually-hidden-focusable d-inline-block mb-2" href="#admin-content">Skip admin navigation</a>
      <div className="account-section mb-4">
        <div className="d-flex flex-wrap align-items-start justify-content-between gap-3">
          <div>
            <p className="h5 mb-2">Administration</p>
            <p className="text-secondary small mb-0 text-break">Administrator account {user.id}</p>
          </div>
          <SignOutButton />
        </div>
        <nav className="nav nav-pills gap-1 mt-3 admin-nav" aria-label="Administration">
          <NavLink className="nav-link" end to="/admin">Dashboard</NavLink>
          {adminSections.map(({ path, nav }) => <NavLink className="nav-link" key={path} to={path}>{nav}</NavLink>)}
          <Link className="nav-link" to="/account">Your account</Link>
        </nav>
      </div>
      <div id="admin-content" role="region" aria-label="Administration content" tabIndex={-1}>
        <Outlet />
      </div>
    </div>
  );
}
