import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { getBloodRequests, sendContactRequest } from '../api/api.js';
import { bloodRequestStatus } from './BloodRequestSummary.jsx';
import { formatPakistanDateTime } from '../utils/calendarDate.js';

export default function ContactRequestAction({ contactRef, bloodGroup }) {
  const fieldId = useId();
  const action = useRef(null);
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [requestId, setRequestId] = useState('');
  const [choices, setChoices] = useState(null);
  const [submission, setSubmission] = useState(null);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    getBloodRequests(page, true, controller.signal).then((data) => {
      if (!controller.signal.aborted) setChoices({ data });
    }).catch((error) => {
      if (!controller.signal.aborted) setChoices({ error: error.message });
    });
    return () => controller.abort();
  }, [open, page, attempt]);

  useEffect(() => () => action.current?.abort(), []);

  function changePage(nextPage) {
    setChoices(null);
    setRequestId('');
    setPage(nextPage);
    setSubmission(null);
  }

  function cancel() {
    setOpen(false);
    setSubmission(null);
    setChoices(null);
    setRequestId('');
    setPage(1);
  }

  async function submit(event) {
    event.preventDefault();
    if (action.current) return;
    const controller = new AbortController();
    action.current = controller;
    setSubmission({ pending: true });
    try {
      const { notificationRecorded } = await sendContactRequest(
        { contactRef, ...(requestId ? { requestId } : {}) }, controller.signal,
      );
      if (!controller.signal.aborted) {
        setSubmission({ sent: true, notificationRecorded });
        setOpen(false);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setSubmission({ duplicate: error.status === 409, error: error.message });
      }
    } finally {
      action.current = null;
    }
  }

  if (submission?.sent) {
    return (
      <p className="mb-0" role="status">
        Request sent. Pending donor decision.
        {submission.notificationRecorded === false && ' LifeLine could not create the donor’s notification.'}{' '}
        <Link to="/contact-requests/sent">View sent requests</Link>
      </p>
    );
  }

  if (!open) {
    return <button className="btn btn-outline-danger" type="button"
      onClick={() => setOpen(true)}>Request Contact</button>;
  }

  const pending = submission?.pending;
  const requests = choices?.data?.requests.filter((request) => (
    !request.hidden && request.bloodGroup === bloodGroup && bloodRequestStatus(request) === 'open'
  ));
  const pagination = choices?.data?.pagination;

  return (
    <form onSubmit={submit} className="border-top pt-3">
      <label className="form-label fw-semibold" htmlFor={fieldId}>Link one of your blood requests (optional)</label>
      <select autoFocus className="form-select" id={fieldId} value={requestId} disabled={pending}
        onChange={(event) => {
          setRequestId(event.target.value);
          setSubmission(null);
        }}>
        <option value="">No linked blood request</option>
        {requests?.map((request) => (
          <option key={request.id} value={request.id}>
            {request.hospitalLocation} · {request.area} · {formatPakistanDateTime(request.deadline)} PKT
          </option>
        ))}
      </select>
      {!choices && <p role="status" className="form-text">Loading your blood requests…</p>}
      {choices?.error && (
        <div className="mt-2">
          <p className="form-text" role="alert">Could not load your blood requests. {choices.error}</p>
          <button type="button" className="btn btn-sm btn-outline-secondary" disabled={pending} onClick={() => {
            setChoices(null);
            setAttempt((count) => count + 1);
          }}>Retry loading requests</button>
        </div>
      )}
      {requests?.length === 0 && <p className="form-text" role="status">No matching open blood requests on this page.</p>}
      {pagination && (pagination.page > 1 || pagination.totalPages > 1) && (
        <nav aria-label="Blood requests available to link" className="d-flex flex-wrap gap-2 mt-2">
          <button type="button" className="btn btn-sm btn-outline-secondary" disabled={pending || page <= 1}
            onClick={() => changePage(page - 1)}>Previous requests</button>
          <button type="button" className="btn btn-sm btn-outline-secondary" disabled={pending || page >= pagination.totalPages}
            onClick={() => changePage(page + 1)}>More requests</button>
        </nav>
      )}
      {submission?.error && (
        <div className="alert alert-warning mt-3 mb-0" role="alert">
          {submission.duplicate && <strong>Already requested. </strong>}
          {submission.error}
          {submission.duplicate && <> <Link to="/contact-requests/sent">View sent requests</Link></>}
        </div>
      )}
      <div className="d-flex flex-wrap gap-2 mt-3">
        <button className="btn btn-danger" type="submit" disabled={pending || submission?.duplicate}>
          {pending ? 'Sending…' : 'Send contact request'}
        </button>
        <button className="btn btn-outline-secondary" type="button" disabled={pending} onClick={cancel}>Cancel</button>
      </div>
    </form>
  );
}
