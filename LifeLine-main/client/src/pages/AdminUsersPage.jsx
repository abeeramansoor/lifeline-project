import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { getAdminUsers } from '../api/api.js';
import { formatPakistanDateTime } from '../utils/calendarDate.js';

const emptyFilters = { q: '', status: '', role: '' };

export default function AdminUsersPage() {
  const { state } = useLocation();
  const [query, setQuery] = useState(() => {
    const { status, role, page = 1 } = state?.userListQuery ?? {};
    return { page, ...(status ? { status } : {}), ...(role ? { role } : {}) };
  });
  const [draft, setDraft] = useState(() => ({ ...emptyFilters, status: query.status ?? '', role: query.role ?? '' }));
  const [result, setResult] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    getAdminUsers(query, controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult({ query, data });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ query, error });
    });
    return () => controller.abort();
  }, [query]);

  function search(event) {
    event.preventDefault();
    setQuery({ ...Object.fromEntries(Object.entries(draft).filter(([, value]) => value.trim())), page: 1 });
  }

  const current = result?.query === query ? result : null;
  const { users, pagination } = current?.data ?? {};

  return (
    <section className="noticeboard-page mx-auto">
      <header className="noticeboard-header mb-4"><h1 className="mb-0">User management</h1></header>
      <form className="account-section row g-3 mx-0 mb-4" onSubmit={search}>
        <div className="col-md-5">
          <label htmlFor="admin-user-search" className="form-label">Account ID, mobile number, or email</label>
          <input id="admin-user-search" className="form-control" value={draft.q} maxLength={254}
            onChange={(event) => setDraft({ ...draft, q: event.target.value })} />
        </div>
        <div className="col-sm-6 col-md-3">
          <label htmlFor="admin-user-status" className="form-label">Status</label>
          <select id="admin-user-status" className="form-select" value={draft.status}
            onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
            <option value="">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option>
          </select>
        </div>
        <div className="col-sm-6 col-md-2">
          <label htmlFor="admin-user-role" className="form-label">Role</label>
          <select id="admin-user-role" className="form-select" value={draft.role}
            onChange={(event) => setDraft({ ...draft, role: event.target.value })}>
            <option value="">All roles</option><option value="donor">Donor</option>
            <option value="requester">Requester</option><option value="admin">Admin</option>
          </select>
        </div>
        <div className="col-md-2 align-self-end">
          <button type="submit" className="btn btn-danger">Search</button>
        </div>
      </form>

      {!current && <p role="status">Loading users…</p>}
      {current?.error && (
        <div className="alert alert-danger" role="alert">
          <p>{current.error.errors?.[0]?.message || current.error.message}</p>
          <button type="button" className="btn btn-outline-danger" onClick={() => setQuery({ ...query })}>Try again</button>
        </div>
      )}
      {users?.length === 0 && <p role="status">No users match this search.</p>}
      {users?.length > 0 && (
        <div className="table-responsive" role="region" aria-label="User accounts table" tabIndex={0}>
          <table className="table table-hover align-middle">
            <caption>{pagination.totalResults} {pagination.totalResults === 1 ? 'account' : 'accounts'}</caption>
            <thead><tr><th scope="col">Account ID</th><th scope="col">Status</th><th scope="col">Roles</th><th scope="col">Created (PKT)</th></tr></thead>
            <tbody>
              {users.map(({ id, status, roles, createdAt }) => (
                <tr key={id}>
                  <th scope="row"><Link to={id} state={{
                    userListQuery: { status: query.status, role: query.role, page: query.q ? 1 : query.page },
                  }}>{id}</Link></th>
                  <td className="text-capitalize">{status}</td>
                  <td className="text-capitalize">{roles.join(', ')}</td>
                  <td><time dateTime={createdAt}>{formatPakistanDateTime(createdAt)}</time></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pagination && (query.page > 1 || pagination.totalPages > 1) && (
        <nav className="d-flex flex-wrap align-items-center gap-2" aria-label="User pages">
          <button type="button" className="btn btn-outline-secondary" disabled={query.page === 1}
            onClick={() => setQuery({ ...query, page: Math.min(query.page - 1, Math.max(1, pagination.totalPages)) })}>Previous</button>
          {query.page <= pagination.totalPages && <span role="status">Page {query.page} of {pagination.totalPages}</span>}
          <button type="button" className="btn btn-outline-secondary" disabled={query.page >= pagination.totalPages}
            onClick={() => setQuery({ ...query, page: query.page + 1 })}>Next</button>
        </nav>
      )}
    </section>
  );
}
