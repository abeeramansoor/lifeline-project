import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { getBloodReports } from '../api/api.js';
import { bloodRequestStatus } from '../components/BloodRequestSummary.jsx';
import { bloodReportReasons, bloodReportStatuses } from '../utils/bloodReportLabels.js';

export default function AdminBloodReportsPage() {
  const [params, setParams] = useSearchParams();
  const page = params.get('page') ?? '1';
  const status = params.get('status') ?? '';
  const requestStatus = params.get('requestStatus') ?? '';
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const filters = { page, ...(status ? { status } : {}), ...(requestStatus ? { requestStatus } : {}) };
    getBloodReports(filters, controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult({ page, status, requestStatus, attempt, data });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ page, status, requestStatus, attempt, error });
    });
    return () => controller.abort();
  }, [page, status, requestStatus, attempt]);

  const current = result?.page === page && result.status === status && result.requestStatus === requestStatus
    && result.attempt === attempt ? result : null;

  function changeFilter(name, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    next.delete('page');
    setParams(next);
  }

  function pageLink(nextPage) {
    const next = new URLSearchParams(params);
    next.set('page', String(nextPage));
    return '?' + next.toString();
  }

  const { reports, pagination } = current?.data ?? {};

  return (
    <section className="noticeboard-page mx-auto">
      <header className="noticeboard-header mb-4"><h1 className="mb-0">Blood request moderation</h1></header>
      <div className="account-section row g-3 mx-0 mb-4">
        <div className="col-sm-6">
          <label className="form-label" htmlFor="report-status">Report status</label>
          <select id="report-status" className="form-select" value={status}
            onChange={(event) => changeFilter('status', event.target.value)}>
            <option value="">All reports</option>
            {Object.entries(bloodReportStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="col-sm-6">
          <label className="form-label" htmlFor="request-status">Request status</label>
          <select id="request-status" className="form-select" value={requestStatus}
            onChange={(event) => changeFilter('requestStatus', event.target.value)}>
            <option value="">All requests</option><option value="open">Open in records</option>
            <option value="fulfilled">Fulfilled</option><option value="closed">Closed</option>
            <option value="expired">Expired</option>
          </select>
        </div>
      </div>
      {!current && <p role="status">Loading reports…</p>}
      {current?.error && <div className="alert alert-danger" role="alert">
        <p>{current.error.message}</p>
        <button type="button" className="btn btn-outline-danger" onClick={() => setAttempt((value) => value + 1)}>Retry</button>
      </div>}
      {reports?.length === 0 && <p role="status">No reports match these filters.</p>}
      {reports?.length > 0 && (
        <ul className="list-unstyled d-grid gap-2">
          {reports.map((report) => (
            <li key={report.id} className="account-section">
              <h2 className="h5 text-break">{report.request.hospitalLocation}</h2>
              <p className="mb-2">{bloodReportReasons[report.reason]} · {bloodReportStatuses[report.status]}</p>
              <p className="mb-2 text-capitalize">{bloodRequestStatus(report.request)}{report.request.hidden ? ' · hidden' : ''}</p>
              <Link to={{ pathname: report.id, search: params.toString() }}>Review report</Link>
            </li>
          ))}
        </ul>
      )}
      {pagination && (pagination.page > 1 || pagination.page < pagination.totalPages) && (
        <nav aria-label="Report pages" className="d-flex align-items-center flex-wrap gap-2">
          {pagination.page > 1 && <Link to={pageLink(Math.min(pagination.page - 1, Math.max(pagination.totalPages, 1)))}
            className="btn btn-outline-secondary">Previous page</Link>}
          {pagination.page < pagination.totalPages && <Link to={pageLink(pagination.page + 1)}
            className="btn btn-outline-secondary">Next page</Link>}
        </nav>
      )}
    </section>
  );
}
