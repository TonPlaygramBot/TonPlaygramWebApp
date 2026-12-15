import { isGamePackDownloadActive, GAME_PACK_CHANGE_EVENT } from '../pwa/gamePackManager.js';

const WORKER_READY = 'tonplaygram-worker-ready';
let workerReady = false;

// BrowserRouter writes the URL synchronously. Check this tab's actual route
// even before React effects run. Racing can start inside /lobby itself.
export function isGameSessionPath(pathname) {
  return /^\/games\/[^/]/i.test(pathname) &&
    !/^\/games\/transactions(?:\/|$)/i.test(pathname) &&
    !/\/results\/?$/i.test(pathname);
}

// The controller may change while React is still mounting. Keep the event
// until a safe reload, and coalesce it with any pending build notification.
export function requestWorkerReload() {
  workerReady = true;
  window.dispatchEvent(new Event(WORKER_READY));
}

export function createAppReloadScheduler({ onReload, onUpdating }) {
  let pending = false;
  let disposed = false;
  let timer;
  const blocked = () => isGameSessionPath(window.location.pathname) ||
    isGamePackDownloadActive('tonplaygram-app');

  const reconcile = () => {
    if (disposed || (!pending && !workerReady)) return;
    if (blocked()) {
      clearTimeout(timer);
      timer = undefined;
      onUpdating(false);
      return;
    }
    if (timer !== undefined) return;
    onUpdating(true);
    timer = setTimeout(() => {
      timer = undefined;
      if (blocked()) {
        onUpdating(false);
        return;
      }
      pending = workerReady = false;
      onReload();
    }, 750);
  };
  const events = [GAME_PACK_CHANGE_EVENT, 'tonplaygram-game-activity', WORKER_READY];
  for (const name of events) window.addEventListener(name, reconcile);
  reconcile();
  return {
    request() {
      pending = true;
      reconcile();
    },
    cancel() {
      pending = false;
      if (!workerReady && timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
        onUpdating(false);
      }
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
      for (const name of events) window.removeEventListener(name, reconcile);
    }
  };
}
