import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { getBloodRequest, updateBloodRequestStatus } from '../api/api.js';
import BloodRequestReportForm from '../components/BloodRequestReportForm.jsx';
import BloodRequestSummary, { bloodRequestStatus } from '../components/BloodRequestSummary.jsx';
import EmergencyNotice from '../components/EmergencyNotice.jsx';

function BloodRequestDetail({ own, requestId }) {
  const { state } = useLocation();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const [action, setAction] = useState('');
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState(state?.posted ? 'Blood request posted as unverified.' : '');

  useEffect(() => {
    const controller = new AbortController();
    getBloodRequest(requestId, own, controller.signal).then(({ request }) => {
      if (!controller.signal.aborted) setResult({ request });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ error });
    });
    return () => controller.abort();
  }, [requestId, own, attempt]);

  const request = result?.request;

  async function updateStatus(event) {
    event.preventDefault();
    if (!action || pending || bloodRequestStatus(request) !== 'open') {
      setAction('');
      return;
    }

    setPending(true);
    setNotice('');
    setActionError('');
    try {
      const data = await updateBloodRequestStatus(requestId, action);
      setResult(data);
      setNotice(action === 'fulfilled' ? 'Request marked fulfilled.' : 'Request closed and removed from the public noticeboard.');
    } catch (error) {
      setActionError(error.message);
      if (error.status === 409 || error.status === 404) {
        setResult(null);
        setAttempt((current) => current + 1);
      }
    } finally {
      setPending(false);
      setAction('');
    }
  }

  return (
    <div className="account-panel mx-auto">
      <Link to={own ? '/requests/me' : '/requests'}>{own ? 'My blood requests' : 'Blood request noticeboard'}</Link>
      <h1 className="mt-2 mb-3">Blood request</h1>
      {notice && <p className="alert alert-success" role="status">{notice}</p>}
      {actionError && <p className="alert alert-danger" role="alert">{actionError}</p>}
      {!result ? <p role="status">Loading blood request…</p> : result.error ? (
        <section className="account-section" aria-label="Request detail error">
          <p className="alert alert-danger" role="alert">
            {result.error.status === 404 ? 'This blood request is unavailable.' : result.error.message}
          </p>
          <button type="button" className="btn btn-outline-danger" onClick={() => {
            setResult(null);
            setAttempt((current) => current + 1);
          }}>Retry</button>
        </section>
      ) : (
        <>
          <article className="account-section mb-3">
            <BloodRequestSummary request={request} />
          </article>
          {!own && <BloodRequestReportForm requestId={requestId} initiallyOpen={Boolean(state?.report)} />}
          {!own && <section className="account-section" aria-label="Urgent help"><EmergencyNotice /></section>}
          {own && bloodRequestStatus(request) === 'open' && (
            <section className="account-section" aria-labelledby="manage-request-heading">
              <h2 className="h5 mb-3" id="manage-request-heading">Manage request</h2>
              {action ? (
                <form onSubmit={updateStatus}>
                  <p>{action === 'fulfilled' ? 'Mark this request fulfilled?' : 'Close this request?'}</p>
                  <p className="text-secondary">This removes the notice from public view. The request cannot be reopened.</p>
                  <div className="d-flex flex-wrap gap-2">
                    <button type="submit" className="btn btn-danger" disabled={pending}>
                      {pending ? 'Saving…' : action === 'fulfilled' ? 'Confirm fulfilment' : 'Confirm closure'}
                    </button>
                    <button type="button" className="btn btn-outline-secondary" disabled={pending}
                      onClick={() => setAction('')}>Cancel</button>
                  </div>
                </form>
              ) : (
                <div className="d-flex flex-wrap gap-2">
                  <button type="button" className="btn btn-danger" onClick={() => setAction('fulfilled')}>Mark fulfilled</button>
                  <button type="button" className="btn btn-outline-danger" onClick={() => setAction('closed')}>Close request</button>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default function BloodRequestDetailPage({ own = false }) {
  const { requestId } = useParams();
  return <BloodRequestDetail key={`${own}:${requestId}`} own={own} requestId={requestId} />;
}
