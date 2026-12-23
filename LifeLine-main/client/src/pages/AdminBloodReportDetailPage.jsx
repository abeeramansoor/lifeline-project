import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { decideBloodReport, getBloodReport } from '../api/api.js';
import BloodRequestSummary, { bloodRequestStatus } from '../components/BloodRequestSummary.jsx';
import { bloodModerationActions, bloodReportReasons, bloodReportStatuses } from '../utils/bloodReportLabels.js';

const outcomes = { dismiss: 'Report dismissed.', hide: 'Request hidden from the noticeboard.', close: 'Request closed.' };

function ReportDetail({ reportId }) {
  const { search } = useLocation();
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [action, setAction] = useState('');
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const report = result?.report;

  useEffect(() => {
    const controller = new AbortController();
    getBloodReport(reportId, controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult(data);
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ error });
    });
    return () => controller.abort();
  }, [reportId, attempt]);

  async function decide(event) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const data = await decideBloodReport(reportId, { action, confirm: true, ...(reason.trim() ? { reason } : {}) });
      setResult(data);
      setSuccess(outcomes[action]);
      setAction('');
    } catch (failure) {
      setError(failure.errors?.[0]?.message || failure.message);
      setAction('');
      setAttempt((count) => count + 1);
    } finally {
      setPending(false);
    }
  }

  const available = [];
  if (report?.status === 'open') {
    if (report.action) available.push(report.action);
    else {
      available.push('dismiss');
      if (bloodRequestStatus(report.request) === 'open' && !report.request.hidden) available.push('hide');
      if (report.request.status === 'open') available.push('close');
    }
  }

  return (
    <section className="account-panel mx-auto">
      <header className="noticeboard-header mb-4">
        <h1>Review blood request report</h1>
        <Link className="btn btn-outline-light" to={{ pathname: '/admin/blood-reports', search }}>Back to reports</Link>
      </header>
      {!result && <p role="status">Loading report…</p>}
      {result?.error && <div className="alert alert-danger" role="alert">
        <p>{result.error.message}</p>
        <button type="button" className="btn btn-outline-danger" onClick={() => {
          setResult(null);
          setAttempt((count) => count + 1);
        }}>Retry</button>
      </div>}
      {report && (
        <>
          <article className="account-section mb-3"><BloodRequestSummary request={report.request} /></article>
          <article className="account-section">
            <h2 className="h5">Report details</h2>
            <p className="mb-2">{bloodReportReasons[report.reason]} · {bloodReportStatuses[report.status]}</p>
            {report.explanation && <p className="text-break">{report.explanation}</p>}
            {report.action && <p>{report.status === 'open' ? 'Decision in progress' : 'Decision'} — {bloodModerationActions[report.action]}</p>}
            {success && <p className="alert alert-success" role="status">{success}</p>}
            {error && <p className="alert alert-danger" role="alert">{error}</p>}
            {action ? (
              <form onSubmit={decide}>
                <fieldset disabled={pending}>
                  <legend className="h6">Confirm {bloodModerationActions[action].toLowerCase()}</legend>
                  {action !== 'dismiss' && <p>This takes the request off the public noticeboard.</p>}
                  {!report.action && (
                    <div className="mb-3">
                      <label className="form-label" htmlFor="moderation-reason">Decision reason</label>
                      <textarea className="form-control" id="moderation-reason" required maxLength={240}
                        value={reason} onChange={(event) => setReason(event.target.value)} aria-describedby="moderation-help" />
                      <p className="form-text" id="moderation-help">Leave out contact details and private information.</p>
                    </div>
                  )}
                  <div className="d-flex flex-wrap gap-2">
                    <button type="submit" className="btn btn-danger" disabled={!report.action && !reason.trim()}>
                      {pending ? 'Saving…' : 'Confirm decision'}
                    </button>
                    <button type="button" className="btn btn-outline-secondary" autoFocus onClick={() => setAction('')}>Cancel</button>
                  </div>
                </fieldset>
              </form>
            ) : (
              <div className="d-flex flex-wrap gap-2">
                {available.map((item) => (
                  <button type="button" className="btn btn-outline-danger" key={item} onClick={() => {
                    setReason('');
                    setError('');
                    setAction(item);
                  }}>{report.action ? 'Resume decision' : bloodModerationActions[item]}</button>
                ))}
              </div>
            )}
          </article>
        </>
      )}
    </section>
  );
}

export default function AdminBloodReportDetailPage() {
  const { reportId } = useParams();
  return <ReportDetail key={reportId} reportId={reportId} />;
}
