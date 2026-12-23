import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { checkAdminSession, sessionEvents } from '../api/api.js';
import { useAuth } from '../context/AuthContext.jsx';

function AccessDenied() {
  return (
    <section className="auth-panel mx-auto">
      <h1 className="h3">Access denied</h1>
      <p>Your account needs the admin role to view this page.</p>
      <Link to="/account">Back to your account</Link>
    </section>
  );
}

function VerifiedAdmin() {
  const { pathname } = useLocation();
  const [attempt, setAttempt] = useState(0);
  const [check, setCheck] = useState(null);
  const result = check?.pathname === pathname && check.attempt === attempt ? check : null;

  useEffect(() => {
    let controller;

    function verify() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      checkAdminSession(signal).then(() => {
        if (!signal.aborted) setCheck({ pathname, attempt });
      }).catch((error) => {
        if (!signal.aborted) setCheck({ pathname, attempt, error });
      });
    }

    verify();
    // A specific action can return 403 even when the account still has administrator access.
    sessionEvents.addEventListener('admin-recheck', verify);
    return () => {
      controller.abort();
      sessionEvents.removeEventListener('admin-recheck', verify);
    };
  }, [pathname, attempt]);

  if (!result) return <p role="status">Checking administrator access…</p>;
  if (result.error?.status === 403) return <AccessDenied />;
  if (result.error) return (
    <section className="auth-panel mx-auto">
      <h1 className="h3">Could not check administrator access</h1>
      <p role="alert">{result.error.message}</p>
      <button type="button" className="btn btn-outline-danger" onClick={() => setAttempt((value) => value + 1)}>
        Try again
      </button>
    </section>
  );
  return <Outlet />;
}

export default function RequireAdmin() {
  const { user } = useAuth();

  return user?.status === 'active' && user.roles.includes('admin')
    ? <VerifiedAdmin key={user.id} />
    : <AccessDenied />;
}
