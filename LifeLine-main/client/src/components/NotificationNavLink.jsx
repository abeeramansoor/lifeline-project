import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import { getUnreadNotificationCount, notificationEvents } from '../api/api.js';

export default function NotificationNavLink() {
  const { key } = useLocation();
  const [count, setCount] = useState(null);

  useEffect(() => {
    let controller;
    function refresh() {
      controller?.abort();
      const pending = new AbortController();
      controller = pending;
      getUnreadNotificationCount(pending.signal).then(({ count }) => {
        if (!pending.signal.aborted) setCount(count);
      }).catch(() => {
        if (!pending.signal.aborted) setCount(null);
      });
    }

    refresh();
    notificationEvents.addEventListener('change', refresh);
    return () => {
      controller.abort();
      notificationEvents.removeEventListener('change', refresh);
    };
  }, [key]);

  return (
    <NavLink className="site-link" to="/notifications"
      aria-label={count === null ? 'Notifications' : `Notifications, ${count} unread`}>
      Notifications
      {count > 0 && <span className="badge text-bg-danger ms-1" aria-hidden="true">{count}</span>}
    </NavLink>
  );
}
