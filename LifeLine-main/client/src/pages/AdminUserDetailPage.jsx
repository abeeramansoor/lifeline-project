import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { changeAdminUserStatus, getAdminUser } from '../api/api.js';
import { formatPakistanDateTime } from '../utils/calendarDate.js';

function AdminUserDetail({ userId }) {
  const { state } = useLocation();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const { user, error } = result ?? {};
  const suspending = user?.status === 'active';

  useEffect(() => {
    const controller = new AbortController();
    getAdminUser(userId, controller.signal).then(({ user }) => {
      if (!controller.signal.aborted) setResult({ user });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ error });
    });
    return () => controller.abort();
  }, [userId, attempt]);

  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setFeedback(null);
    try {
      const { user: updated } = await changeAdminUserStatus(userId, suspending ? 'suspend' : 'reactivate',
        suspending ? { reason } : undefined);
      setResult({ user: updated });
      setConfirming(false);
      setReason('');
      setFeedback({ message: suspending ? 'Account suspended.' : 'Account reactivated.' });
    } catch (failure) {
      setFeedback({ error: failure.errors?.[0]?.message || failure.message });
      setAttempt((count) => count + 1);
      if (failure.status === 409 || failure.status >= 500 || !failure.status) {
        setConfirming(false);
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="account-panel mx-auto">
      <header className="noticeboard-header mb-4">
        <h1>Account details</h1>
        <Link className="btn btn-outline-light" to="/admin/users" state={state?.userListQuery ? { userListQuery: state.userListQuery } : undefined}>Back to users</Link>
      </header>
      {!result && <p role="status">Loading account…</p>}
      {error && (
        <div role="alert" className="alert alert-danger">
          <p>{error.message}</p>
          <button type="button" className="btn btn-outline-danger" onClick={() => {
            setResult(null);
            setAttempt((count) => count + 1);
          }}>Try again</button>
        </div>
      )}
      {user && (
        <div className="account-section">
          <dl className="row mb-3">
            <dt className="col-sm-4">Account ID</dt><dd className="col-sm-8 text-break">{user.id}</dd>
            <dt className="col-sm-4">Status</dt><dd className="col-sm-8 text-capitalize">{user.status}</dd>
            <dt className="col-sm-4">Roles</dt><dd className="col-sm-8 text-capitalize">{user.roles.join(', ')}</dd>
            <dt className="col-sm-4">Created</dt><dd className="col-sm-8"><time dateTime={user.createdAt}>{formatPakistanDateTime(user.createdAt)} PKT</time></dd>
            {user.roles.includes('donor') && (
              <><dt className="col-sm-4">Donor profile</dt><dd className="col-sm-8 text-capitalize">{user.donorProfileStatus ?? 'Missing'}</dd></>
            )}
          </dl>
          {feedback?.message && <p className="alert alert-success" role="status">{feedback.message}</p>}
          {feedback?.error && <p className="alert alert-danger" role="alert">{feedback.error}</p>}
          {!user.canChangeStatus ? <p className="mb-0">Administrator accounts are protected from status changes.</p>
            : confirming ? (
              <form onSubmit={submit} className="border-top pt-3">
                <fieldset disabled={pending}>
                  <legend className="h5">{suspending ? 'Confirm suspension' : 'Confirm reactivation'}</legend>
                  {suspending ? (
                    <div className="mb-3">
                      <label className="form-label" htmlFor="suspend-reason">Reason for suspension</label>
                      <textarea id="suspend-reason" className="form-control" value={reason} required maxLength={240}
                        onChange={(event) => setReason(event.target.value)} aria-describedby="reason-help" />
                      <p id="reason-help" className="form-text">Leave out personal or medical details.</p>
                    </div>
                  ) : <p>The user will need to sign in again.</p>}
                  <div className="d-flex flex-wrap gap-2">
                    <button type="submit" className="btn btn-danger" disabled={suspending && !reason.trim()}>
                      {pending ? 'Saving…' : suspending ? 'Suspend account' : 'Reactivate account'}
                    </button>
                    <button type="button" className="btn btn-outline-secondary" autoFocus onClick={() => setConfirming(false)}>Cancel</button>
                  </div>
                </fieldset>
              </form>
            ) : (
              <button type="button" className="btn btn-outline-danger" onClick={() => {
                setReason('');
                setFeedback(null);
                setConfirming(true);
              }}>{suspending ? 'Suspend account' : 'Reactivate account'}</button>
            )}
        </div>
      )}
    </section>
  );
}

export default function AdminUserDetailPage() {
  const { userId } = useParams();
  return <AdminUserDetail key={userId} userId={userId} />;
}
