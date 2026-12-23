import { useEffect, useId, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { decideContactRequest, getConsentedContact, getContactRequests } from '../api/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatPakistanDateTime } from '../utils/calendarDate.js';

const statusLabels = {
  PENDING: 'Pending',
  ACCEPTED: 'Accepted',
  DECLINED: 'Declined',
  EXPIRED: 'Unavailable',
};

function ContactDecision({ contact, onDecision, reload }) {
  const consentId = useId();
  const request = useRef(null);
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState(null);

  useEffect(() => () => request.current?.abort(), []);

  async function decide(status) {
    if (request.current || (status === 'ACCEPTED' && !consent)) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setFailure(null);
    try {
      const { contact: updated, notificationRecorded } = await decideContactRequest(contact.id, {
        status, ...(status === 'ACCEPTED' ? { consentToSharePhone: true } : {}),
      }, controller.signal);
      if (!controller.signal.aborted) onDecision(updated, notificationRecorded);
    } catch (error) {
      if (!controller.signal.aborted) setFailure(error);
    } finally {
      if (!controller.signal.aborted) setPending(false);
      request.current = null;
    }
  }

  return (
    <div className="border-top pt-3 mt-3">
      <div className="form-check mb-3">
        <input id={consentId} className="form-check-input" type="checkbox" checked={consent} disabled={pending}
          onChange={(event) => setConsent(event.target.checked)} />
        <label className="form-check-label" htmlFor={consentId}>
          I agree to share my account phone number with the requester who sent this contact request.
        </label>
      </div>
      {failure && <p className="alert alert-warning" role="alert">{failure.message}</p>}
      {failure?.status === 409 ? (
        <button className="btn btn-outline-danger" type="button" onClick={reload}>Refresh inbox</button>
      ) : (
        <div className="d-flex flex-wrap gap-2">
          <button className="btn btn-danger" type="button" onClick={() => decide('ACCEPTED')}
            disabled={!consent || pending}>Accept and share phone</button>
          <button className="btn btn-outline-secondary" type="button" onClick={() => decide('DECLINED')}
            disabled={pending}>Decline</button>
          {pending && <span role="status" className="align-self-center">Saving decision…</span>}
        </div>
      )}
    </div>
  );
}

function ConsentedPhone({ id }) {
  const request = useRef(null);
  const [result, setResult] = useState(null);

  useEffect(() => {
    function clear() {
      request.current?.abort();
      request.current = null;
      setResult(null);
    }
    function onVisibilityChange() {
      if (document.hidden) clear();
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', clear);
    return () => {
      request.current?.abort();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', clear);
    };
  }, []);

  async function reveal() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setResult({ pending: true });
    try {
      const { phone } = await getConsentedContact(id, controller.signal);
      if (!controller.signal.aborted) setResult({ phone });
    } catch (error) {
      if (!controller.signal.aborted) {
        setResult({ error: error.status === 404 || error.status === 403
          ? 'This donor’s phone number is unavailable.' : error.message });
      }
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  return (
    <div className="border-top pt-3 mt-3">
      {result?.error && <p className="alert alert-warning" role="alert">{result.error}</p>}
      {result?.phone && (
        <p role="status" className="mb-2">Donor phone number <strong className="text-nowrap" dir="ltr">{result.phone}</strong></p>
      )}
      {result?.phone ? (
        <button className="btn btn-outline-secondary" type="button" onClick={() => setResult(null)}>Hide phone number</button>
      ) : (
        <button className="btn btn-outline-danger" type="button" onClick={reveal} disabled={result?.pending}>
          {result?.pending ? 'Loading phone number…' : 'Show phone number'}
        </button>
      )}
    </div>
  );
}

function ContactList({ inbox, listPath }) {
  const [searchParams] = useSearchParams();
  const page = searchParams.get('page') ?? '1';
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const current = result?.page === page && result.attempt === attempt ? result : null;
  const reload = () => setAttempt((count) => count + 1);

  useEffect(() => {
    const controller = new AbortController();
    getContactRequests(page, inbox, controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult({ page, attempt, data });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ page, attempt, error });
    });
    return () => controller.abort();
  }, [page, inbox, attempt]);

  const [notificationWarning, setNotificationWarning] = useState(null);

  function applyDecision(updated, notificationRecorded) {
    setNotificationWarning(notificationRecorded === false ? updated.id : null);
    setResult((previous) => ({
      ...previous,
      data: {
        ...previous.data,
        contacts: previous.data.contacts.map((contact) => contact.id === updated.id ? updated : contact),
      },
    }));
  }

  if (!current) return <p role="status">Loading contact requests…</p>;
  if (current.error) return (
    <section className="account-section" aria-label="Contact list error">
      <p className="alert alert-danger" role="alert">{current.error.message}</p>
      <div className="d-flex flex-wrap gap-3 align-items-center">
        <button className="btn btn-outline-danger" type="button" onClick={reload}>Retry</button>
        {page !== '1' && <Link to={listPath}>Back to page 1</Link>}
      </div>
    </section>
  );

  const { contacts, pagination } = current.data;

  return (
    <>
      {contacts.length === 0 ? (
        <p role="status" className="account-section">
          {pagination.totalResults ? 'There are no contact requests on this page.'
            : inbox ? 'You haven’t received any contact requests yet.' : 'You haven’t sent any contact requests yet.'}
        </p>
      ) : (
        <>
          <p className="text-secondary" role="status">
            Page {pagination.page} of {pagination.totalPages}
          </p>
          <ul className="list-unstyled d-grid gap-3 mb-0">
            {contacts.map((contact) => (
              <li key={contact.id} className="account-section">
                <div className="d-flex flex-wrap justify-content-between gap-2 mb-2">
                  <h2 className="h6 mb-0">Contact request</h2>
                  <span className="badge text-bg-light" role="status">{statusLabels[contact.status] ?? 'Unavailable'}</span>
                </div>
                <p className="text-secondary small mb-2">
                  Sent <time dateTime={contact.createdAt}>{formatPakistanDateTime(contact.createdAt)} PKT</time>
                  {contact.decidedAt && (
                    <> · Decision <time dateTime={contact.decidedAt}>{formatPakistanDateTime(contact.decidedAt)} PKT</time></>
                  )}
                </p>
                {contact.requestId ? <Link to={`/requests${inbox ? '' : '/me'}/${contact.requestId}`}>View linked blood request</Link>
                  : <p className="mb-0">No linked blood request</p>}
                {notificationWarning === contact.id && (
                  <p role="status" className="alert alert-warning mt-3 mb-0">
                    Decision saved. LifeLine could not create the requester’s notification.
                  </p>
                )}
                {inbox && contact.status === 'PENDING' && (
                  <ContactDecision contact={contact} onDecision={applyDecision} reload={reload} />
                )}
                {!inbox && contact.status === 'ACCEPTED' && <ConsentedPhone id={contact.id} />}
              </li>
            ))}
          </ul>
        </>
      )}
      {(pagination.page > 1 || pagination.totalPages > 1) && (
        <nav aria-label="Contact request pages" className="d-flex flex-wrap gap-2 mt-4">
          {pagination.page > 1 && <Link className="btn btn-outline-secondary"
            to={`${listPath}?page=${Math.min(pagination.page - 1, Math.max(1, pagination.totalPages))}`}>Previous page</Link>}
          {pagination.page < pagination.totalPages && <Link className="btn btn-outline-secondary"
            to={`${listPath}?page=${pagination.page + 1}`}>Next page</Link>}
        </nav>
      )}
    </>
  );
}

