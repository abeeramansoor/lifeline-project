import { useEffect, useState } from 'react';
import { getDonorCooldown } from '../api/api.js';
import { formatCalendarDate } from '../utils/calendarDate.js';

const descriptions = {
  not_configured: 'Eligibility interval is not configured.',
  no_qualifying_donation: 'No previous qualifying donation recorded.',
  cooldown_active: 'The cooldown period is still in effect.',
  cooldown_elapsed: 'The cooldown period has ended.',
};

export default function CooldownSummary() {
  const [cooldown, setCooldown] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getDonorCooldown(controller.signal)
      .then(({ cooldown: result }) => {
        if (!controller.signal.aborted) setCooldown(result);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, []);

  return (
    <section className="account-section mb-3" aria-labelledby="donor-cooldown-heading">
      <h2 className="h5" id="donor-cooldown-heading">Donation cooldown</h2>
      {error ? <p className="alert alert-danger" role="alert">{error}</p> : (
        <div role="status">
          <p>{cooldown ? descriptions[cooldown.status] : 'Checking your cooldown…'}</p>
          {cooldown?.nextEligibleDate && (
            <p>
              Next eligible date under this policy{' '}
              <strong><time dateTime={cooldown.nextEligibleDate}>{formatCalendarDate(cooldown.nextEligibleDate)}</time></strong>
            </p>
          )}
          {cooldown?.policy && (
            <p className="text-secondary">
              Policy {cooldown.policy.version} uses {cooldown.policy.intervalDays} calendar days.
            </p>
          )}
        </div>
      )}
      <p className="text-secondary mb-0">
        This is an administrative cooldown calculation. Donation-centre staff make the final suitability decision.
      </p>
    </section>
  );
}
