import { formatPakistanDateTime } from '../utils/calendarDate.js';

const labels = { open: 'Open', fulfilled: 'Fulfilled', closed: 'Closed · removed from noticeboard', expired: 'Expired' };

export function bloodRequestStatus({ status, deadline }) {
  return status === 'open' && Date.parse(deadline) <= Date.now() ? 'expired' : status;
}

export default function BloodRequestSummary({ request }) {
  const { bloodGroup, units, hospitalLocation, city, area, deadline, verificationStatus } = request;
  const status = bloodRequestStatus(request);

  return (
    <>
      <div className="d-flex gap-3 align-items-start mb-3">
        <span className="donor-result-group flex-shrink-0">
          <span className="visually-hidden">Blood group </span>{bloodGroup}
        </span>
        <div className="text-break">
          <h2 className="h5 mb-1">{hospitalLocation}</h2>
          <p className="text-secondary mb-0">{area}, {city}</p>
        </div>
      </div>
      <div className="d-flex flex-wrap gap-2 mb-3">
        <span className="badge text-bg-light">{labels[status] ?? status}</span>
        {request.hidden && <span className="badge text-bg-warning">Hidden from the noticeboard</span>}
        <span className={`badge ${verificationStatus === 'verified' ? 'text-bg-success' : 'text-bg-warning'}`}>
          {verificationStatus === 'verified' ? 'Verified request' : 'Unverified request'}
        </span>
      </div>
      <dl className="row mb-0">
        <dt className="col-4">Units needed</dt><dd className="col-8">{units}</dd>
        <dt className="col-4">Deadline</dt>
        <dd className="col-8 mb-0"><time dateTime={deadline}>{formatPakistanDateTime(deadline)} PKT</time></dd>
      </dl>
    </>
  );
}
