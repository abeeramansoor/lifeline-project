import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { getNotifications, markNotificationRead } from '../api/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatPakistanDateTime } from '../utils/calendarDate.js';

function NotificationRow({ notification, onRead }) {
  const request = useRef(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const { id, title, message, href, createdAt, readAt } = notification;

  useEffect(() => () => request.current?.abort(), []);

  async function markRead() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError('');
    try {
      const { notification: updated } = await markNotificationRead(id, controller.signal);
      if (!controller.signal.aborted) onRead(updated);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.message);
    } finally {
      if (!controller.signal.aborted) setPending(false);
      request.current = null;
    }
  }

  return (
    <li className="account-section">
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-2">
        <h2 className="h5 mb-0">{title}</h2>
        <span className={`badge ${readAt ? 'text-bg-light' : 'text-bg-danger'}`} role="status">
          {readAt ? 'Read' : 'Unread'}
        </span>
      </div>
      <p className="text-secondary small mb-2">
        <time dateTime={createdAt}>{formatPakistanDateTime(createdAt)} PKT</time>
      </p>
      <p>{message}</p>
      {error && <p className="alert alert-warning" role="alert">{error}</p>}
      <div className="d-flex flex-wrap align-items-center gap-3">
        {href && <Link to={href} aria-label={`Open related page for ${title}`}>Open related page</Link>}
        {!readAt && (
          <button type="button" className="btn btn-sm btn-outline-secondary" disabled={pending} onClick={markRead}>
            {pending ? 'Marking as read…' : 'Mark as read'}
          </button>
        )}
      </div>
    </li>
  );
}

function NotificationsList({ page }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    getNotifications(page, controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult({ data });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ error });
    });
    return () => controller.abort();
  }, [page, attempt]);

  function updateNotification(updated) {
    setResult(({ data }) => ({
      data: {
        ...data,
        notifications: data.notifications.map((notification) => notification.id === updated.id ? updated : notification),
      },
    }));
  }

  if (!result) return <p role="status">Loading notifications…</p>;
  if (result.error) return (
    <section className="account-section" aria-label="Notifications error">
      <p className="alert alert-danger" role="alert">{result.error.message}</p>
      <div className="d-flex flex-wrap align-items-center gap-3">
        <button type="button" className="btn btn-outline-danger" onClick={() => {
          setResult(null);
          setAttempt((count) => count + 1);
        }}>Retry</button>
        {page !== '1' && <Link to="/notifications">Back to page 1</Link>}
      </div>
    </section>
  );

  const { notifications, pagination } = result.data;

  return (
    <>
      {notifications.length ? (
        <ul className="list-unstyled d-grid gap-3 mb-0">
          {notifications.map((notification) => (
            <NotificationRow key={notification.id} notification={notification} onRead={updateNotification} />
          ))}
        </ul>
      ) : (
        <p className="account-section" role="status">
          {pagination.totalResults ? 'There are no notifications on this page.' : 'You have no notifications yet.'}
        </p>
      )}
      {(pagination.page > 1 || pagination.totalPages > 1) && (
        <nav className="d-flex flex-wrap gap-2 mt-4" aria-label="Notification pages">
          {pagination.page > 1 && <Link className="btn btn-outline-secondary"
            to={`?page=${Math.min(pagination.page - 1, Math.max(1, pagination.totalPages))}`}>Previous page</Link>}
          {pagination.page < pagination.totalPages && <Link className="btn btn-outline-secondary"
            to={`?page=${pagination.page + 1}`}>Next page</Link>}
        </nav>
      )}
    </>
  );
}

export default function NotificationsPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const page = params.get('page') ?? '1';
  return (
    <div className="account-panel mx-auto">
      <header className="noticeboard-header mb-4">
        <h1 className="mb-2">Notifications</h1>
        <Link className="btn btn-outline-light" to="/account">Your account</Link>
      </header>
      <NotificationsList key={JSON.stringify([user.id, page])} page={page} />
    </div>
  );
}
