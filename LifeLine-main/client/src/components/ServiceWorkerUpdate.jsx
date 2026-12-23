import { useEffect, useRef, useState } from 'react';

export default function ServiceWorkerUpdate() {
  const registration = useRef(null);
  const reloadRequested = useRef(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);

  useEffect(() => {
    if (!import.meta.env.PROD || !window.isSecureContext || !('serviceWorker' in navigator)) return;

    const workers = navigator.serviceWorker;
    let controller = workers.controller;
    let currentRegistration;
    let installing;
    let mounted = true;

    function showWaitingUpdate() {
      if (controller && currentRegistration.waiting) setUpdateAvailable(true);
    }

    function watchInstallation() {
      installing?.removeEventListener('statechange', showWaitingUpdate);
      installing = currentRegistration.installing;
      installing?.addEventListener('statechange', showWaitingUpdate);
      showWaitingUpdate();
    }

    function handleControllerChange() {
      const previous = controller;
      controller = workers.controller;
      if (reloadRequested.current) window.location.reload();
      else if (previous && controller !== previous) setUpdateAvailable(true);
    }

    workers.addEventListener('controllerchange', handleControllerChange);
    const workerUrl = new URL(`${import.meta.env.BASE_URL}service-worker.js`, window.location.origin);
    workers.register(workerUrl, { updateViaCache: 'none' }).then((result) => {
      if (!mounted) return;
      registration.current = currentRegistration = result;
      result.addEventListener('updatefound', watchInstallation);
      watchInstallation();
    }).catch(() => {
      // A failed installation leaves the online app usable.
    });

    return () => {
      mounted = false;
      workers.removeEventListener('controllerchange', handleControllerChange);
      currentRegistration?.removeEventListener('updatefound', watchInstallation);
      installing?.removeEventListener('statechange', showWaitingUpdate);
    };
  }, []);

  function reload() {
    const waiting = registration.current?.waiting;
    if (!waiting) {
      window.location.reload();
      return;
    }
    reloadRequested.current = true;
    setApplyingUpdate(true);
    waiting.postMessage('activate-update');
  }

  if (!updateAvailable) return null;
  return (
    <aside className="container pt-3" aria-label="App update">
      <div className="alert alert-light border d-flex flex-wrap align-items-center gap-2 mb-0">
        <p className="mb-0 me-auto" role="status">
          {applyingUpdate ? 'Applying update…' : 'An update is ready. Save any work before reloading.'}
        </p>
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={reload} disabled={applyingUpdate}>
          Reload to update
        </button>
      </div>
    </aside>
  );
}
