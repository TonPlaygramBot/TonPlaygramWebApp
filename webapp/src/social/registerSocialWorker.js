// Social shares an origin with the main app. Keep updates in the Social scope
// and let the browser activate them once existing Social windows close.
export async function registerSocialWorker() {
  let registration;
  try {
    registration = await navigator.serviceWorker?.register('/social-app/service-worker.js', {
      scope: '/social-app/', updateViaCache: 'none'
    });
  } catch {
    return; // Storage or service workers may be disabled in embedded browsers.
  }
  // Some WebViews resolve the registration promise without a worker.
  if (typeof registration?.update !== 'function') return;

  const check = async () => {
    if (document.hidden) return;
    try {
      await registration.update();
    } catch {
      // A transient network failure must not interrupt the current chat.
    }
  };
  window.addEventListener('online', check);
  document.addEventListener('visibilitychange', check);
  return () => {
    window.removeEventListener('online', check);
    document.removeEventListener('visibilitychange', check);
  };
}
