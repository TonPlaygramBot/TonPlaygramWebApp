import { Capacitor } from '@capacitor/core';
import { Smartphone } from 'lucide-react';
import { androidLauncher } from '../config/androidLauncher.js';

export default function AndroidLauncherDownload() {
  const launcher = androidLauncher(import.meta.env.VITE_LAUNCHER_URL, import.meta.env.VITE_LAUNCHER_SHA256);
  if (!launcher || Capacitor.isNativePlatform()) return null;
  return (
    <div className="space-y-2 rounded-xl border border-white/15 bg-black/20 p-3 text-sm text-slate-300">
      <a
        href={launcher.href}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-white/20 px-4 py-2.5 font-semibold text-white"
      >
        <Smartphone size={18} aria-hidden="true" /> Download Android APK
      </a>
      <p>Android 7 or later. Install the app separately from this browser download. Some games stream files on demand.</p>
      <details>
        <summary className="cursor-pointer py-1">Check the APK before installing</summary>
        <p>Compare the file’s SHA-256 with the value below. If they differ, delete the file.</p>
        <code className="mt-2 block select-all break-all text-xs">{launcher.sha256}</code>
      </details>
    </div>
  );
}
