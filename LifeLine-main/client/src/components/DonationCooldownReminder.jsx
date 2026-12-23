import { useEffect, useRef, useState } from 'react';
import { claimDonorCooldownReminder, notificationEvents } from '../api/api.js';

export default function DonationCooldownReminder() {
  const request = useRef(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    let active = true;
    request.current ??= claimDonorCooldownReminder().then((data) => {
      if (data.reminder) notificationEvents.dispatchEvent(new Event('change'));
      return data;
    });
    request.current.then(({ reminder }) => {
      if (active) setShow(reminder?.kind === 'donationCooldownReminder');
    }).catch(() => {
      if (active) setShow(false);
    });
    return () => { active = false; };
  }, []);

  if (!show) return null;

  return (
    <section className="alert alert-info mb-3" role="status" aria-label="Donation reminder">
      <p className="fw-semibold mb-1">Your donation reminder is due.</p>
      <p className="mb-0">If you plan to donate again, qualified staff at a donation centre will assess your eligibility and suitability.</p>
    </section>
  );
}
