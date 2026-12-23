import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { getBloodRequests } from '../api/api.js';
import BloodRequestSummary from '../components/BloodRequestSummary.jsx';
import EmergencyNotice from '../components/EmergencyNotice.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function BloodRequestsPage({ own = false }) {
  const { user, loading } = useAuth();
  const [searchParams] = useSearchParams();
  const page = searchParams.get('page') ?? '1';
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const current = result?.page === page && result.attempt === attempt ? result : null;

  useEffect(() => {
    const controller = new AbortController();
    getBloodRequests(page, own, controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult({ page, attempt, data });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ page, attempt, error });
    });
    return () => controller.abort();
  }, [page, own, attempt]);

  const listPath = own ? '/requests/me' : '/requests';
  const { requests, pagination } = current?.data ?? {};

  return (
    <div className="noticeboard-page mx-auto">
      <header className="noticeboard-header mb-4">
        <h1 className="mb-2">{own ? 'My blood requests' : 'Blood request noticeboard'}</h1>
        <p className="mb-3">{own ? 'Review the notices you’ve posted and their current status.' : 'Browse open requests for blood in the pilot area.'}</p>
        <div className="d-flex flex-wrap gap-2">
          {user?.roles.includes('requester') && <Link className="btn btn-light" to="/requests/new">Post a request</Link>}
          {!loading && !user && <Link className="btn btn-light" to="/requests/new">Sign in to post</Link>}
          {user && <Link className="btn btn-outline-light" to={own ? '/requests' : '/requests/me'}>{own ? 'Public noticeboard' : 'My requests'}</Link>}
        </div>
      </header>
      {!own && <div className="noticeboard-panel p-3 mb-4"><EmergencyNotice /></div>}

      {!current ? <p role="status">Loading blood requests…</p> : current.error ? (
        <section className="noticeboard-panel p-3 p-sm-4" aria-label="Request list error">
          <p className="alert alert-danger" role="alert">{current.error.message}</p>
          <div className="d-flex flex-wrap gap-3 align-items-center">
            <button type="button" className="btn btn-outline-danger" onClick={() => setAttempt(attempt + 1)}>Retry</button>
            {page !== '1' && <Link to={listPath}>Back to page 1</Link>}
          </div>
        </section>
      ) : (
        <>
          {requests.length === 0 ? (
            <div className="noticeboard-panel p-3 p-sm-4" role="status">
              <p className="mb-0">{pagination.totalResults > 0 ? 'There are no requests on this page.'
                : own ? 'You haven’t posted a blood request yet.' : 'There are no open blood requests right now.'}</p>
            </div>
          ) : (
            <>
              <p className="text-secondary" role="status">
                {pagination.totalResults} {pagination.totalResults === 1 ? 'request' : 'requests'} · Page {pagination.page} of {pagination.totalPages}
              </p>
              <ul className="row g-3 list-unstyled mb-0">
                {requests.map((request) => (
                  <li className="col-lg-6" key={request.id}>
                    <article className="noticeboard-panel h-100 p-3 p-sm-4">
                      <BloodRequestSummary request={request} />
                      <Link className="d-inline-block mt-3" to={`${listPath}/${request.id}`}
                        aria-label={`View request at ${request.hospitalLocation}`}>View request</Link>
                    </article>
                  </li>
                ))}
              </ul>
            </>
          )}
          {(pagination.page > 1 || pagination.totalPages > 1) && (
            <nav aria-label="Blood request pages" className="d-flex flex-wrap gap-2 mt-4">
              {pagination.page > 1 && <Link className="btn btn-outline-secondary"
                to={`${listPath}?page=${Math.min(pagination.page - 1, Math.max(1, pagination.totalPages))}`}>Previous page</Link>}
              {pagination.page < pagination.totalPages && <Link className="btn btn-outline-secondary"
                to={`${listPath}?page=${pagination.page + 1}`}>Next page</Link>}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
