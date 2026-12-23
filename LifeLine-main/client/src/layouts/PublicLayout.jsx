import { Link, NavLink, Outlet } from 'react-router';
import NotificationNavLink from '../components/NotificationNavLink.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const brandIcon = import.meta.env.BASE_URL + 'icons/lifeline-192.png';

export default function PublicLayout() {
  const { user, loading } = useAuth();

  return (
    <div className="site-shell">
      <header className="site-header">
        <a className="visually-hidden-focusable site-skip" href="#main-content">Skip to content</a>
        <div className="container site-nav">
          <Link className="brand" to="/">
            <img src={brandIcon} alt="" width="36" height="36" />
            LifeLine
          </Link>
          <nav aria-label="Main" className="site-links">
            <NavLink className="site-link" to="/donor-search">Find donors</NavLink>
            <NavLink className="site-link" to="/requests">Blood requests</NavLink>
            <NavLink className="site-link" to="/install">Install help</NavLink>
            {!loading && (user ? (
              <>
                <NotificationNavLink key={user.id} />
                <NavLink className="site-link" to="/account">Your account</NavLink>
              </>
            ) : (
              <>
                <NavLink className="site-link" to="/login">Sign in</NavLink>
                <NavLink className="btn btn-danger btn-sm site-register" to="/register">Create account</NavLink>
              </>
            ))}
          </nav>
        </div>
      </header>
      <main id="main-content" className="container site-main" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="container d-flex flex-wrap align-items-center justify-content-between gap-3 py-4">
          <span className="fw-bold">LifeLine</span>
          <Link to="/support">Support</Link>
        </div>
      </footer>
    </div>
  );
}
