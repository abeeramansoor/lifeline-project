import { useEffect, useState } from 'react';
import { getCooldownSettings, updateCooldownSettings } from '../api/api.js';
import { formatPakistanDateTime } from '../utils/calendarDate.js';

function AdminCooldownForm({ data, reload, onSaved }) {
  const { setting, approvedPolicy } = data;
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const activating = !setting?.active;

  async function save(event) {
    event.preventDefault();
    if (saving || !confirming || !approvedPolicy) return;

    setSaving(true);
    setError(null);
    try {
      const { setting: saved } = await updateCooldownSettings(activating ? {
        enabled: true, version: approvedPolicy.version, reviewedPolicy: approvedPolicy, confirm: true,
      } : { enabled: false, confirm: true });
      onSaved(saved, activating ? 'Approved cooldown policy activated.' : 'Cooldown policy deactivated.');
      setSaving(false);
      setConfirming(false);
    } catch (failure) {
      setError(failure);
      setSaving(false);
      setConfirming(false);
    }
  }

  return (
    <div className="account-section">
      <h2 className="h5">Approved cooldown policy</h2>
      {approvedPolicy ? (
        <dl className="row mb-3">
          <dt className="col-sm-5">Approved interval</dt>
          <dd className="col-sm-7">{approvedPolicy.intervalDays} calendar {approvedPolicy.intervalDays === 1 ? 'day' : 'days'}</dd>
          <dt className="col-sm-5">Policy version</dt><dd className="col-sm-7 text-break">{approvedPolicy.version}</dd>
          <dt className="col-sm-5">Self-reported donations count</dt>
          <dd className="col-sm-7">{approvedPolicy.countUnconfirmed ? 'Yes' : 'No'}</dd>
          <dt className="col-sm-5">Status</dt>
          <dd className="col-sm-7">{setting?.active ? 'Active' : 'Inactive'}</dd>
          {setting?.changedAt && (
            <><dt className="col-sm-5">Last setting change</dt>
              <dd className="col-sm-7"><time dateTime={setting.changedAt}>{formatPakistanDateTime(setting.changedAt)} PKT</time></dd></>
          )}
        </dl>
      ) : <p className="alert alert-warning mb-0" role="status">No approved cooldown interval is configured.</p>}
      {error ? (
        <div className="alert alert-danger mb-0" role="alert">
          <p>{error.errors?.[0]?.message || error.message}</p>
          <button type="button" className="btn btn-outline-danger" onClick={() => reload()}>Reload settings</button>
        </div>
      ) : approvedPolicy && (
        confirming ? (
          <form onSubmit={save} className="border-top pt-3">
            <fieldset disabled={saving}>
              <legend className="h6">{activating ? 'Confirm policy activation' : 'Confirm policy deactivation'}</legend>
              <p>{activating
                ? 'Donor cooldown checks and search will use this approved interval.'
                : 'Donor cooldown checks and search will be unavailable until an approved policy is active.'}</p>
              <div className="d-flex flex-wrap gap-2">
                <button type="submit" className="btn btn-danger">{saving ? 'Saving…' : 'Confirm and save'}</button>
                <button type="button" className="btn btn-outline-secondary" onClick={() => setConfirming(false)}>Cancel</button>
              </div>
            </fieldset>
          </form>
        ) : (
          <button type="button" className="btn btn-outline-danger" onClick={() => setConfirming(true)}>
            {activating ? 'Activate approved policy' : 'Deactivate policy'}
          </button>
        )
      )}
    </div>
  );
}

export default function AdminCooldownSettingsPage() {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const [notice, setNotice] = useState('');

  function reload(message = '') {
    setNotice(message);
    setResult(null);
    setAttempt((count) => count + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    getCooldownSettings(controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult({ data });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ error });
    });
    return () => controller.abort();
  }, [attempt]);

  return (
    <section className="account-panel mx-auto">
      <header className="noticeboard-header mb-4">
        <h1>Donation cooldown settings</h1>
        <p className="mb-0">Donor cooldown checks and search use this policy and existing donation records.</p>
      </header>
      {notice && <p className="alert alert-success" role="status">{notice}</p>}
      {!result && <p role="status">Loading cooldown settings…</p>}
      {result?.error && (
        <div className="alert alert-danger" role="alert">
          <p>{result.error.message}</p>
          <button type="button" className="btn btn-outline-danger" onClick={() => reload()}>Retry</button>
        </div>
      )}
      {result?.data && <AdminCooldownForm data={result.data} reload={reload} onSaved={(setting, message) => {
        setResult(({ data }) => ({ data: { ...data, setting } }));
        setNotice(message);
      }} />}
    </section>
  );
}