export default function ContactRequestsPage({ inbox = false }) {
  const { user } = useAuth();
  const title = inbox ? 'Contact inbox' : 'Sent contact requests';
  const listPath = inbox ? '/contact-requests/inbox' : '/contact-requests/sent';
  const canAccess = user?.roles.includes(inbox ? 'donor' : 'requester');

  return (
    <div className="account-panel mx-auto">
      <header className="noticeboard-header mb-4">
        <h1 className="mb-2">{title}</h1>
        <div className="d-flex flex-wrap gap-2">
          <Link className="btn btn-outline-light" to="/account">Your account</Link>
          {!inbox && <Link className="btn btn-light" to="/donor-search">Find donors</Link>}
          {inbox && user?.roles.includes('requester') && (
            <Link className="btn btn-light" to="/contact-requests/sent">Sent contact requests</Link>
          )}
          {!inbox && user?.roles.includes('donor') && (
            <Link className="btn btn-light" to="/contact-requests/inbox">Contact inbox</Link>
          )}
        </div>
      </header>
      {canAccess ? <ContactList key={`${user.id}:${listPath}`} inbox={inbox} listPath={listPath} /> : (
        <p role="status" className="account-section">Your account needs the {inbox ? 'donor' : 'requester'} role to view this page.</p>
      )}
    </div>
  );
}
