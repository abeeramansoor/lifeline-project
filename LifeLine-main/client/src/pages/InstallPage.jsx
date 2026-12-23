import { useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router';

const promptChanges = new EventTarget();
let installPrompt = null;
let promptUsed = false;

function setInstallPrompt(prompt) {
  installPrompt = prompt;
  promptChanges.dispatchEvent(new Event('change'));
}

function captureInstallPrompt(event) {
  event.preventDefault();
  if (!promptUsed) setInstallPrompt(event);
}

function handleInstalled() {
  promptUsed = true;
  setInstallPrompt(null);
}

// Capture the event before users navigate to the installation page.
window.addEventListener('beforeinstallprompt', captureInstallPrompt);
window.addEventListener('appinstalled', handleInstalled);
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    window.removeEventListener('beforeinstallprompt', captureInstallPrompt);
    window.removeEventListener('appinstalled', handleInstalled);
  });
}

function subscribeToPrompt(listener) {
  promptChanges.addEventListener('change', listener);
  return () => promptChanges.removeEventListener('change', listener);
}

function getInstallPrompt() {
  return installPrompt;
}

export default function InstallPage() {
  const prompt = useSyncExternalStore(subscribeToPrompt, getInstallPrompt);
  const [message, setMessage] = useState('');

  async function install() {
    if (!installPrompt) return;
    const availablePrompt = installPrompt;
    promptUsed = true;
    setInstallPrompt(null);

    try {
      await availablePrompt.prompt();
      const { outcome } = await availablePrompt.userChoice;
      if (outcome === 'dismissed') setMessage('Installation was skipped. You can use the steps below any time.');
    } catch {
      setMessage('The browser could not open its install prompt. Try the steps below.');
    }
  }

  return (
    <div className="noticeboard-page mx-auto">
      <header className="noticeboard-header mb-4">
        <h1 className="mb-2">Install LifeLine</h1>
        <p className="mb-0">Add LifeLine to your home screen or app launcher for quick access.</p>
      </header>

      <p>Installation depends on your browser, a secure HTTPS connection, and whether the app meets the browser’s install requirements, including a valid web app manifest.</p>
      {prompt && <button type="button" className="btn btn-danger mb-3" onClick={install}>Install app</button>}
      {message && <p role="status">{message}</p>}

      <div className="row g-3 mb-4">
        <section className="col-12 col-md-4" aria-labelledby="install-android">
          <div className="account-section h-100">
            <h2 id="install-android" className="h5">Android</h2>
            <p>Open LifeLine in Chrome or another supported browser. Open the browser menu, then choose <strong>Install app</strong> or <strong>Add to Home Screen</strong>.</p>
            <p className="mb-0">If neither option appears, try opening LifeLine directly in an up-to-date Chrome browser. You can keep using it in your browser.</p>
          </div>
        </section>
        <section className="col-12 col-md-4" aria-labelledby="install-iphone">
          <div className="account-section h-100">
            <h2 id="install-iphone" className="h5">iPhone</h2>
            <p className="mb-0">Open LifeLine in Safari. Tap <strong>Share</strong>, choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong> to confirm.</p>
          </div>
        </section>
        <section className="col-12 col-md-4" aria-labelledby="install-desktop">
          <div className="account-section h-100">
            <h2 id="install-desktop" className="h5">Desktop</h2>
            <p className="mb-0">In a supported browser such as Chrome or Edge, look for an install icon in the address bar or an install option in the browser menu.</p>
          </div>
        </section>
      </div>

      <details className="account-section">
        <summary className="fw-semibold">Enable Alerts</summary>
        <p className="mt-3 mb-2">LifeLine shows notifications inside the app. Browser push alerts are currently unavailable, and installing LifeLine does not enable them.</p>
        <Link to="/notifications">Open in-app notifications</Link>
      </details>
    </div>
  );
}
