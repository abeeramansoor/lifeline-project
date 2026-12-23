import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export default function SignOutButton({ disabled = false, onPendingChange }) {
  const { logout } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function signOut() {
    setPending(true);
    onPendingChange?.(true);
    setError('');
    try {
      await logout();
    } catch (failure) {
      setError(failure.message);
      setPending(false);
      onPendingChange?.(false);
    }
  }

  return (
    <div>
      <button type="button" className="btn btn-outline-danger" onClick={signOut} disabled={pending || disabled}>
        {pending ? 'Signing out…' : 'Sign out'}
      </button>
      {error && <p className="alert alert-danger mt-2 mb-0" role="alert">{error}</p>}
    </div>
  );
}
