import { Capacitor } from '@capacitor/core';
import { Smartphone } from 'lucide-react';
import { androidLauncher } from '../config/androidLauncher.js';

export default function AndroidLauncherDownload({ showPending = false } = {}) {
  const launcher = androidLauncher(import.meta.env.VITE_LAUNCHER_URL, import.meta.env.VITE_LAUNCHER_SHA256);
  if (Capacitor.isNativePlatform() || (!launcher && !showPending)) return null;
  const openAndroidDownload = event => {
    // Telegram Mini App may not support an APK download in its embedded browser.
    // Only open the exact, build-configured, verified HTTPS release URL.
    const webApp = typeof window !== 'undefined' ? window.Telegram?.WebApp : null;
    if (!launcher || typeof webApp?.openLink !== 'function') return;
    try {
      webApp.openLink(launcher.href, { try_instant_view: false });
      event.preventDefault();
    } catch {
      // The regular hyperlink remains the fallback when the bridge fails.
    }
  };
  return (
    <section id="android-apk-download" aria-labelledby="android-apk-download-title" className="space-y-3 rounded-2xl border border-white/10 bg-slate-950/40 p-4 text-sm text-slate-300">
      <h2 id="android-apk-download-title" className="flex items-center gap-2 text-base font-bold text-white">
        <Smartphone size={19} aria-hidden="true" /> Android app
      </h2>
      {!launcher ? (
        <p role="status">The Android APK is being verified. The download will appear here when the signed release is ready. You can keep playing in the web app.</p>
      ) : <>
      <a
        href={launcher.href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={openAndroidDownload}
        className="flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-white/20 px-4 py-2.5 font-semibold text-white"
      >
        Download Android APK
      </a>
      <p>Android 7 or later. Install the app separately from this browser download. Some games stream files on demand.</p>
      <details>
        <summary className="cursor-pointer py-1">Check the APK before installing</summary>
        <p>Compare the file’s SHA-256 with the value below. If they differ, delete the file.</p>
        <code className="mt-2 block select-all break-all text-xs">{launcher.sha256}</code>
      </details>
      </>}
    </section>
  );
}
