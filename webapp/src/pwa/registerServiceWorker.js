import { Capacitor } from '@capacitor/core';
import { APP_BUILD } from '../config/buildInfo.js';
import { requestWorkerReload } from '../hooks/scheduleAppReload.js';

const TELEGRAM_ONLY = false;
const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000;
const SERVICE_WORKER_URL = `/service-worker.js?v=${APP_BUILD}`;

function shouldRegisterForTelegram() {
  if (!('serviceWorker' in navigator)) return false;
  if (Capacitor?.isNativePlatform?.() && Capacitor.getPlatform() !== 'web') return false;
  const isLocalhost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  if (isLocalhost) return true;
  if (TELEGRAM_ONLY && !window.Telegram?.WebApp) return false;
  return true;
}

function wireUpdateFlow(registration, shouldReload) {
  if (shouldReload) {
    navigator.serviceWorker.addEventListener('controllerchange', requestWorkerReload);
  }
  const pushToActive = worker => {
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') {
        worker.postMessage({ type: 'SKIP_WAITING' });
      }
    });
  };

  if (registration.waiting) {
    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
  }

  if (registration.installing) {
    pushToActive(registration.installing);
  }

  registration.addEventListener('updatefound', () => {
    pushToActive(registration.installing);
  });
}

async function requestPersistentStorage() {
  if (!navigator.storage?.persist) return;
  try {
    const alreadyPersisted = await navigator.storage.persisted();
    if (!alreadyPersisted) {
      await navigator.storage.persist();
    }
  } catch (err) {
    // Persistence is best-effort; ignore errors
  }
}

function setupUpdatePolling(registration) {
  const runUpdate = () => {
    registration.update().catch(() => {});
  };

  const intervalId = setInterval(runUpdate, UPDATE_CHECK_INTERVAL_MS);
  window.addEventListener(
    'beforeunload',
    () => {
      clearInterval(intervalId);
    },
    { once: true }
  );
  window.addEventListener('online', runUpdate);
}

export async function registerTelegramServiceWorker() {
  if (!shouldRegisterForTelegram()) return;

  try {
    const hadController = Boolean(navigator.serviceWorker.controller);
    const registration = await navigator.serviceWorker.register(SERVICE_WORKER_URL, {
      scope: '/',
      updateViaCache: 'none'
    });

    // Embedded browsers can expose the API but suppress registration.
    if (!registration) return;
    wireUpdateFlow(registration, hadController);
    registration.update().catch(() => {});
    setupUpdatePolling(registration);
    requestPersistentStorage();

    // Refresh in-session to pick up any new build without prompting the user
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        registration.update().catch(() => {});
      }
    });
  } catch (err) {
    console.error('Service worker registration failed', err);
  }
}
