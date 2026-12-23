import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { getHealth } from '../api/api.js';
import donorPhoto from '../assets/donation-centre.webp';
import EmergencyNotice from '../components/EmergencyNotice.jsx';

const contactSteps = [
  { title: 'Search by blood group', details: 'Find visible donor profiles by blood group, city, and area.' },
  { title: 'Send a contact request', details: 'Sign in to request contact privately from a search result.' },
  { title: 'Wait for consent', details: 'A donor chooses whether to share their phone number with you.' },
];

export default function HealthPage() {
  const [check, setCheck] = useState({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    getHealth({ signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setCheck({ state: 'ready', data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setCheck({ state: 'error' });
      });

    return () => controller.abort();
  }, [attempt]);

  function refresh() {
    setCheck({ state: 'loading' });
    setAttempt((current) => current + 1);
  }

  return (
    <div className="home-page mx-auto">
      <section className="home-hero" aria-labelledby="home-heading">
        <div className="home-hero-copy">
          <h1 id="home-heading">Find blood donors <em>near you.</em></h1>
          <p>Search for donors by blood group and location, or post a blood request for your community.</p>
          <div className="d-flex flex-wrap gap-2">
            <Link className="btn btn-danger" to="/donor-search">Search for donors</Link>
            <Link className="btn btn-outline-danger" to="/requests">Browse blood requests</Link>
          </div>
        </div>
        <img className="home-hero-image" src={donorPhoto} width="1280" height="853"
          alt="A donor speaking with a healthcare worker at a donation centre" />
      </section>

      <section className="home-steps" aria-labelledby="how-heading">
        <h2 id="how-heading">How private contact works</h2>
        <div className="row g-3">
          {contactSteps.map(({ title, details }) => (
            <div className="col-md-4" key={title}>
              <div className="account-section h-100">
                <h3 className="h5">{title}</h3>
                <p className="mb-0 text-secondary">{details}</p>
              </div>
            </div>
          ))}
        </div>
        <aside className="home-notice"><EmergencyNotice /></aside>
      </section>

      <section className="health-panel account-section" aria-labelledby="health-heading">
        <div>
          <h2 id="health-heading" className="h5 mb-3">Development status</h2>
          <div role="status">
            {check.state === 'loading' && <p className="mb-0">Checking the API and database…</p>}
            {check.state === 'ready' && (
              <dl className="row mb-0">
                <dt className="col-5">Express API</dt>
                <dd className="col-7 text-success">Online</dd>
                <dt className="col-5">MongoDB</dt>
                <dd className="col-7 mb-0 text-success">
                  {check.data.database === 'connected' ? 'Connected' : 'Unavailable'}
                </dd>
              </dl>
            )}
            {check.state === 'error' && (
              <p className="text-danger mb-0">The API or database is unavailable. Start both services and try again.</p>
            )}
          </div>
        </div>
        <button className="btn btn-outline-danger" type="button" onClick={refresh} disabled={check.state === 'loading'}>
          Check again
        </button>
      </section>
    </div>
  );
}
