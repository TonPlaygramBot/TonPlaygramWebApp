import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { APP_BUILD } from '../config/buildInfo.js';
import { API_BASE_URL } from '../utils/api.js';
import { createAppReloadScheduler } from './scheduleAppReload.js';

const VERSION_PATHS = ['/api/version', '/version.json'];
const STORAGE_KEY = 'tonplaygram-app-build';
const DEFAULT_BUILD = APP_BUILD || 'dev';
const POLL_INTERVAL_MS = 5 * 60 * 1000;

// A full storage quota can still allow reads. Keep a fallback on this
// history entry so a stale cached response cannot cause a reload loop.
function recordAttempt(build) {
  try {
    sessionStorage.setItem(STORAGE_KEY, build);
  } catch {
    try {
      history.replaceState({ ...history.state, [STORAGE_KEY]: build }, '');
    } catch {
      return false;
    }
  }
  return true;
}

function normalizeBuild(payload) {
  if (!payload || typeof payload !== 'object') return null;
  if (typeof payload.build === 'string' && payload.build.trim()) return payload.build.trim();
  if (typeof payload.version === 'string' && payload.version.trim()) return payload.version.trim();
  if (typeof payload.appBuild === 'string' && payload.appBuild.trim()) return payload.appBuild.trim();
  return null;
}

async function fetchRemoteBuild(signal) {
  const attempts = [];
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  VERSION_PATHS.forEach((path) => {
    const fromApi = API_BASE_URL ? `${API_BASE_URL}${path}` : path;
    const absolute = fromApi.startsWith('http') ? fromApi : `${origin}${fromApi}`;
    attempts.push(absolute);
    if (origin && !fromApi.startsWith('http')) {
      attempts.push(new URL(path, origin).toString());
    }
  });

  const uniqueAttempts = Array.from(new Set(attempts.filter(Boolean)));

  for (const url of uniqueAttempts) {
    if (signal.aborted) return null;
    try {
      const separator = url.includes('?') ? '&' : '?';
      const response = await fetch(`${url}${separator}t=${Date.now()}`, { cache: 'no-store', signal });
      if (!response.ok) continue;
      const payload = await response.json();
      const build = normalizeBuild(payload);
      if (build) return build;
    } catch (err) {
      // Try the next source
    }
  }

  return null;
}

export default function useAppUpdate() {
  const [remoteBuild, setRemoteBuild] = useState(null);
  const [isUpdating, setIsUpdating] = useState(false);

  const currentBuild = DEFAULT_BUILD;

  useEffect(() => {
    let cancelled = false;
    let checking;
    let pendingBuild;

    const reload = createAppReloadScheduler({
      onUpdating: setIsUpdating,
      onReload: () => {
        // A second tab can run a different version. Only record the attempt
        // once this document has actually reached the safe refresh point.
        if (pendingBuild && !recordAttempt(pendingBuild)) {
          setIsUpdating(false);
          return;
        }
        if (Capacitor.isNativePlatform()) {
          window.location.replace(window.location.href);
        } else {
          window.location.reload();
        }
      }
    });

    const checkVersion = async () => {
      if (cancelled || checking) return;
      checking = new AbortController();
      const timeout = setTimeout(() => checking.abort(), 15000);
      try {
        const latest = await fetchRemoteBuild(checking.signal);
        if (cancelled || !latest) return;
        setRemoteBuild(latest);
        let attempted;
        try { attempted = sessionStorage.getItem(STORAGE_KEY); } catch {}
        if (latest === currentBuild || latest === attempted || latest === history.state?.[STORAGE_KEY]) {
          if (pendingBuild) reload.cancel();
          pendingBuild = undefined;
          return;
        }
        pendingBuild = latest;
        reload.request();
      } finally {
        clearTimeout(timeout);
        checking = undefined;
      }
    };

    checkVersion().catch(() => {});
    const intervalId = window.setInterval(() => {
      checkVersion().catch(() => {});
    }, POLL_INTERVAL_MS);
    window.addEventListener('focus', checkVersion);

    return () => {
      cancelled = true;
      checking?.abort();
      reload.dispose();
      window.clearInterval(intervalId);
      window.removeEventListener('focus', checkVersion);
    };
  }, [currentBuild]);

  return { isUpdating, currentBuild, remoteBuild };
}
