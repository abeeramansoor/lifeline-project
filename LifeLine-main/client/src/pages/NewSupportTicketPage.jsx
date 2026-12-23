import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { submitSupportTicket } from '../api/api.js';
import { supportCategories } from '../utils/supportTicketLabels.js';

export default function NewSupportTicketPage() {
  const navigate = useNavigate();
  const [draft, setDraft] = useState({ category: '', subject: '', message: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function change(event) {
    const { name, value } = event.target;
    setDraft((previous) => ({ ...previous, [name]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const { ticket } = await submitSupportTicket(draft);
      navigate(`/support/${ticket.id}`, { replace: true, state: { submitted: true } });
    } catch (failure) {
      setError(failure.errors?.[0]?.message || failure.message);
      setSaving(false);
    }
  }

  return (
    <section className="account-panel mx-auto">
      <header className="noticeboard-header mb-4">
        <h1>New support request</h1>
        <Link className="btn btn-outline-light" to="/support">Back to my tickets</Link>
      </header>
      <form className="account-section" onSubmit={submit} aria-busy={saving}>
        <p className="alert alert-warning" id="support-privacy">
          Do not include passwords, OTPs, private medical information, or another person's personal information.
        </p>
        {error && <p className="alert alert-danger" role="alert">{error}</p>}
        <fieldset disabled={saving}>
          <label htmlFor="ticket-category" className="form-label">Category</label>
          <select id="ticket-category" name="category" className="form-select mb-3" required value={draft.category} onChange={change}>
            <option value="">Choose a category</option>
            {Object.entries(supportCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <label htmlFor="ticket-subject" className="form-label">Subject</label>
          <input id="ticket-subject" name="subject" className="form-control mb-3" required maxLength={120}
            value={draft.subject} onChange={change} />
          <label htmlFor="ticket-message" className="form-label">Message</label>
          <textarea id="ticket-message" name="message" className="form-control mb-3" rows={5} required maxLength={2000}
            value={draft.message} onChange={change} aria-describedby="support-privacy" />
          <button type="submit" className="btn btn-danger" disabled={!draft.subject.trim() || !draft.message.trim()}>
            {saving ? 'Submitting…' : 'Submit request'}
          </button>
        </fieldset>
      </form>
    </section>
  );
}
